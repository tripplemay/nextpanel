import { CfOptimizationService, boundedText, nodeFingerprint } from './cf-optimization.service';
import { automaticVariants, allowedByRanges, discoverCandidates, fingerprint, FRESH_MS, freshWindowMs, probeRegistry,
  rankCandidates, rangeList, regionalCandidates, updateObservations } from './cf-optimization.util';
import { CF_IP_RANGES } from './cf-access.util';
import { buildClashSubscription, buildFullSingboxConfig, buildHomeProxyConfig } from './uri-builder';
import { validate } from 'class-validator';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { candidateKey } from '../usage/usage.util';

jest.mock('../common/database/advisory-lock', () => ({ withPostgresAdvisoryLocks: jest.fn(async (_keys, work) => work()) }));

const now = Date.parse('2026-10-31T12:00:00Z');
const probe = { id: 'guangzhou', url: 'https://probe.example.com', tokenEnv: 'FIXTURE_CF_TOKEN', carrier: 'GENERIC' as const, region: 'Guangzhou cloud' };
const node = { id: 'node', userId: 'owner', name: 'Hong Kong', protocol: 'VLESS', transport: 'WS', tls: 'TLS',
  listenPort: 443, domain: 'cdn.example.com', cfDnsRecordId: 'record', credentialsEnc: 'encrypted-fixture',
  enabled: true, status: 'RUNNING', server: { ip: '192.0.2.1' } };
const exported = { ...node, host: node.domain, port: 443, credentials: { uuid: '00000000-0000-4000-8000-000000000001', path: '/ws' } };
const automaticNode = { ...node, subscriptionNodes: [{ subscription: { ownerId: 'owner', cfOnly: true, cfProtectedNodeIds: [] } }] };
const observation = (ip: string, latency = 100) => ({ ip, latency, passed: 2, failed: 0, checkedAt: now });
const guangzhou = { key: 'ap-guangzhou', label: '广州' };
const chengdu = { key: 'ap-chengdu', label: '成都' };
const beijing = { key: 'ap-beijing', label: '北京' };

describe('bounded discovery and regional attribution', () => {
  it('preserves legacy registry fingerprints without inventing a region from names', () => {
    expect(probeRegistry(JSON.stringify([probe]))).toEqual([probe]);
    expect(probeRegistry(JSON.stringify([{ ...probe, carrier: 'TELECOM' }]))[0].regionKey).toBeUndefined();
    expect(probeRegistry(JSON.stringify([{ ...probe, regionKey: guangzhou.key, region: guangzhou.label }]))[0].regionKey).toBe(guangzhou.key);
  });
  it.each([
    { url: 'http://probe.example.com' }, { url: 'https://user:password@probe.example.com' }, { url: 'https://probe.example.com?token=secret' },
    { tokenEnv: '../secret' }, { carrier: 'FAKE' }, { region: '' },
    { regionKey: 'ap-guangzhou|DNS' }, { regionKey: 'guangzhou' }, { region: '广州[CF:DNS]' },
    { expectedEgressIp: 'hostname' }, { nodeIds: ['node', 'node'] }, { nodeIds: 'node' },
  ])('rejects unsafe registry entry %j', override => {
    expect(() => probeRegistry(JSON.stringify([{ ...probe, ...override }]))).toThrow();
  });
  it('requires consistent labels for a region and accepts an explicitly empty pilot scope', () => {
    expect(() => probeRegistry(JSON.stringify([{ ...probe, regionKey: guangzhou.key }, { ...probe, id: 'second', regionKey: guangzhou.key, region: 'other' }]))).toThrow('labels');
    expect(() => probeRegistry(JSON.stringify([{ ...probe, regionKey: guangzhou.key }, { ...probe, id: 'second', regionKey: chengdu.key }]))).toThrow('Duplicate');
    expect(probeRegistry(JSON.stringify([{ ...probe, nodeIds: [] }]))[0].nodeIds).toEqual([]);
  });
  it('bounds discovery and rotates it without exceeding approved CF ranges', () => {
    const a = discoverCandidates(CF_IP_RANGES, 'epoch-1', ['104.16.0.2', '192.0.2.1'], ['104.16.0.1']);
    expect(a[0]).toBe('104.16.0.1'); expect(a.length).toBeLessThanOrEqual(64);
    expect(a.every(ip => allowedByRanges(ip))).toBe(true);
    expect(a).not.toEqual(discoverCandidates(CF_IP_RANGES, 'epoch-2', [], []));
    expect(rangeList(CF_IP_RANGES.filter(r => !r.includes(':')).join('\n'), 4)).toHaveLength(15);
    expect(() => rangeList('0.0.0.0/0\n1.0.0.0/8\n2.0.0.0/8\n3.0.0.0/8\n4.0.0.0/8', 4)).toThrow();
    expect(allowedByRanges('104.16.0.1', ['172.64.0.0/13'])).toBe(false);
  });
  it.each([CreateSubscriptionDto, UpdateSubscriptionDto])('rejects null and strings in automatic mode', async Dto => {
    for (const cfAuto of [null, 'true', 1]) expect((await validate(Object.assign(new Dto(), { name: 'fixture', nodeIds: [], cfAuto }))).length).toBeGreaterThan(0);
  });
  it('caps remote responses and rejects failed HTTP before parsing', async () => {
    await expect(boundedText(new Response('a'.repeat(30)), 10)).rejects.toThrow('TOO_LARGE');
    await expect(boundedText(new Response('{}', { status: 500 }), 10)).rejects.toThrow('UNAVAILABLE');
  });
});

describe('candidate promotion, expiry and failover', () => {
  it('requires two recent successes before initial publication', () => {
    const first = updateObservations([], [{ ip: '104.16.0.1', ok: true, latency: 100 }], now);
    expect(rankCandidates(first, [], now)).toEqual([]);
    const next = updateObservations(first, [{ ip: '104.16.0.1', ok: true, latency: 80 }], now + 300_000);
    expect(rankCandidates(next, [], now + 300_000)).toHaveLength(1);
  });
  it('requires consecutive failures to evict and does not promote old results', () => {
    const old = [observation('104.16.0.1')];
    const one = updateObservations(old, [{ ip: old[0].ip, ok: false, latency: -1 }], now);
    expect(rankCandidates(one, old, now)).toHaveLength(1);
    expect(rankCandidates(updateObservations(one, [{ ip: old[0].ip, ok: false, latency: -1 }], now + 1), old, now + 1)).toHaveLength(0);
    expect(rankCandidates(old, old, now + FRESH_MS + 1)).toHaveLength(0);
  });
  it('does not churn a full pool for a tiny latency improvement', () => {
    const old = [observation('104.16.0.1'), observation('104.16.0.2'), observation('104.16.0.3')];
    expect(rankCandidates([...old, observation('104.16.0.4', 99)], old, now).map(o => o.ip)).not.toContain('104.16.0.4');
    expect(rankCandidates([...old, observation('104.16.0.4', 50)], old, now).map(o => o.ip)).toContain('104.16.0.4');
  });
  it('uses throughput only when samples are comparable and recent', () => {
    const slow = { ...observation('104.16.0.1', 50), bytesPerSecond: 1000, bandwidthAt: now };
    const fast = { ...observation('104.16.0.2', 100), bytesPerSecond: 2000, bandwidthAt: now };
    expect(rankCandidates([slow, fast], [], now)[0].ip).toBe(fast.ip);
    expect(rankCandidates([slow, { ...fast, bandwidthAt: now - 7 * 3600_000 }], [], now)[0].ip).toBe(slow.ip);
  });
  it('keeps the healthy regional primary for small latency gains but switches for clear gains or failures', () => {
    const old = [observation('104.16.0.1', 100), observation('104.16.0.2', 105)];
    expect(rankCandidates([old[0], observation(old[1].ip, 90)], old, now)[0].ip).toBe(old[0].ip);
    expect(rankCandidates([old[0], observation(old[1].ip, 70)], old, now)[0].ip).toBe(old[1].ip);
    expect(rankCandidates([{ ...old[0], failed: 1, passed: 0 }, old[1]], old, now)[0].ip).toBe(old[1].ip);
  });
  it('applies primary hysteresis to comparable throughput without changing the pool bound', () => {
    const primary = { ...observation('104.16.0.1'), bytesPerSecond: 1000, bandwidthAt: now };
    const backup = { ...observation('104.16.0.2'), bytesPerSecond: 1100, bandwidthAt: now };
    expect(rankCandidates([primary, backup], [primary, backup], now)[0].ip).toBe(primary.ip);
    expect(rankCandidates([primary, { ...backup, bytesPerSecond: 1300 }], [primary, backup], now)[0].ip).toBe(backup.ip);
  });
  it('retains newly checked incumbents when the observation queue reaches its bound', () => {
    const old = Array.from({ length: 64 }, (_, i) => ({ ...observation(`104.16.0.${i + 1}`), checkedAt: now - 300_000 }));
    const updated = updateObservations(old, [{ ip: old[0].ip, ok: true, latency: 80 }, { ip: '104.17.0.1', ok: true, latency: 50 }], now);
    expect(updated).toHaveLength(64); expect(updated.map(o => o.ip)).toContain(old[0].ip);
    expect(updated.map(o => o.ip)).toContain('104.17.0.1');
  });
});

describe('compact regional candidates and one automatic group per managed node', () => {
  const variants = automaticVariants(exported, node.id, [
    { region: guangzhou, ips: ['104.16.0.1'] }, { region: chengdu, ips: ['104.17.0.1'] }, { region: beijing, ips: ['104.18.0.1'] },
  ], '104.16.0.2');
  it('keeps origin identity separate from the dialed CF IP', () => {
    expect(variants).toHaveLength(4);
    for (const n of variants) {
      expect(n.domain).toBe(node.domain); expect(n.credentials.transportHost).toBe(node.domain);
      expect(n.credentials.uuid).toBe(exported.credentials.uuid); expect(allowedByRanges(n.host)).toBe(true);
    }
    expect(JSON.stringify(variants.map(({ server: _server, ...v }: any) => v))).not.toContain('192.0.2.1');
  });
  it('exposes one automatic group rather than a choice for every region', () => {
    const config = buildClashSubscription(variants, 'https://panel.example.com');
    expect(config).toContain('广州云测优选'); expect(config).toContain('成都云测优选'); expect(config).toContain('北京云测优选');
    expect(config).not.toMatch(/电信优选|联通优选|移动优选/);
    expect(config).not.toContain('type: fallback'); expect(config).toContain('tolerance: 50');
    const cfGroups = config.slice(config.indexOf('proxy-groups:'), config.indexOf('  - name: 🚀'));
    expect(cfGroups).not.toContain('DIRECT');
    expect(cfGroups.match(/ {2}- name:/g)).toHaveLength(1);
    const selectors = config.slice(config.indexOf('  - name: 🚀'), config.indexOf('\nrules:'));
    expect(selectors).toContain(variants[0].cfGroup);
    expect(selectors).not.toMatch(/云测优选|通用候选|默认 CDN/);
  });
  it('uses scoped provider URLs, periodic refresh and a fail-closed empty group', () => {
    const config = buildClashSubscription(variants, 'https://panel.example.com', 'https://panel.example.com/api/subscriptions/share/shared-token/cf-provider');
    expect(config).toContain('/share/shared-token/cf-provider/node'); expect(config).not.toContain('/link/');
    expect(config).toContain('interval: 900'); expect(config).toContain('proxies: [REJECT]');
    expect(config).toContain('proxies: []'); expect(config).toContain('use: [cf-node]');
    expect(() => buildClashSubscription(variants, 'http://panel.example.com', 'http://panel.example.com/provider')).toThrow('HTTPS');
  });
  it.each([buildFullSingboxConfig, buildHomeProxyConfig])('keeps region paths internal to one automatic group without direct fallback', builder => {
    const config = JSON.parse(builder(variants));
    const groups = config.outbounds.filter((o: any) => o.type === 'urltest' || o.type === 'selector');
    expect(groups.every((g: any) => !g.outbounds.includes('direct'))).toBe(true);
    expect(groups.filter((g: any) => g.tag.startsWith(variants[0].cfGroup))).toHaveLength(1);
    expect(groups.find((g: any) => g.tag === variants[0].cfGroup).outbounds).toEqual(variants.map(n => n.name));
    expect(groups.find((g: any) => g.tag === '🚀 节点选择').outbounds).toEqual(['⚡ 自动选择', variants[0].cfGroup]);
  });
  it('never invents measured carrier aliases from a generic cloud probe', () => {
    const generic = automaticVariants(exported, 'node', [{ ips: ['104.16.0.1'] }], '104.16.0.2');
    expect(generic.map(n => n.cfProfile)).toEqual(['GENERIC', 'DNS']);
    expect(generic.some(n => /电信|移动|联通/.test(n.name))).toBe(false);
  });
  it('retains generic fallback alongside partial regional coverage without DNS', () => {
    const mixed = automaticVariants(exported, 'node', [
      { region: guangzhou, ips: ['104.16.0.1'] }, { ips: ['104.17.0.1'] },
    ], null, [guangzhou, chengdu]);
    expect(mixed.map(n => n.cfProfile)).toEqual(['REGION:ap-guangzhou', 'GENERIC']);
    const config = buildClashSubscription(mixed, 'https://panel.example.com');
    expect(config).toContain(mixed[1].name);
    const singbox = JSON.parse(buildFullSingboxConfig(mixed));
    expect(singbox.outbounds.find((g: any) => g.tag === mixed[0].cfGroup).outbounds).toEqual(mixed.map(n => n.name));
    expect(singbox.outbounds.some((g: any) => g.tag.endsWith('成都云测优选'))).toBe(false);
  });
  it('exports one preferred address per region plus DNS without trimming the measured pool', () => {
    const profiles = [
      { region: guangzhou, ips: ['104.16.0.1', '104.16.0.2', '104.16.0.3'] },
      { region: chengdu, ips: ['104.17.0.1', '104.17.0.2', '104.17.0.3'] },
      { ips: ['104.18.0.1', '104.18.0.2', '104.18.0.3'] },
    ];
    const before = JSON.stringify(profiles);
    const compact = automaticVariants(exported, node.id, profiles, '104.19.0.1', [guangzhou, chengdu]);
    expect(compact.map(n => n.host)).toEqual(['104.16.0.1', '104.17.0.1', '104.19.0.1']);
    expect(compact.map(n => n.cfProfile)).toEqual(['REGION:ap-guangzhou', 'REGION:ap-chengdu', 'DNS']);
    expect(JSON.stringify(profiles)).toBe(before);
    expect(automaticVariants(exported, node.id, [profiles[0], profiles[2]], '104.19.0.1', [guangzhou, chengdu])
      .map(n => n.cfProfile)).toEqual(['REGION:ap-guangzhou', 'GENERIC', 'DNS']);
  });
  it('deduplicates a shared regional address into one safe generic path for cached filters', () => {
    const compact = automaticVariants(exported, node.id, [
      { region: guangzhou, ips: ['104.16.0.1', '104.16.0.2'] },
      { region: chengdu, ips: ['104.16.0.1', '104.17.0.1'] },
    ], '104.16.0.2');
    expect(compact.map(n => n.host)).toEqual(['104.16.0.1', '104.16.0.2']);
    expect(compact.map(n => n.cfProfile)).toEqual(['GENERIC', 'DNS']);
    expect(compact[0].cfRegion).toBeUndefined();
    for (const region of [guangzhou, chengdu]) {
      expect(compact.every(n => new RegExp(`\\[CF-REGION:(${region.key}|GENERIC|DNS)\\] \\[CF:(GENERIC|DNS)\\]$`).test(n.name))).toBe(true);
    }
  });
  it('keeps only the stable DNS identity when preferred and DNS addresses coincide', () => {
    const compact = automaticVariants(exported, node.id, [
      { region: guangzhou, ips: ['104.16.0.1'] }, { region: chengdu, ips: ['104.16.0.1'] },
    ], '104.16.0.1');
    const dns = automaticVariants(exported, node.id, [], '104.16.0.1')[0];
    expect(compact).toEqual([expect.objectContaining({ host: '104.16.0.1', cfProfile: 'DNS' })]);
    expect(candidateKey(compact[0])).toBe(candidateKey(dns));
  });
  it('gives distinct shared paths unique names when several region pairs overlap', () => {
    const compact = automaticVariants(exported, node.id, [
      { region: guangzhou, ips: ['104.16.0.1'] }, { region: chengdu, ips: ['104.16.0.1'] },
      { region: beijing, ips: ['104.17.0.1'] }, { region: { key: 'ap-shanghai', label: '上海' }, ips: ['104.17.0.1'] },
    ], '104.18.0.1');
    expect(compact.map(n => n.cfProfile)).toEqual(['GENERIC', 'GENERIC', 'DNS']);
    expect(new Set(compact.map(n => n.name)).size).toBe(compact.length);
    expect(compact[0].name).toContain('通用候选 1'); expect(compact[1].name).toContain('通用候选 2');
  });
  it('preserves usage identity for retained non-overlapping region and generic candidates', () => {
    for (const region of [guangzhou, undefined]) {
      const compact = automaticVariants(exported, node.id, [{ region, ips: ['104.16.0.1', '104.16.0.2'] }], null);
      const retained = { ...exported, host: '104.16.0.1', cfProfile: region ? `REGION:${region.key}` : 'GENERIC',
        credentials: { ...exported.credentials, transportHost: node.domain } };
      expect(compact).toHaveLength(1); expect(candidateKey(compact[0])).toBe(candidateKey(retained));
    }
  });
  it('never grows choices from duplicate profiles or collapses distinct managed nodes', () => {
    const first = automaticVariants(exported, 'first', [
      { region: guangzhou, ips: ['104.16.0.1'] }, { region: guangzhou, ips: ['104.16.0.2'] },
    ], null);
    const second = automaticVariants(exported, 'second', [{ region: guangzhou, ips: ['104.16.0.1'] }], null);
    expect(first).toHaveLength(1);
    const config = JSON.parse(buildFullSingboxConfig([...first, ...second]));
    expect(config.outbounds.find((g: any) => g.tag === '🚀 节点选择').outbounds).toEqual(['⚡ 自动选择', first[0].cfGroup, second[0].cfGroup]);
    expect(automaticVariants(exported, node.id, [], null)).toEqual([]);
  });
  it('keeps old cached carrier-era filters working until full subscription refresh', () => {
    for (const carrier of ['TELECOM', 'UNICOM', 'MOBILE']) {
      expect(variants.every(n => new RegExp(`\\[CF:(${carrier}|GENERIC|DNS)\\]$`).test(n.name))).toBe(true);
    }
  });
  it('ranks within each region by probe coverage and local ranks, not lowest remote latency', () => {
    const results = regionalCandidates([
      { region: guangzhou, observations: [observation('104.16.0.1', 200), observation('104.16.0.2', 300)] },
      { region: guangzhou, observations: [observation('104.16.0.3', 1), observation('104.16.0.1', 2)] },
      { region: chengdu, observations: [observation('104.16.0.4', 500)] },
    ], [guangzhou, chengdu]);
    expect(results[0].ips[0]).toBe('104.16.0.1');
    expect(results[1].ips).toEqual(['104.16.0.4']);
  });
});

describe('optimization service boundaries', () => {
  let service: CfOptimizationService; let db: any;
  const env = { ...process.env };
  beforeEach(() => {
    delete process.env.CF_OPTIMIZATION_SCOPE_MODE;
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([probe]);
    process.env.FIXTURE_CF_TOKEN = 'f'.repeat(32);
    db = { node: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([automaticNode]) },
      cfOptimization: { findMany: jest.fn().mockResolvedValue([]) },
      cfOptimizationState: { findUnique: jest.fn().mockResolvedValue(null) } };
    service = new CfOptimizationService(db, {} as any, {} as any);
  });
  afterEach(() => { process.env = { ...env }; jest.restoreAllMocks(); });
  it('does no network or database work when the scheduled feature is disabled', async () => {
    delete process.env.CF_OPTIMIZATION_ENABLED;
    await service.tick(); expect(db.node.findMany).not.toHaveBeenCalled();
  });
  it('limits low-budget scheduling to two five-minute rounds every eight hours', async () => {
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; process.env.CF_OPTIMIZATION_LOW_BUDGET = 'true';
    const sync = jest.spyOn(service, 'syncRanges').mockResolvedValue();
    db.node.findMany.mockResolvedValue([]);
    db.cfOptimizationState.deleteMany = jest.fn();
    const time = jest.spyOn(Date, 'now');
    for (const value of ['00:00', '00:05', '08:00', '08:05', '16:00', '16:05']) {
      time.mockReturnValue(Date.parse(`2026-10-31T${value}:00Z`)); await service.tick();
    }
    expect(sync).toHaveBeenCalledTimes(6);
    for (const value of ['00:10', '07:55', '08:10', '16:10', '23:55']) {
      time.mockReturnValue(Date.parse(`2026-10-31T${value}:00Z`)); await service.tick();
    }
    expect(sync).toHaveBeenCalledTimes(6);
  });
  it('confirms delayed low-budget jobs in the next slot without duplicate same-slot attempts', async () => {
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; process.env.CF_OPTIMIZATION_LOW_BUDGET = 'true';
    const second = Date.parse('2026-10-31T08:05:00Z');
    jest.spyOn(Date, 'now').mockReturnValue(second);
    jest.spyOn(service, 'syncRanges').mockResolvedValue();
    const measure = jest.spyOn(service, 'measure').mockResolvedValue();
    db.node.findMany.mockResolvedValue([node, { ...node, id: 'delayed' }].map(n => ({ ...n,
      subscriptionNodes: [{ subscription: { ownerId: 'owner', cfOnly: true, cfProtectedNodeIds: [] } }] })));
    db.cfOptimization.findMany.mockResolvedValue([
      { nodeId: node.id, probeId: probe.id, attemptedAt: new Date(second - 300_000) },
      { nodeId: 'delayed', probeId: probe.id, attemptedAt: new Date(second - 210_000) },
    ]);
    db.cfOptimizationState.deleteMany = jest.fn();
    await service.tick();
    expect(measure).toHaveBeenCalledTimes(2);
    expect(measure).toHaveBeenCalledWith(expect.objectContaining({ id: 'delayed' }), probe);
    db.cfOptimization.findMany.mockResolvedValue([node.id, 'delayed'].map(nodeId =>
      ({ nodeId, probeId: probe.id, attemptedAt: new Date(second) })));
    await service.tick(); expect(measure).toHaveBeenCalledTimes(2);
  });
  it('checks ownership before returning measurements or rolling back', async () => {
    db.node.findFirst.mockResolvedValue(null);
    await expect(service.status('foreign', 'owner')).rejects.toThrow('Node not found');
    await expect(service.rollback('foreign', 'owner')).rejects.toThrow('Node not found');
    expect(db.cfOptimization.findMany).not.toHaveBeenCalled();
  });
  it('schedules a regional pilot only for its registered nodes at the configured interval', async () => {
    process.env.CF_OPTIMIZATION_SCOPE_MODE = 'restricted';
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; delete process.env.CF_OPTIMIZATION_LOW_BUDGET;
    process.env.CF_OPTIMIZATION_INTERVAL_MINUTES = '15';
    const pilot = { ...probe, id: 'chengdu', regionKey: chengdu.key, region: chengdu.label, nodeIds: ['node'] };
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([pilot]);
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    jest.spyOn(service, 'syncRanges').mockResolvedValue();
    const measure = jest.spyOn(service, 'measure').mockResolvedValue();
    db.node.findMany.mockResolvedValue([node, { ...node, id: 'not-in-pilot' }].map(n => ({ ...n,
      subscriptionNodes: [{ subscription: { ownerId: 'owner', cfOnly: true, cfProtectedNodeIds: [] } }] })));
    db.cfOptimizationState.deleteMany = jest.fn();
    await service.tick(); expect(measure).toHaveBeenCalledTimes(1);
    expect(measure).toHaveBeenCalledWith(expect.objectContaining({ id: 'node' }), pilot);
    for (const minutes of [5, 10]) { clock.mockReturnValue(now + minutes * 60_000); await service.tick(); }
    expect(measure).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(now + 15 * 60_000); await service.tick(); expect(measure).toHaveBeenCalledTimes(2);
    process.env.CF_OPTIMIZATION_INTERVAL_MINUTES = '0'; await service.tick(); expect(measure).toHaveBeenCalledTimes(2);
  });
  it('automatically schedules new eligible WS and XHTTP nodes in both regions without rewriting pilot lists', async () => {
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; process.env.CF_OPTIMIZATION_LOW_BUDGET = 'false';
    process.env.CF_OPTIMIZATION_INTERVAL_MINUTES = '15';
    const probes = [guangzhou, chengdu].map(region => ({ ...probe, id: region.key, regionKey: region.key, region: region.label, nodeIds: ['node'] }));
    const registry = JSON.stringify(probes); process.env.CF_OPTIMIZATION_PROBES = registry;
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    jest.spyOn(service, 'syncRanges').mockResolvedValue();
    const measure = jest.spyOn(service, 'measure').mockResolvedValue();
    db.cfOptimizationState.deleteMany = jest.fn();
    await service.tick(); expect(measure).toHaveBeenCalledTimes(2);
    const additions = [{ ...automaticNode, id: 'new-ws' }, { ...automaticNode, id: 'new-xhttp', transport: 'XHTTP' }];
    db.node.findMany.mockResolvedValue([automaticNode, ...additions]);
    clock.mockReturnValue(now + 15 * 60_000); await service.tick();
    expect(measure).toHaveBeenCalledTimes(8);
    for (const added of additions) for (const p of probes) expect(measure).toHaveBeenCalledWith(added, p);
    expect(process.env.CF_OPTIMIZATION_PROBES).toBe(registry);
    measure.mockClear(); db.node.findMany.mockResolvedValue([automaticNode]);
    clock.mockReturnValue(now + 30 * 60_000); await service.tick();
    expect(measure).toHaveBeenCalledTimes(2);
    expect(measure.mock.calls.every(([n]) => n.id === node.id)).toBe(true);
  });
  it('keeps inactive, unowned, unsubscribed, unprotected and direct nodes out of automatic scheduling', async () => {
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; process.env.CF_OPTIMIZATION_LOW_BUDGET = 'false';
    jest.spyOn(Date, 'now').mockReturnValue(now); jest.spyOn(service, 'syncRanges').mockResolvedValue();
    const measure = jest.spyOn(service, 'measure').mockResolvedValue();
    db.cfOptimizationState.deleteMany = jest.fn();
    db.node.findMany.mockResolvedValue([
      automaticNode, { ...automaticNode, enabled: false }, { ...automaticNode, status: 'STOPPED' },
      { ...automaticNode, userId: 'foreign' }, { ...automaticNode, subscriptionNodes: [] },
      { ...automaticNode, cfDnsRecordId: null }, { ...automaticNode, transport: 'TCP' },
      { ...automaticNode, protocol: 'TUIC' },
      { ...automaticNode, subscriptionNodes: [{ subscription: { ownerId: 'owner', cfOnly: false, cfProtectedNodeIds: [] } }] },
      { ...automaticNode, transport: 'XHTTP', publicPort: 443, cfOriginRoute: { status: 'PENDING' } },
    ]);
    await service.tick(); expect(measure).toHaveBeenCalledTimes(1);
    expect(measure).toHaveBeenCalledWith(automaticNode, probe);
  });
  it('preserves explicit probe disables, per-node pauses and fails closed for an invalid scope mode', async () => {
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; process.env.CF_OPTIMIZATION_LOW_BUDGET = 'false';
    jest.spyOn(Date, 'now').mockReturnValue(now); jest.spyOn(service, 'syncRanges').mockResolvedValue();
    const measure = jest.spyOn(service, 'measure').mockResolvedValue(); db.cfOptimizationState.deleteMany = jest.fn();
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([{ ...probe, nodeIds: [] }]);
    await service.tick(); expect(measure).not.toHaveBeenCalled();
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([probe]);
    db.cfOptimizationState.findUnique.mockImplementation(async ({ where }: any) => where.key === 'pause:node' ? { value: true } : null);
    await service.tick(); expect(measure).not.toHaveBeenCalled();
    process.env.CF_OPTIMIZATION_SCOPE_MODE = 'typo';
    await service.tick(); expect(measure).not.toHaveBeenCalled();
    db.node.findFirst.mockResolvedValue(automaticNode);
    expect(await service.status(node.id, 'owner')).toMatchObject({ registryError: true, enrollment: { state: 'CONFIG_ERROR' } });
  });
  it('preserves incumbent snapshot identity during scope expansion and hides new-node results on scope rollback', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const regional = { ...probe, regionKey: guangzhou.key, region: guangzhou.label, nodeIds: ['old-node'] };
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([regional]);
    const identity = fingerprint([nodeFingerprint(node), fingerprint([regional, fingerprint('f'.repeat(32))])]);
    db.cfOptimization.findMany.mockResolvedValue([{ probeId: probe.id, fingerprint: identity, checkedAt: new Date(now), published: [observation('104.16.0.1')] }]);
    expect((await service.variants(exported, node, null))[0].cfProfile).toBe(`REGION:${guangzhou.key}`);
    process.env.CF_OPTIMIZATION_SCOPE_MODE = 'restricted';
    expect(await service.variants(exported, node, null)).toEqual([]);
    expect((await service.variants(exported, { ...node, id: 'old-node' }, null))[0].cfProfile).toBe(`REGION:${guangzhou.key}`);
  });
  it('reports automatic enrollment, first-probe wait and aggregate capacity without expanding budgets', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(now);
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; process.env.CF_OPTIMIZATION_LOW_BUDGET = 'false';
    process.env.CF_OPTIMIZATION_INTERVAL_MINUTES = '15'; process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES = '32000';
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([guangzhou, chengdu].map(region =>
      ({ ...probe, id: region.key, regionKey: region.key, region: region.label, nodeIds: ['old-node'] })));
    db.node.findFirst.mockResolvedValue(automaticNode);
    db.node.findMany.mockResolvedValue(Array.from({ length: 7 }, (_, i) => ({ ...automaticNode, id: `node-${i}` })));
    const remote = jest.spyOn(global, 'fetch');
    const result = await service.status(node.id, 'owner');
    expect(result.enrollment).toEqual({ mode: 'auto', eligible: true, reason: null, state: 'WAITING_FIRST_PROBE', probeCount: 2, availableProbeCount: 2 });
    expect(result.regions).toHaveLength(2); expect(result.missingRegions).toHaveLength(2);
    expect(result.budget).toMatchObject({ monthlyLimit: 32000, remaining: 32000, intervalMinutes: 15,
      estimatedMonthlyBatchesPerNode: 5760, estimatedMonthlyBatchesTotal: 40320, eligibleNodeCount: 7, constrained: true,
      estimatedMaxDailyRequestsPerProbe: 5376, dailyRequestLimitPerProbe: 5000, dailyConstrained: true });
    expect(remote).not.toHaveBeenCalled();
    process.env.CF_OPTIMIZATION_SCOPE_MODE = 'restricted';
    expect((await service.status(node.id, 'owner')).enrollment).toMatchObject({ state: 'NO_PROBES', probeCount: 0, availableProbeCount: 2 });
    db.node.findFirst.mockResolvedValue(node);
    expect((await service.status(node.id, 'owner')).enrollment).toMatchObject({ state: 'INELIGIBLE', reason: 'NO_AUTO_SUBSCRIPTION' });
  });
  it('reports regional freshness and shared quota without making a cloud request', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(now);
    process.env.CF_OPTIMIZATION_LOW_BUDGET = 'true'; process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES = '200';
    const regional = { ...probe, regionKey: guangzhou.key, region: guangzhou.label };
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([regional, { ...regional, id: 'chengdu', regionKey: chengdu.key, region: chengdu.label }]);
    const identity = fingerprint([nodeFingerprint(node), fingerprint([regional, fingerprint('f'.repeat(32))])]);
    db.node.findFirst.mockResolvedValue(node);
    db.cfOptimization.findMany.mockResolvedValue([{ probeId: probe.id, fingerprint: identity, checkedAt: new Date(now), published: [observation('104.16.0.1')] }]);
    db.cfOptimizationState.findUnique.mockImplementation(async ({ where }: any) => where.key === 'monthly:2026-10' ? { value: { batches: 24 } } : null);
    const remote = jest.spyOn(global, 'fetch');
    const result = await service.status(node.id, 'owner');
    expect(result.missingRegions).toEqual([chengdu.key]);
    expect(result.budget).toMatchObject({ used: 24, remaining: 176, estimatedMonthlyBatchesPerNode: 360, constrained: true });
    expect(result.profiles.map(p => p.regionKey)).toEqual([guangzhou.key, chengdu.key]);
    expect(remote).not.toHaveBeenCalled();
    db.cfOptimization.findMany.mockResolvedValue([{ probeId: probe.id, fingerprint: identity, checkedAt: new Date(now), published: [observation('192.0.2.1')] }]);
    expect((await service.status(node.id, 'owner')).missingRegions).toEqual([guangzhou.key, chengdu.key]);
  });
  it('distinguishes observation, valid candidates, failure, expiry and budget pause from enrollment', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(now);
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES = '32000';
    db.node.findFirst.mockResolvedValue(automaticNode);
    const identity = fingerprint([nodeFingerprint(node), fingerprint([probe, fingerprint('f'.repeat(32))])]);
    const row = { probeId: probe.id, fingerprint: identity, checkedAt: new Date(now), published: [], error: null };
    db.cfOptimization.findMany.mockResolvedValue([row]);
    expect((await service.status(node.id, 'owner')).enrollment.state).toBe('MEASURING');
    db.cfOptimization.findMany.mockResolvedValue([{ ...row, published: [observation('104.16.0.1')] }]);
    expect((await service.status(node.id, 'owner')).enrollment.state).toBe('READY');
    db.cfOptimization.findMany.mockResolvedValue([{ ...row, error: 'PROBE_IDENTITY_OR_CAPABILITY_MISMATCH' }]);
    expect((await service.status(node.id, 'owner')).enrollment.state).toBe('PROBE_ERROR');
    db.cfOptimization.findMany.mockResolvedValue([{ ...row, checkedAt: new Date(now - FRESH_MS - 1) }]);
    expect((await service.status(node.id, 'owner')).enrollment.state).toBe('STALE');
    db.cfOptimizationState.findUnique.mockImplementation(async ({ where }: any) => where.key === 'monthly:2026-10' ? { value: { batches: 32000 } } : null);
    expect((await service.status(node.id, 'owner')).enrollment.state).toBe('BUDGET_EXHAUSTED');
    db.cfOptimizationState.findUnique.mockImplementation(async ({ where }: any) => where.key === 'pause:node' ? { value: true } : null);
    expect((await service.status(node.id, 'owner')).enrollment.state).toBe('PAUSED');
    process.env.CF_OPTIMIZATION_ENABLED = 'false';
    expect((await service.status(node.id, 'owner')).enrollment.state).toBe('DISABLED');
  });
  it('schedules mixed protected CF nodes only, excluding ordinary and foreign nodes', async () => {
    process.env.CF_OPTIMIZATION_ENABLED = 'true'; delete process.env.CF_OPTIMIZATION_LOW_BUDGET;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    jest.spyOn(service, 'syncRanges').mockResolvedValue();
    const measure = jest.spyOn(service, 'measure').mockResolvedValue();
    db.cfOptimizationState.deleteMany = jest.fn();
    const member = { ...node, subscriptionNodes: [{ subscription: { ownerId: 'owner', cfOnly: false, cfProtectedNodeIds: ['node'] } }] };
    db.node.findMany.mockResolvedValue([member, { ...member, id: 'unprotected' }, { ...member, transport: 'TCP' }, { ...member, userId: 'foreign' }]);
    await service.tick();
    expect(measure).toHaveBeenCalledTimes(1); expect(measure).toHaveBeenCalledWith(member, probe);
    expect(db.node.findMany.mock.calls[0][0].where.subscriptionNodes.some.subscription).toEqual({ cfAuto: true });
  });
  it('uses default CF only without any valid measured snapshots', async () => {
    expect((await service.variants(exported, node, '104.16.0.2')).map(n => n.cfProfile)).toEqual(['DNS']);
    expect(await service.variants(exported, node, '192.0.2.1')).toEqual([]);
  });
  it('drops snapshots from old credentials, probe configurations or removed ranges', async () => {
    db.cfOptimization.findMany.mockResolvedValue([{ probeId: probe.id, fingerprint: 'old', checkedAt: new Date(), profile: 'REGION:ap-guangzhou', published: [observation('104.16.0.1')] }]);
    expect(await service.variants(exported, node, null)).toEqual([]);
    expect(nodeFingerprint(node)).not.toBe(nodeFingerprint({ ...node, credentialsEnc: 'rotated' }));
  });
  it('publishes only real configured probe identities and marks expired data generic', async () => {
    const time = Date.now();
    const regionalProbe = { ...probe, regionKey: guangzhou.key, region: guangzhou.label };
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([regionalProbe]);
    const identity = fingerprint([nodeFingerprint(node), fingerprint([regionalProbe, fingerprint('f'.repeat(32))])]);
    db.cfOptimization.findMany.mockResolvedValue([{ probeId: probe.id, fingerprint: identity, checkedAt: new Date(time - FRESH_MS - 1), profile: 'REGION:ap-guangzhou',
      published: [{ ...observation('104.16.0.1'), checkedAt: time }] }]);
    expect((await service.variants(exported, node, null))[0].cfProfile).toBe('GENERIC');
    db.cfOptimization.findMany.mockResolvedValue([{ probeId: probe.id, fingerprint: identity, checkedAt: new Date(time - 25 * 3600_000), profile: 'REGION:ap-guangzhou',
      published: [{ ...observation('104.16.0.1'), checkedAt: time }] }]);
    expect(await service.variants(exported, node, null)).toEqual([]);
  });
  it('excludes out-of-scope probes and identity failures even with recently published records', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const identity = fingerprint([nodeFingerprint(node), fingerprint([probe, fingerprint('f'.repeat(32))])]);
    const row = { probeId: probe.id, fingerprint: identity, checkedAt: new Date(now), published: [observation('104.16.0.1')] };
    db.cfOptimization.findMany.mockResolvedValue([row]);
    expect((await service.variants(exported, node, null))[0].cfProfile).toBe('GENERIC');
    db.cfOptimization.findMany.mockResolvedValue([{ ...row, error: 'PROBE_IDENTITY_OR_CAPABILITY_MISMATCH' }]);
    expect(await service.variants(exported, node, null)).toEqual([]);
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([{ ...probe, nodeIds: [] }]);
    db.cfOptimization.findMany.mockResolvedValue([row]);
    expect(await service.variants(exported, node, null)).toEqual([]);
  });
});

describe('probe to publication pipeline', () => {
  const env = { ...process.env };
  let service: CfOptimizationService; let db: any; let row: any; let states: Map<string, any>;
  let requests: any[]; let remote: jest.SpyInstance; let clock: jest.SpyInstance;
  beforeEach(() => {
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify([probe]);
    process.env.FIXTURE_CF_TOKEN = 'f'.repeat(32);
    row = undefined; states = new Map(); requests = [];
    clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    db = {
      node: { findUnique: jest.fn().mockResolvedValue(node) },
      cfOptimization: {
        findUnique: jest.fn(async () => row),
        upsert: jest.fn(async ({ create, update }) => { row = row ? { ...row, ...update } : { id: 'snapshot', ...create }; return row; }),
        create: jest.fn(async ({ data }) => { row = { id: 'snapshot', ...data }; return row; }),
        updateMany: jest.fn(async ({ data }) => { row = { ...row, ...data }; }),
      },
      cfOptimizationState: {
        findUnique: jest.fn(async ({ where }) => states.has(where.key) ? { value: states.get(where.key) } : null),
        upsert: jest.fn(async ({ create }) => { states.set(create.key, create.value); }),
        deleteMany: jest.fn(async ({ where }) => { states.delete(where.key); }),
      },
    };
    service = new CfOptimizationService(db, { getCredentials: jest.fn().mockResolvedValue(exported.credentials) } as any,
      { defaultIp: jest.fn().mockResolvedValue('104.16.0.1') } as any);
    remote = jest.spyOn(global, 'fetch').mockImplementation(async (_url, options) => {
      expect(options?.redirect).toBe('error');
      expect((options?.headers as Record<string, string>).Authorization).toBe(`Bearer ${'f'.repeat(32)}`);
      if (!options?.body) return new Response(JSON.stringify({ protocol: 2, probeId: probe.id, features: ['vless-ws-tls'] }));
      const body = JSON.parse(options.body as string); requests.push(body);
      return new Response(JSON.stringify({ protocol: 2, probeId: probe.id,
        results: body.ips.map((ip: string) => ({ ip, ok: true, latency: 100 })) }));
    });
  });
  afterEach(() => { process.env = { ...env }; jest.restoreAllMocks(); });
  async function rounds(count = 4) {
    for (let i = 0; i < count; i++) { clock.mockReturnValue(now + i * 300_000); await service.measure(node as any, probe); }
  }
  it('never sends an XHTTP request to a legacy WS-only worker', async () => {
    const pilot = { ...node, transport: 'XHTTP' };
    db.node.findUnique.mockResolvedValue(pilot);
    await service.measure(pilot as any, probe);
    expect(requests).toHaveLength(0);
    expect(row.error).toBe('PROBE_IDENTITY_OR_CAPABILITY_MISMATCH');
  });
  it.each([false, true])('validates protocol and transport identity in XHTTP results (mismatch=%s)', async mismatch => {
    const pilot = { ...node, transport: 'XHTTP' };
    db.node.findUnique.mockResolvedValue(pilot);
    remote.mockImplementation(async (_url, options) => {
      if (!options?.body) return new Response(JSON.stringify({ protocol: 2, protocols: [2, 3], probeId: probe.id,
        features: ['vless-ws-tls', 'vless-xhttp-tls-packet-up-h2'] }));
      const body = JSON.parse(options.body as string); requests.push(body);
      return new Response(JSON.stringify({ protocol: mismatch ? 2 : 3, transport: 'XHTTP', mode: 'packet-up', probeId: probe.id,
        results: body.ips.map((ip: string) => ({ ip, ok: true, latency: 100 })) }));
    });
    await service.measure(pilot as any, probe);
    expect(requests[0]).toMatchObject({ protocol: 3, transport: 'XHTTP', mode: 'packet-up' });
    if (mismatch) expect(row.error).toBe('INVALID_PROBE_RESULT');
    else {
      clock.mockReturnValue(now + 300_000);
      await service.measure(pilot as any, probe);
      expect(row.error).toBeNull(); expect(row.published.length).toBeGreaterThan(0);
    }
  });
  it('discovers, probes twice and publishes bounded safe aliases without origin or SSH data', async () => {
    await service.measure(node as any, probe);
    expect(row.published).toEqual([]);
    await rounds();
    expect(row.published.length).toBeGreaterThan(0); expect(row.published.length).toBeLessThanOrEqual(3);
    expect(row.published.every((o: any) => o.passed >= 2 && allowedByRanges(o.ip))).toBe(true);
    for (const body of requests) {
      expect(Object.keys(body).sort()).toEqual(['domain', 'downloadIps', 'ips', 'path', 'uuid']);
      expect(body.ips.length).toBeLessThanOrEqual(8); expect(body.domain).toBe(node.domain);
      expect(JSON.stringify(body)).not.toContain(node.server.ip);
    }
  });
  it.each([
    ['h2', 'stream-up', 'ok'], ['h3', 'packet-up', 'ok'],
    ['h2', 'stream-up', 'old-worker'], ['h3', 'packet-up', 'old-worker'],
    ['h2', 'stream-up', 'wrong-mode'], ['h3', 'packet-up', 'wrong-alpn'],
  ])('requires exact v4 profile evidence for %s/%s (%s)', async (alpn, mode, scenario) => {
    const creds = { ...exported.credentials, xhttpAlpn: alpn, xhttpMode: mode };
    const pilot = { ...node, transport: 'XHTTP', credentialsEnc: JSON.stringify(creds) };
    db.node.findUnique.mockResolvedValue(pilot);
    service = new CfOptimizationService(db, { getCredentials: jest.fn().mockResolvedValue(creds) } as any,
      { defaultIp: jest.fn().mockResolvedValue('104.16.0.1') } as any);
    remote.mockImplementation(async (_url, options) => {
      if (!options?.body) return new Response(JSON.stringify({ protocol: 2, protocols: scenario === 'old-worker' ? [2, 3] : [2, 3, 4],
        probeId: probe.id, features: scenario === 'old-worker' ? ['vless-xhttp-tls-packet-up-h2'] : [`vless-xhttp-tls-${mode}-${alpn}`] }));
      const body = JSON.parse(String(options.body)); requests.push(body);
      return new Response(JSON.stringify({ protocol: 4, transport: 'XHTTP',
        mode: scenario === 'wrong-mode' ? 'packet-up' : mode, alpn: scenario === 'wrong-alpn' ? 'h2' : alpn,
        probeId: probe.id, results: body.ips.map((ip: string) => ({ ip, ok: true, latency: 100 })) }));
    });
    await service.measure(pilot as any, probe);
    if (scenario === 'old-worker') {
      expect(requests).toHaveLength(0);
      expect(row.error).toBe('PROBE_IDENTITY_OR_CAPABILITY_MISMATCH');
    } else {
      expect(requests[0]).toMatchObject({ protocol: 4, transport: 'XHTTP', alpn, mode });
      expect(row.error).toBe(scenario === 'ok' ? null : 'INVALID_PROBE_RESULT');
      if (scenario === 'ok') {
        clock.mockReturnValue(now + 300_000);
        await service.measure(pilot as any, probe);
        expect(row.published.length).toBeGreaterThan(0);
      } else expect(row.published).toEqual([]);
    }
    expect(nodeFingerprint(pilot)).not.toBe(nodeFingerprint({ ...pilot, credentialsEnc: JSON.stringify(exported.credentials) }));
  });
  it('retains the last good pool and backs off when a worker is unavailable', async () => {
    await rounds();
    const before = JSON.stringify(row.published); const checked = row.checkedAt;
    remote.mockRejectedValue(new Error('secret remote error'));
    await service.measure(node as any, probe);
    expect(JSON.stringify(row.published)).toBe(before); expect(row.checkedAt).toEqual(checked);
    expect(row.error).toBe('PROBE_UNAVAILABLE');
    expect(states.get(`retry:${node.id}:${probe.id}`).failures).toBe(1);
    await service.measure(node as any, probe);
    expect(states.get(`retry:${node.id}:${probe.id}`).nextAt - Date.now()).toBe(600_000);
  });
  it('reserves a global monthly batch before capabilities and never refunds failed calls', async () => {
    process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES = '1';
    remote.mockImplementation(async () => {
      expect(states.get('monthly:2026-10')).toEqual({ batches: 1 });
      throw new Error('Unavailable');
    });
    await service.measure(node as any, probe);
    expect(remote).toHaveBeenCalledTimes(1);
    await service.measure({ ...node, id: 'second-node' } as any, { ...probe, id: 'second-probe' });
    expect(remote).toHaveBeenCalledTimes(1); expect(row.error).toBe('MONTHLY_BUDGET_EXHAUSTED');
    expect(states.get('retry:second-node:second-probe').nextAt).toBe(Date.parse('2026-11-01T00:00:00Z'));
    clock.mockReturnValue(Date.parse('2026-11-01T00:00:00Z'));
    await service.measure(node as any, probe);
    expect(states.get('monthly:2026-11')).toEqual({ batches: 1 });
    expect(remote).toHaveBeenCalledTimes(2);
  });
  it.each(['0', '-1', '1.5', 'NaN', '', '1e3', '1000001'])('fails closed before any cloud call with monthly limit %j', async limit => {
    process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES = limit;
    await service.measure(node as any, probe);
    expect(remote).not.toHaveBeenCalled();
    expect(row.error).toBe(limit === '0' ? 'MONTHLY_BUDGET_EXHAUSTED' : 'INVALID_MONTHLY_BUDGET');
  });
  it('defaults low-budget mode to 200 batches and blocks corrupted counters', async () => {
    process.env.CF_OPTIMIZATION_LOW_BUDGET = 'true';
    delete process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES;
    states.set('monthly:2026-10', { batches: 200 });
    await service.measure(node as any, probe);
    expect(remote).not.toHaveBeenCalled(); expect(row.error).toBe('MONTHLY_BUDGET_EXHAUSTED');
    states.set('monthly:2026-10', { batches: -1 });
    await service.measure(node as any, probe);
    expect(remote).not.toHaveBeenCalled(); expect(row.error).toBe('MONTHLY_BUDGET_UNAVAILABLE');
  });
  it('does not contact the cloud if durable budget reservation fails', async () => {
    process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES = '200';
    db.cfOptimizationState.upsert.mockRejectedValueOnce(new Error('Database unavailable'));
    await service.measure(node as any, probe);
    expect(remote).not.toHaveBeenCalled(); expect(row.error).toBe('MONTHLY_BUDGET_UNAVAILABLE');
  });
  it('does not publish results after node credentials change or the node is deleted', async () => {
    db.node.findUnique.mockResolvedValue({ ...node, credentialsEnc: 'rotated' });
    await service.measure(node as any, probe); expect(row).toBeUndefined();
    db.node.findUnique.mockResolvedValue(null);
    await service.measure(node as any, probe); expect(row).toBeUndefined();
  });
  it('rechecks probation candidates before a full queue can age out their first success', async () => {
    await service.measure(node as any, probe);
    row.observations = Array.from({ length: 64 }, (_, i) => ({ ...observation(`104.16.0.${i + 1}`), passed: i === 63 ? 1 : 0,
      checkedAt: i === 63 ? now : 0 }));
    clock.mockReturnValue(now + 300_000);
    await service.measure(node as any, probe);
    expect(requests.at(-1).ips).toContain('104.16.0.64');
    expect(row.published.map((o: any) => o.ip)).toContain('104.16.0.64');
  });
  it('rejects unsolicited or duplicate IP results rather than poisoning history', async () => {
    remote.mockResolvedValueOnce(new Response(JSON.stringify({ protocol: 2, probeId: probe.id, features: ['vless-ws-tls'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ protocol: 2, probeId: probe.id,
        results: Array(8).fill({ ip: '127.0.0.1', ok: true, latency: 1 }) })));
    await service.measure(node as any, probe);
    expect(row.error).toBe('INVALID_PROBE_RESULT'); expect(row.published).toEqual([]);
  });
  it('keeps health checks running after download budget is exhausted and stops at request quota', async () => {
    states.set(`budget:${probe.id}:2026-10-31`, { bytes: 100 * 1024 * 1024, requests: 0 });
    await rounds(); expect(requests.every(r => r.downloadIps.length === 0)).toBe(true);
    states.set(`budget:${probe.id}:2026-10-31`, { bytes: 100 * 1024 * 1024, requests: 5000 });
    const count = requests.length;
    await service.measure(node as any, probe);
    expect(requests).toHaveLength(count); expect(row.error).toBe('DAILY_BUDGET_EXHAUSTED');
  });
  it('fails closed on mismatched probe identity and weak authentication configuration', async () => {
    remote.mockResolvedValue(new Response(JSON.stringify({ protocol: 2, probeId: 'other', features: ['vless-ws-tls'] })));
    await service.measure(node as any, probe); expect(row.error).toBe('PROBE_IDENTITY_OR_CAPABILITY_MISMATCH');
    expect(requests).toHaveLength(0);
    delete process.env.FIXTURE_CF_TOKEN; remote.mockClear();
    await service.measure(node as any, probe); expect(remote).not.toHaveBeenCalled();
  });
  it('requires the same cloud deployment region in capabilities and batch results', async () => {
    const regional = { ...probe, regionKey: chengdu.key, region: chengdu.label };
    let capabilityRegion = guangzhou.key; let batchRegion = chengdu.key;
    remote.mockImplementation(async (_url, options) => {
      if (!options?.body) return new Response(JSON.stringify({ protocol: 2, probeId: probe.id, features: ['vless-ws-tls'], regionKey: capabilityRegion, networkType: 'CLOUD' }));
      const body = JSON.parse(options.body); requests.push(body);
      return new Response(JSON.stringify({ protocol: 2, probeId: probe.id, regionKey: batchRegion, networkType: 'CLOUD',
        results: body.ips.map((ip: string) => ({ ip, ok: true, latency: 50 })) }));
    });
    await service.measure(node as any, regional);
    expect(row.error).toBe('PROBE_IDENTITY_OR_CAPABILITY_MISMATCH'); expect(requests).toHaveLength(0);
    capabilityRegion = chengdu.key; batchRegion = guangzhou.key;
    await service.measure(node as any, regional); expect(row.error).toBe('INVALID_PROBE_RESULT');
    batchRegion = chengdu.key;
    await service.measure(node as any, regional);
    clock.mockReturnValue(now + 15 * 60_000); await service.measure(node as any, regional);
    expect(row.profile).toBe('REGION:ap-chengdu'); expect(row.error).toBeNull(); expect(row.published.length).toBeGreaterThan(0);
  });
  it('supports 60-minute and 120-minute UTC-day-aligned schedules with scaled freshness windows', async () => {
    expect(freshWindowMs(5)).toBe(FRESH_MS);
    expect(freshWindowMs(15)).toBe(FRESH_MS);
    expect(freshWindowMs(20)).toBe(50 * 60_000);
    expect(freshWindowMs(60)).toBe(150 * 60_000);
    expect(freshWindowMs(120)).toBe(300 * 60_000);

    process.env.CF_OPTIMIZATION_ENABLED = 'true';
    process.env.CF_OPTIMIZATION_LOW_BUDGET = 'false';
    process.env.CF_OPTIMIZATION_INTERVAL_MINUTES = '120';
    process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES = '10000';
    const probes = [guangzhou, chengdu].map(region => ({ ...probe, id: region.key, regionKey: region.key, region: region.label }));
    process.env.CF_OPTIMIZATION_PROBES = JSON.stringify(probes);
    db.node.findFirst = jest.fn().mockResolvedValue(automaticNode);
    db.node.findMany = jest.fn().mockResolvedValue([automaticNode]);
    db.cfOptimization.findMany = jest.fn().mockResolvedValue([]);
    jest.spyOn(service, 'syncRanges').mockResolvedValue();
    const measure = jest.spyOn(service, 'measure').mockResolvedValue();
    const baseUtc = Date.UTC(2026, 11, 29, 0, 0, 0);
    clock.mockReturnValue(baseUtc);
    await service.tick(); expect(measure).toHaveBeenCalledTimes(2);
    // 01:00 UTC must NOT run under a 120-minute interval (regression guard against getUTCMinutes() % 120 === 0).
    clock.mockReturnValue(baseUtc + 60 * 60_000);
    await service.tick(); expect(measure).toHaveBeenCalledTimes(2);
    // 02:00 UTC runs the next slot.
    clock.mockReturnValue(baseUtc + 120 * 60_000);
    await service.tick(); expect(measure).toHaveBeenCalledTimes(4);

    // Budget reporting for 7 eligible nodes at 120-minute cadence stays comfortably within 10,000 monthly & 5,000 daily caps.
    db.node.findMany.mockResolvedValue(Array.from({ length: 7 }, (_, i) => ({ ...automaticNode, id: `node-${i}` })));
    const status = await service.status(node.id, 'owner');
    expect(status.budget).toMatchObject({
      intervalMinutes: 120,
      monthlyLimit: 10000,
      estimatedMonthlyBatchesPerNode: 720,
      estimatedMonthlyBatchesTotal: 5040,
      estimatedMaxDailyRequestsPerProbe: 672,
      constrained: false,
      dailyConstrained: false,
    });

    // Two consecutive passes 2 hours apart promote under the 5-hour freshness window; >5h ages out to GENERIC/STALE.
    measure.mockRestore();
    const regional = probes[0];
    remote.mockImplementation(async (_url, options) => {
      if (!options?.body) return new Response(JSON.stringify({ protocol: 2, probeId: regional.id, features: ['vless-ws-tls'], regionKey: guangzhou.key, networkType: 'CLOUD' }));
      const body = JSON.parse(options.body as string); requests.push(body);
      return new Response(JSON.stringify({ protocol: 2, probeId: regional.id, regionKey: guangzhou.key, networkType: 'CLOUD',
        results: body.ips.map((ip: string) => ({ ip, ok: true, latency: 50 })) }));
    });
    const identity = fingerprint([nodeFingerprint(node), fingerprint([regional, fingerprint('f'.repeat(32))])]);
    clock.mockReturnValue(baseUtc);
    await service.measure(node as any, regional);
    clock.mockReturnValue(baseUtc + 120 * 60_000);
    await service.measure(node as any, regional);
    expect(row.published.length).toBeGreaterThan(0);

    db.cfOptimization.findMany.mockResolvedValue([{ probeId: regional.id, fingerprint: identity,
      checkedAt: new Date(baseUtc + 120 * 60_000), profile: `REGION:${guangzhou.key}`,
      published: [{ ...observation('104.16.0.1'), checkedAt: baseUtc + 120 * 60_000 }] }]);
    clock.mockReturnValue(baseUtc + 360 * 60_000); // 4 hours after check (<= 5h fresh window)
    expect((await service.variants(exported, node, null))[0].cfProfile).toBe(`REGION:${guangzhou.key}`);
    clock.mockReturnValue(baseUtc + 420 * 60_000 + 1); // >5 hours after check
    expect((await service.variants(exported, node, null))[0].cfProfile).toBe('GENERIC');
  });
});
