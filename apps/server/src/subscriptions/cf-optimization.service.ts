import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma.service';
import { NodesService } from '../nodes/nodes.service';
import { CfAccessService } from './cf-access.service';
import { CF_IP_RANGES, assertCfManagedNode, isCfManagedNode } from './cf-access.util';
import { withPostgresAdvisoryLocks } from '../common/database/advisory-lock';
import { allowedByRanges, automaticVariants, regionalCandidates, CfMeasurement, CfObservation, CfProbe,
  discoverCandidates, fingerprint, FRESH_MS, freshWindowMs, probeRegistry, rangeList, rankCandidates, STALE_MS, updateObservations } from './cf-optimization.util';
import type { NodeExportInfo } from './uri-builder';
import { cfXhttpCredentials, cfXhttpProfile, isCfXhttp } from '../nodes/protocols/cf-xhttp';

type AutoNode = Parameters<typeof isCfManagedNode>[0] & {
  id: string; userId: string; enabled: boolean; status: string;
  subscriptionNodes?: { subscription: { ownerId: string; cfOnly: boolean; cfProtectedNodeIds: string[] } }[];
};
const AUTO_SUBSCRIPTIONS = { where: { subscription: { cfAuto: true } },
  select: { subscription: { select: { ownerId: true, cfOnly: true, cfProtectedNodeIds: true } } } } as const;
const MAX_DAILY_REQUESTS = 5000;
const MAX_BATCH_IPS = 8;

export function nodeFingerprint(node: Record<string, unknown>): string {
  const legacy = ['userId', 'serverId', 'cfDnsRecordId', 'domain', 'listenPort', 'protocol', 'transport', 'tls', 'credentialsEnc', 'exitType',
    'exitServerId', 'exitPort', 'chainCredEnc', 'socksExitEnc'].map(key => node[key] ?? null);
  if (node.publicPort == null) return fingerprint(legacy);
  const route = node.cfOriginRoute as Record<string, unknown> | null;
  return fingerprint([...legacy, node.publicPort,
    ...['zoneId', 'ref', 'rulesetId', 'ruleId', 'domain', 'port'].map(key => route?.[key] ?? null),
    ...(route?.tlsRuleId ? [route.tlsRulesetId, route.tlsRuleId] : [])]);
}

export async function boundedText(response: Response, limit: number): Promise<string> {
  if (!response.ok || !response.body) throw new Error('REMOTE_UNAVAILABLE');
  const reader = response.body.getReader();
  let text = ''; let bytes = 0;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) throw new Error('REMOTE_RESPONSE_TOO_LARGE');
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally { await reader.cancel().catch(() => undefined); }
}

@Injectable()
export class CfOptimizationService {
  private readonly logger = new Logger(CfOptimizationService.name);
  private running = false;
  constructor(private readonly prisma: PrismaService, private readonly nodes: NodesService, private readonly cf: CfAccessService) {}

  private scopeMode(): 'auto' | 'restricted' {
    const mode = process.env.CF_OPTIMIZATION_SCOPE_MODE ?? 'auto';
    if (mode !== 'auto' && mode !== 'restricted') throw new Error('INVALID_PROBE_SCOPE_MODE');
    return mode;
  }
  private inScope(probe: CfProbe, nodeId?: string): boolean {
    const mode = this.scopeMode();
    // An explicitly disabled probe stays disabled, including after automatic enrollment.
    if (probe.nodeIds?.length === 0) return false;
    return !nodeId || mode === 'auto' || !probe.nodeIds || probe.nodeIds.includes(nodeId);
  }
  private probes(nodeId?: string): CfProbe[] {
    this.scopeMode();
    return probeRegistry(process.env.CF_OPTIMIZATION_PROBES).filter(p => this.inScope(p, nodeId));
  }
  private ineligibleReason(node: AutoNode) {
    if (!node.enabled || node.status !== 'RUNNING') return 'NODE_INACTIVE' as const;
    if (!isCfManagedNode(node)) return 'UNSUPPORTED_NODE' as const;
    if (!node.subscriptionNodes?.some(({ subscription }) => subscription.ownerId === node.userId
      && (subscription.cfOnly || subscription.cfProtectedNodeIds.includes(node.id) || isCfXhttp(node)))) {
      return 'NO_AUTO_SUBSCRIPTION' as const;
    }
    return null;
  }
  private async eligibleNodes() {
    const nodes = await this.prisma.node.findMany({ where: { enabled: true, status: 'RUNNING',
      subscriptionNodes: { some: { subscription: { cfAuto: true } } } },
      include: { subscriptionNodes: AUTO_SUBSCRIPTIONS } });
    return nodes.filter(node => !this.ineligibleReason(node));
  }
  private probeFingerprint(probe: CfProbe): string {
    return fingerprint([probe, fingerprint(process.env[probe.tokenEnv] ?? '')]);
  }
  private rowFingerprint(node: Record<string, unknown>, probe: CfProbe): string {
    return fingerprint([nodeFingerprint(node), this.probeFingerprint(probe)]);
  }

  private monthlyLimit(): number | null {
    const raw = process.env.CF_OPTIMIZATION_MAX_MONTHLY_BATCHES
      ?? (process.env.CF_OPTIMIZATION_LOW_BUDGET === 'true' ? '200' : undefined);
    if (raw === undefined) return null;
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) > 1_000_000) {
      throw new Error('INVALID_MONTHLY_BUDGET');
    }
    return Number(raw);
  }

  private intervalMinutes(): number {
    const raw = process.env.CF_OPTIMIZATION_INTERVAL_MINUTES ?? '5';
    if (!/^(5|10|15|20|30|60|120)$/.test(raw)) throw new Error('INVALID_PROBE_INTERVAL');
    return Number(raw);
  }

  private freshMs(): number {
    if (process.env.CF_OPTIMIZATION_LOW_BUDGET === 'true') return FRESH_MS;
    try { return freshWindowMs(this.intervalMinutes()); } catch { return FRESH_MS; }
  }

  private async reserveMonthlyBatch(now: number, limit: number): Promise<boolean> {
    // Independent lock also protects bounded manual validation and multiple panel replicas.
    return withPostgresAdvisoryLocks(['cf-optimization-monthly-budget'], async () => {
      const key = `monthly:${new Date(now).toISOString().slice(0, 7)}`;
      const row = await this.prisma.cfOptimizationState.findUnique({ where: { key } });
      const used = (row?.value as { batches?: number } | undefined)?.batches ?? 0;
      if (!Number.isSafeInteger(used) || used < 0) throw new Error('INVALID_MONTHLY_USAGE');
      if (used >= limit) return false;
      const value = { batches: used + 1 };
      await this.prisma.cfOptimizationState.upsert({ where: { key }, create: { key, value }, update: { value } });
      return true;
    }, { lockWaitMs: 1000 });
  }

  async ranges(): Promise<string[]> {
    const row = await this.prisma.cfOptimizationState.findUnique({ where: { key: 'ranges' } });
    const value = row?.value as { cidrs?: string[] } | undefined;
    return value?.cidrs ?? CF_IP_RANGES;
  }

  async syncRanges(now: number): Promise<void> {
    const row = await this.prisma.cfOptimizationState.findUnique({ where: { key: 'ranges' } });
    if (row && now - row.updatedAt.getTime() < 86400_000) return;
    try {
      const v4 = rangeList(await boundedText(await fetch('https://www.cloudflare.com/ips-v4',
        { redirect: 'error', signal: AbortSignal.timeout(10_000) }), 16384), 4);
      const v6 = rangeList(await boundedText(await fetch('https://www.cloudflare.com/ips-v6',
        { redirect: 'error', signal: AbortSignal.timeout(10_000) }), 16384), 6);
      const value = { cidrs: [...v4, ...v6], fetchedAt: now };
      await this.prisma.cfOptimizationState.upsert({ where: { key: 'ranges' }, create: { key: 'ranges', value }, update: { value } });
      await this.prisma.cfOptimizationState.deleteMany({ where: { key: 'ranges-error' } });
    } catch {
      const value = { at: now, error: 'OFFICIAL_RANGES_UNAVAILABLE_OR_REVIEW_REQUIRED' };
      await this.prisma.cfOptimizationState.upsert({ where: { key: 'ranges-error' }, create: { key: 'ranges-error', value }, update: { value } });
    }
  }

  async variants(exported: NodeExportInfo, node: Record<string, unknown> & { id: string }, defaultIp: string | null) {
    const ranges = await this.ranges();
    const now = Date.now();
    const freshMs = this.freshMs();
    const rows = await this.prisma.cfOptimization.findMany({ where: { nodeId: node.id } });
    let probes: CfProbe[] = [];
    try { probes = this.probes(node.id); } catch { /* Invalid registry must not publish attributed rankings. */ }
    const regions = [...new Map(probes.filter(p => p.regionKey).map(p => [p.regionKey!, { key: p.regionKey!, label: p.region }])).values()];
    const measured = rows.flatMap(row => {
      const probe = probes.find(p => p.id === row.probeId);
      if (!probe || row.fingerprint !== this.rowFingerprint(node, probe)
        || ['PROBE_IDENTITY_OR_CAPABILITY_MISMATCH', 'INVALID_PROBE_RESULT'].includes(row.error ?? '')) return [];
      const age = now - row.checkedAt.getTime();
      if (age > STALE_MS) return [];
      const observations = (row.published as unknown as CfObservation[]).filter(o => allowedByRanges(o.ip, ranges)
        && now - o.checkedAt <= STALE_MS && o.failed < 2);
      const fresh = observations.filter(o => now - o.checkedAt <= freshMs);
      const stale = observations.filter(o => now - o.checkedAt > freshMs);
      return [{ region: age <= freshMs && probe.regionKey ? { key: probe.regionKey, label: probe.region } : undefined, observations: fresh },
        { region: undefined, observations: stale }];
    });
    return automaticVariants(exported, node.id, regionalCandidates(measured, regions), defaultIp && allowedByRanges(defaultIp, ranges) ? defaultIp : null, regions);
  }

  async status(nodeId: string, userId: string) {
    const node = await this.prisma.node.findFirst({ where: { id: nodeId, userId }, include: { subscriptionNodes: AUTO_SUBSCRIPTIONS } });
    if (!node) throw new NotFoundException('Node not found');
    const rows = await this.prisma.cfOptimization.findMany({ where: { nodeId } });
    const ranges = await this.prisma.cfOptimizationState.findUnique({ where: { key: 'ranges' } });
    const rangeError = await this.prisma.cfOptimizationState.findUnique({ where: { key: 'ranges-error' } });
    const paused = !!await this.prisma.cfOptimizationState.findUnique({ where: { key: `pause:${nodeId}` } });
    let monthlyLimit: number | null = null; let budgetError = false;
    try { monthlyLimit = this.monthlyLimit(); } catch { budgetError = true; }
    let probes: CfProbe[] = []; let allProbes: CfProbe[] = []; let registryError = false;
    let scopeMode: 'auto' | 'restricted' | null = null;
    try { scopeMode = this.scopeMode(); allProbes = this.probes(); probes = this.probes(node.id); } catch { registryError = true; }
    const now = Date.now();
    const monthly = await this.prisma.cfOptimizationState.findUnique({ where: { key: `monthly:${new Date(now).toISOString().slice(0, 7)}` } });
    const used = (monthly?.value as { batches?: number } | undefined)?.batches ?? 0;
    if (!Number.isSafeInteger(used) || used < 0) budgetError = true;
    const lowBudget = process.env.CF_OPTIMIZATION_LOW_BUDGET === 'true';
    let intervalMinutes: number | null = null;
    try { intervalMinutes = this.intervalMinutes(); } catch { budgetError = true; }
    const batchesPerDay = lowBudget ? 6 : intervalMinutes ? 1440 / intervalMinutes : 0;
    const eligible = registryError ? [] : await this.eligibleNodes();
    const assignments = allProbes.map(p => eligible.filter(n => this.inScope(p, n.id)).length);
    const estimatedMonthlyBatchesPerNode = probes.length * batchesPerDay * 30;
    const estimatedMonthlyBatchesTotal = assignments.reduce((sum, count) => sum + count, 0) * batchesPerDay * 30;
    const estimatedMaxDailyRequestsPerProbe = Math.max(0, ...assignments) * batchesPerDay * MAX_BATCH_IPS;
    const regions = [...new Map(probes.filter(p => p.regionKey).map(p => [p.regionKey!, { key: p.regionKey!, label: p.region }])).values()];
    const reason = this.ineligibleReason(node);
    const freshMs = this.freshMs();
    const profiles = probes.map(p => {
      const row = rows.find(r => r.probeId === p.id && r.fingerprint === this.rowFingerprint(node, p));
      return { probeId: p.id, regionKey: p.regionKey ?? null, region: p.region, networkType: 'CLOUD', carrier: 'GENERIC',
        classification: p.regionKey ? 'REGIONAL' : 'GENERIC', checkedAt: row?.checkedAt ?? null,
        stale: !row || now - row.checkedAt.getTime() > freshMs,
        error: row?.error ?? null, revision: row?.revision ?? 0,
        candidates: row?.published ?? [], observations: row?.observations ?? [] };
    });
    const freshProbeIds = new Set(rows.filter(r => probes.some(p => p.id === r.probeId && r.fingerprint === this.rowFingerprint(node, p))
      && !['PROBE_IDENTITY_OR_CAPABILITY_MISMATCH', 'INVALID_PROBE_RESULT'].includes(r.error ?? '')
      && now - r.checkedAt.getTime() <= freshMs && Array.isArray(r.published)
      && (r.published as unknown as CfObservation[]).some(o => now - o.checkedAt <= freshMs && o.failed < 2
        && allowedByRanges(o.ip, (ranges?.value as { cidrs?: string[] } | undefined)?.cidrs ?? CF_IP_RANGES))).map(r => r.probeId));
    const enabled = process.env.CF_OPTIMIZATION_ENABLED === 'true';
    const state = reason ? 'INELIGIBLE' : registryError || budgetError ? 'CONFIG_ERROR' : !enabled ? 'DISABLED'
      : paused ? 'PAUSED' : !probes.length ? 'NO_PROBES' : monthlyLimit !== null && used >= monthlyLimit ? 'BUDGET_EXHAUSTED'
      : freshProbeIds.size ? 'READY' : profiles.some(p => p.error) ? 'PROBE_ERROR'
      : profiles.every(p => !p.checkedAt || p.checkedAt.getTime() === 0) ? 'WAITING_FIRST_PROBE'
      : profiles.every(p => p.stale) ? 'STALE' : 'MEASURING';
    return {
      enabled, paused, registryError,
      enrollment: { mode: scopeMode, eligible: !reason, reason, state,
        probeCount: probes.length, availableProbeCount: allProbes.length },
      transport: node.transport, tls: node.tls,
      compatibility: isCfXhttp(node) ? 'XHTTP_CAPABLE_CLIENT' : 'WS_COMPATIBLE',
      budget: { lowBudget, intervalMinutes, monthlyLimit, used: budgetError ? null : used,
        remaining: budgetError || monthlyLimit === null ? null : Math.max(0, monthlyLimit - used),
        estimatedMonthlyBatchesPerNode, estimatedMonthlyBatchesTotal, eligibleNodeCount: eligible.length,
        estimatedMaxDailyRequestsPerProbe, dailyRequestLimitPerProbe: MAX_DAILY_REQUESTS,
        dailyConstrained: estimatedMaxDailyRequestsPerProbe > MAX_DAILY_REQUESTS,
        constrained: monthlyLimit !== null && estimatedMonthlyBatchesTotal > monthlyLimit, error: budgetError },
      regions,
      missingCarriers: [], // Transitional API field for already loaded pre-regional admin pages.
      rangeUpdatedAt: ranges?.updatedAt ?? null, rangeError: !!rangeError,
      profiles,
      missingRegions: regions.filter(region => !probes.some(p => p.regionKey === region.key && freshProbeIds.has(p.id))).map(r => r.key),
    };
  }

  async rollback(nodeId: string, userId: string) {
    const node = await this.prisma.node.findFirst({ where: { id: nodeId, userId } });
    if (!node) throw new NotFoundException('Node not found');
    return withPostgresAdvisoryLocks(['cf-optimization'], async () => {
      const ranges = await this.ranges(); const probes = this.probes(node.id);
      const rows = await this.prisma.cfOptimization.findMany({ where: { nodeId } });
      const updates = rows.filter(r => !['PROBE_IDENTITY_OR_CAPABILITY_MISMATCH', 'INVALID_PROBE_RESULT'].includes(r.error ?? '')
        && probes.some(p => p.id === r.probeId && r.fingerprint === this.rowFingerprint(node, p)))
        .map(row => ({ row, prior: (row.previous as unknown as CfObservation[]).filter(o => Date.now() - o.checkedAt <= STALE_MS
          && allowedByRanges(o.ip, ranges) && !(row.observations as unknown as CfObservation[]).some(n => n.ip === o.ip && n.failed >= 2)) }));
      if (!updates.some(u => u.prior.length)) throw new BadRequestException('No safe previous CF snapshot available');
      // Freeze this node's optimization until an explicit resume; exports still enforce age and CF membership.
      await this.prisma.$transaction([
        ...updates.map(({ row, prior }) => this.prisma.cfOptimization.update({ where: { id: row.id },
          data: { published: JSON.parse(JSON.stringify(prior)), previous: row.published!, revision: { increment: 1 } } })),
        this.prisma.cfOptimizationState.upsert({ where: { key: `pause:${nodeId}` },
          create: { key: `pause:${nodeId}`, value: true }, update: { value: true } }),
      ]);
      return { rolledBack: true, paused: true };
    }, { lockWaitMs: 1000 });
  }

  async resume(nodeId: string, userId: string) {
    if (!await this.prisma.node.findFirst({ where: { id: nodeId, userId }, select: { id: true } })) throw new NotFoundException('Node not found');
    await withPostgresAdvisoryLocks(['cf-optimization'], async () => {
      await this.prisma.cfOptimizationState.deleteMany({ where: { key: `pause:${nodeId}` } });
    }, { lockWaitMs: 1000 });
    return { paused: false };
  }

  @Cron('0 */5 * * * *')
  async tick(): Promise<void> {
    if (this.running || process.env.CF_OPTIMIZATION_ENABLED !== 'true') return;
    const time = new Date(Date.now());
    const lowBudget = process.env.CF_OPTIMIZATION_LOW_BUDGET === 'true';
    if (lowBudget && (time.getUTCHours() % 8 !== 0 || time.getUTCMinutes() >= 10)) return;
    this.running = true;
    try {
      const interval = this.intervalMinutes();
      const utcMinuteOfDay = time.getUTCHours() * 60 + time.getUTCMinutes();
      if (!lowBudget && utcMinuteOfDay % interval !== 0) return;
      await withPostgresAdvisoryLocks(['cf-optimization'], async () => {
        const probes = this.probes();
        if (!probes.length) return;
        const started = Date.now();
        await this.syncRanges(started);
        const nodes = await this.eligibleNodes();
        const previous = await this.prisma.cfOptimization.findMany({ where: { nodeId: { in: nodes.map(n => n.id) } } });
        const jobs = nodes.flatMap(node => probes.filter(p => this.inScope(p, node.id)).map(probe => ({ node, probe,
          last: previous.find(r => r.nodeId === node.id && r.probeId === probe.id)?.attemptedAt.getTime() ?? 0 })))
          .sort((a, b) => a.last - b.last);
        for (const job of jobs) {
          if (Date.now() - started > 180_000) break;
          // Deduplicate paired rounds by slot, not elapsed time since a queued job started.
          const alreadyAttempted = lowBudget ? Math.floor(job.last / 300_000) >= Math.floor(started / 300_000)
            : started - job.last < 240_000;
          if (alreadyAttempted || await this.prisma.cfOptimizationState.findUnique({ where: { key: `pause:${job.node.id}` } })) continue;
          const retry = (await this.prisma.cfOptimizationState.findUnique({ where: { key: `retry:${job.node.id}:${job.probe.id}` } }))?.value as { nextAt?: number } | undefined;
          if ((retry?.nextAt ?? 0) > started) continue;
          await this.measure(job.node, job.probe);
        }
        await this.prisma.cfOptimizationState.deleteMany({ where: { key: { startsWith: 'budget:' }, updatedAt: { lt: new Date(started - 7 * 86400_000) } } });
      }, { lockWaitMs: 1 });
    } catch {
      // Do not log remote URLs, credentials, request bodies or arbitrary remote errors.
      this.logger.warn('CF optimization cycle deferred; check registry, lock and database health');
    } finally { this.running = false; }
  }

  async measure(node: Awaited<ReturnType<PrismaService['node']['findFirstOrThrow']>>, probe: CfProbe): Promise<void> {
    const now = Date.now(); const identity = this.rowFingerprint(node, probe);
    const existing = await this.prisma.cfOptimization.findUnique({ where: { nodeId_probeId: { nodeId: node.id, probeId: probe.id } } });
    const old = existing?.fingerprint === identity ? existing : null;
    const observed = (old?.observations ?? []) as unknown as CfObservation[];
    const published = (old?.published ?? []) as unknown as CfObservation[];
    let phase = 'PROBE_UNAVAILABLE';
    try {
      assertCfManagedNode(node);
      const xhttp = isCfXhttp(node);
      const credentials = await this.nodes.getCredentials(node.id, node.userId);
      const profile = xhttp ? cfXhttpProfile(cfXhttpCredentials(credentials, node.domain!)) : null;
      const token = process.env[probe.tokenEnv];
      if (!token || token.length < 32) throw new Error('Missing authenticated probe');
      phase = 'INVALID_MONTHLY_BUDGET';
      const monthlyLimit = this.monthlyLimit();
      phase = 'MONTHLY_BUDGET_UNAVAILABLE';
      if (monthlyLimit !== null && !await this.reserveMonthlyBatch(now, monthlyLimit)) {
        phase = 'MONTHLY_BUDGET_EXHAUSTED';
        throw new Error('Monthly budget exhausted');
      }
      // Count before even /capabilities: failed/auth-rejected cloud calls still incur costs.
      phase = 'PROBE_UNAVAILABLE';
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
      const capabilities = JSON.parse(await boundedText(await fetch(`${probe.url.replace(/\/$/, '')}/capabilities`,
        { headers, redirect: 'error', signal: AbortSignal.timeout(10_000) }), 8192));
      phase = 'PROBE_IDENTITY_OR_CAPABILITY_MISMATCH';
      if (capabilities.protocol !== 2 || capabilities.probeId !== probe.id
        || !Array.isArray(capabilities.features) || !capabilities.features.includes(profile?.feature ?? 'vless-ws-tls')
        || (profile && (!Array.isArray(capabilities.protocols) || !capabilities.protocols.includes(profile.protocol)))
        || (probe.regionKey && (capabilities.regionKey !== probe.regionKey || capabilities.networkType !== 'CLOUD'))
        || (probe.expectedEgressIp && capabilities.egressIp !== probe.expectedEgressIp)) throw new Error('Probe mismatch');
      const ranges = await this.ranges(); const dns = await this.cf.defaultIp(node.domain!);
      const discoveryDue = !old || now - old.discoveredAt.getTime() >= 6 * 3600_000;
      const pool = discoveryDue ? discoverCandidates(ranges, `${probe.id}:${node.id}:${Math.floor(now / (6 * 3600_000))}`,
        dns ? [dns] : [], published.map(o => o.ip)) : observed.map(o => o.ip);
      // Prioritize incumbents, then untested/probation candidates; failed addresses cool down for six hours.
      const freshMs = this.freshMs();
      const probation = (ip: string) => observed.some(o => o.ip === ip && o.passed === 1 && now - o.checkedAt <= freshMs) ? 0 : 1;
      const ips = [...new Set([...published.map(o => o.ip), ...pool.sort((a, b) => probation(a) - probation(b)
        || (observed.find(o => o.ip === a)?.checkedAt ?? 0) - (observed.find(o => o.ip === b)?.checkedAt ?? 0))])]
        .filter(ip => allowedByRanges(ip, ranges) && !observed.some(o => o.ip === ip && o.failed >= 2 && now - o.checkedAt < 6 * 3600_000)).slice(0, MAX_BATCH_IPS);
      if (!ips.length) throw new Error('No candidates');
      const key = `budget:${probe.id}:${new Date(now).toISOString().slice(0, 10)}`;
      const budget = (await this.prisma.cfOptimizationState.findUnique({ where: { key } }))?.value as { requests?: number; bytes?: number } | undefined;
      const availableDownloads = Math.max(0, Math.min(3, Math.floor((100 * 1024 * 1024 - (budget?.bytes ?? 0)) / (1024 * 1024))));
      const downloadIps = observed.filter(o => o.passed >= 2 && !o.failed && ips.includes(o.ip) && now - (o.bandwidthAt ?? 0) >= 6 * 3600_000)
        .sort((a, b) => (a.bandwidthAt ?? 0) - (b.bandwidthAt ?? 0)).map(o => o.ip).slice(0, availableDownloads);
      const requests = (budget?.requests ?? 0) + ips.length;
      const downloadBytes = (budget?.bytes ?? 0) + downloadIps.length * 1024 * 1024;
      phase = 'DAILY_BUDGET_EXHAUSTED';
      if (requests > MAX_DAILY_REQUESTS) throw new Error('Budget exhausted');
      const value = { requests, bytes: downloadBytes };
      await this.prisma.cfOptimizationState.upsert({ where: { key }, create: { key, value }, update: { value } });
      phase = 'PROBE_UNAVAILABLE';
      const batch = JSON.parse(await boundedText(await fetch(`${probe.url.replace(/\/$/, '')}/probe`, { method: 'POST', headers,
        redirect: 'error', signal: AbortSignal.timeout(90_000), body: JSON.stringify({ ips, domain: node.domain,
          uuid: credentials.uuid, path: credentials.path || '/', downloadIps,
          ...(profile ? { protocol: profile.protocol, transport: 'XHTTP', mode: profile.mode,
            ...(profile.protocol === 4 ? { alpn: profile.alpn } : {}) } : {}) }) }), 32768));
      phase = 'INVALID_PROBE_RESULT';
      if (batch.protocol !== (profile?.protocol ?? 2) || (profile && (batch.transport !== 'XHTTP' || batch.mode !== profile.mode
        || (profile.protocol === 4 && batch.alpn !== profile.alpn)))
        || batch.probeId !== probe.id || (probe.regionKey && (batch.regionKey !== probe.regionKey || batch.networkType !== 'CLOUD'))
        || (probe.expectedEgressIp && batch.egressIp !== probe.expectedEgressIp)
        || !Array.isArray(batch.results) || batch.results.length !== ips.length) throw new Error('Invalid batch');
      const results = batch.results as CfMeasurement[];
      if (new Set(results.map(r => r.ip)).size !== ips.length || results.some(r => !ips.includes(r.ip) || typeof r.ok !== 'boolean'
        || !Number.isFinite(r.latency) || (r.bytes !== undefined && (!downloadIps.includes(r.ip) || !Number.isFinite(r.bytes)
          || r.bytes !== 1024 * 1024 || !Number.isFinite(r.durationMs) || r.durationMs! <= 0 || r.durationMs! > 20_000)))) throw new Error('Invalid measurements');
      const observations = updateObservations(observed, results, now, freshMs);
      // Keep yet-unprobed discoveries in the bounded queue for subsequent rounds.
      for (const ip of pool) if (!observations.some(o => o.ip === ip)) observations.push({ ip, passed: 0, failed: 0, latency: 60_000, checkedAt: 0 });
      const next = rankCandidates(observations, published, now, freshMs);
      const changed = fingerprint(next.map(o => o.ip)) !== fingerprint(published.map(o => o.ip));
      // Configuration changes/deletion during a probe invalidate its outcome.
      const current = await this.prisma.node.findUnique({ where: { id: node.id } });
      if (!current || nodeFingerprint(current) !== nodeFingerprint(node) || !current.enabled || current.status !== 'RUNNING') return;
      const data = { fingerprint: identity, profile: probe.regionKey ? `REGION:${probe.regionKey}` : 'GENERIC', region: probe.region,
        observations: JSON.parse(JSON.stringify(observations.slice(0, 64))), published: JSON.parse(JSON.stringify(next)),
        previous: changed ? JSON.parse(JSON.stringify(published)) : (old?.previous ?? []),
        checkedAt: new Date(now), attemptedAt: new Date(now), discoveredAt: discoveryDue ? new Date(now) : old!.discoveredAt, error: null,
        revision: (old?.revision ?? 0) + (changed ? 1 : 0) };
      await this.prisma.cfOptimization.upsert({ where: { nodeId_probeId: { nodeId: node.id, probeId: probe.id } },
        create: { nodeId: node.id, probeId: probe.id, ...data }, update: data });
      await this.prisma.cfOptimizationState.deleteMany({ where: { key: `retry:${node.id}:${probe.id}` } });
    } catch {
      const key = `retry:${node.id}:${probe.id}`;
      const retry = (await this.prisma.cfOptimizationState.findUnique({ where: { key } }))?.value as { failures?: number } | undefined;
      const failures = Math.min(8, (retry?.failures ?? 0) + 1);
      const nextAt = phase === 'DAILY_BUDGET_EXHAUSTED' ? (Math.floor(now / 86400_000) + 1) * 86400_000
        : phase === 'MONTHLY_BUDGET_EXHAUSTED' ? Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() + 1, 1)
        : now + Math.min(3600_000, 300_000 * 2 ** (failures - 1));
      const value = { failures, nextAt };
      await this.prisma.cfOptimizationState.upsert({ where: { key }, create: { key, value }, update: { value } });
      // A failed worker is not evidence that every candidate or the origin is down.
      if (existing) await this.prisma.cfOptimization.updateMany({ where: { id: existing.id }, data: { error: phase, attemptedAt: new Date(now) } });
      else await this.prisma.cfOptimization.create({ data: { nodeId: node.id, probeId: probe.id, fingerprint: identity,
        profile: probe.regionKey ? `REGION:${probe.regionKey}` : 'GENERIC', region: probe.region, observations: [], published: [], previous: [],
        checkedAt: new Date(0), attemptedAt: new Date(now), discoveredAt: new Date(0), error: phase } }).catch(() => undefined);
    }
  }
}
