import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  buildBatchRenamePlan,
  buildSuggestedNodeName,
  countryCodeToFlag,
  countryCodeToZhName,
  extractSocksFragmentName,
  formatProtocolLabel,
  resolveServerRegionLabel,
} from '@nextpannel/shared';
import { PROTOCOL_PRESETS, SUPPORTED_PROTOCOLS } from './protocols/presets';
import { RenameNodeDto } from './dto/rename-node.dto';
import {
  buildClashProxy,
  buildClashSubscription,
  buildShareUri,
  buildSingboxOutbound,
} from '../subscriptions/uri-builder';
import { cfVariants } from '../subscriptions/cf-access.util';
import { automaticVariants } from '../subscriptions/cf-optimization.util';

describe('node naming helpers (@nextpannel/shared)', () => {
  it('converts ISO country codes to flag emojis and rejects invalid values', () => {
    expect(countryCodeToFlag('JP')).toBe('🇯🇵');
    expect(countryCodeToFlag('hk')).toBe('🇭🇰');
    expect(countryCodeToFlag(' sg ')).toBe('🇸🇬');
    expect(countryCodeToFlag('US')).toBe('🇺🇸');
    expect(countryCodeToFlag('USA')).toBeNull();
    expect(countryCodeToFlag('1A')).toBeNull();
    expect(countryCodeToFlag(null)).toBeNull();
  });

  it('uses short Chinese region overrides for HK/TW/MO and Intl names elsewhere', () => {
    expect(countryCodeToZhName('HK')).toBe('香港');
    expect(countryCodeToZhName('TW')).toBe('台湾');
    expect(countryCodeToZhName('MO')).toBe('澳门');
    expect(countryCodeToZhName('JP')).toBe('日本');
    expect(countryCodeToZhName('SG')).toBe('新加坡');
    expect(countryCodeToZhName('US')).toBe('美国');
    expect(countryCodeToZhName('INVALID')).toBeNull();
  });

  it('resolves server region label via fallback chain and appends server name by default', () => {
    expect(resolveServerRegionLabel({ name: 'vps-01', region: 'US-West', countryCode: 'jp' })).toBe('🇯🇵 日本 (vps-01)');
    expect(resolveServerRegionLabel({ name: 'vps-01', region: 'hk', countryCode: null })).toBe('🇭🇰 香港 (vps-01)');
    expect(resolveServerRegionLabel({ name: 'vps-01', region: '美西机房', countryCode: null })).toBe('美西机房 (vps-01)');
    expect(resolveServerRegionLabel({ name: 'United States · Los Angeles', region: 'US', countryCode: 'US' })).toBe('🇺🇸 美国 (Los Angeles)');
    expect(resolveServerRegionLabel({ name: 'vps-01', region: 'JP', countryCode: 'JP' }, { includeServerName: false })).toBe('🇯🇵 日本');
    expect(resolveServerRegionLabel({ name: 'Fixture' })).toBe('Fixture');
    expect(resolveServerRegionLabel({ name: '  \n\t  ' })).toBe('节点');
  });

  it('formats all 10 protocol presets concisely', () => {
    const labels = Object.fromEntries(
      SUPPORTED_PROTOCOLS.map((preset) => [preset, formatProtocolLabel({ preset })]),
    );
    expect(labels).toEqual({
      VLESS_REALITY: 'VLESS-Reality',
      VLESS_XHTTP_REALITY: 'VLESS-XHTTP-Reality',
      VLESS_XHTTP_TLS: 'VLESS-XHTTP-H2-CDN',
      VLESS_XHTTP_H3_TLS: 'VLESS-XHTTP-H3-CDN',
      VLESS_WS_TLS: 'VLESS-WS-CDN',
      VLESS_TCP_TLS: 'VLESS-TCP-TLS',
      HYSTERIA2: 'Hysteria2',
      TUIC_V5: 'TUIC-v5',
      ANYTLS: 'AnyTLS',
      VMESS_TCP: 'VMess-TCP',
    });
    for (const preset of SUPPORTED_PROTOCOLS) {
      expect(PROTOCOL_PRESETS[preset]).toBeDefined();
      expect(labels[preset].length).toBeGreaterThan(0);
    }
  });

  it('formats raw protocol shapes without falsely assuming H2 for unknown XHTTP ALPN', () => {
    expect(formatProtocolLabel({ protocol: 'VLESS', transport: 'TCP', tls: 'REALITY' })).toBe('VLESS-Reality');
    expect(formatProtocolLabel({ protocol: 'VLESS', transport: 'WS', tls: 'TLS' })).toBe('VLESS-WS-CDN');
    expect(formatProtocolLabel({ protocol: 'VLESS', transport: 'XHTTP', tls: 'TLS' })).toBe('VLESS-XHTTP-CDN');
    expect(formatProtocolLabel({ protocol: 'VLESS', transport: 'XHTTP', tls: 'TLS', xhttpAlpn: 'h2' })).toBe('VLESS-XHTTP-H2-CDN');
    expect(formatProtocolLabel({ protocol: 'VLESS', transport: 'XHTTP', tls: 'TLS', xhttpAlpn: 'h3' })).toBe('VLESS-XHTTP-H3-CDN');
    expect(formatProtocolLabel({ protocol: 'HYSTERIA2', transport: null, tls: 'TLS' })).toBe('Hysteria2');
    expect(formatProtocolLabel({ protocol: 'TUIC', transport: null, tls: 'TLS' })).toBe('TUIC-v5');
    expect(formatProtocolLabel({ protocol: 'ANYTLS', transport: null, tls: 'TLS' })).toBe('AnyTLS');
    expect(formatProtocolLabel({ protocol: 'VMESS', transport: 'TCP', tls: 'NONE' })).toBe('VMess-TCP');
    expect(formatProtocolLabel({ protocol: 'SHADOWSOCKS', tls: 'NONE' })).toBe('SS');
    expect(formatProtocolLabel({ protocol: 'HTTP', tls: 'TLS' })).toBe('HTTPS');
  });

  it('extracts only sanitized SOCKS fragment remarks without leaking credentials or host', () => {
    expect(extractSocksFragmentName('socks://user:secret@203.0.113.10:1080#US%20Home')).toBe('US Home');
    expect(extractSocksFragmentName('socks5://user:secret@203.0.113.10:1080')).toBeNull();
    expect(extractSocksFragmentName('socks://user:secret@203.0.113.10:1080#bad%ZZ')).toBe('bad%ZZ');
    expect(extractSocksFragmentName('socks://user:secret@203.0.113.10:1080#\n\t')).toBeNull();
  });

  it('builds direct and chain names with server identifiers and smallest collision suffix', () => {
    const jp = { name: 'vps-jp', region: 'JP', countryCode: 'JP' };
    const jp2 = { name: 'Oracle-JP', region: 'JP', countryCode: 'JP' };
    const hk = { name: 'vps-hk', region: 'HK', countryCode: 'HK' };
    const us = { name: 'United States · Los Angeles', region: 'US', countryCode: 'US' };

    expect(buildSuggestedNodeName({ server: jp, preset: 'VLESS_REALITY' })).toBe('🇯🇵 日本 (vps-jp) · VLESS-Reality');
    expect(buildSuggestedNodeName({ server: jp2, preset: 'VLESS_REALITY' })).toBe('🇯🇵 日本 (Oracle-JP) · VLESS-Reality');
    expect(buildSuggestedNodeName({ server: us, preset: 'HYSTERIA2' })).toBe('🇺🇸 美国 (Los Angeles) · Hysteria2');
    expect(buildSuggestedNodeName({
      server: jp,
      preset: 'VLESS_REALITY',
      existingNames: ['🇯🇵 日本 (vps-jp) · VLESS-Reality'],
    })).toBe('🇯🇵 日本 (vps-jp) · VLESS-Reality-2');
    expect(buildSuggestedNodeName({
      server: jp,
      preset: 'VLESS_REALITY',
      existingNames: ['🇯🇵 日本 (vps-jp) · VLESS-Reality', '🇯🇵 日本 (vps-jp) · VLESS-Reality-3'],
    })).toBe('🇯🇵 日本 (vps-jp) · VLESS-Reality-2');

    expect(buildSuggestedNodeName({
      server: hk,
      deployMode: 'chain',
      exitType: 'MANAGED_SERVER',
      exitServer: jp,
      preset: 'VLESS_WS_TLS',
    })).toBe('🇭🇰 香港 (vps-hk) → 🇯🇵 日本 (vps-jp) · VLESS-WS-CDN');

    const socksName = buildSuggestedNodeName({
      server: hk,
      deployMode: 'chain',
      exitType: 'SOCKS5',
      socksUri: 'socks://alice:supersecret@198.51.100.77:1080#LA%20Residential',
      preset: 'VLESS_REALITY',
    });
    expect(socksName).toBe('🇭🇰 香港 (vps-hk) → LA Residential · VLESS-Reality');
    expect(socksName).not.toContain('alice');
    expect(socksName).not.toContain('supersecret');
    expect(socksName).not.toContain('198.51.100.77');

    expect(buildSuggestedNodeName({
      server: hk,
      deployMode: 'chain',
      exitType: 'SOCKS5',
      socksUri: 'socks://alice:supersecret@198.51.100.77:1080',
      preset: 'HYSTERIA2',
    })).toBe('🇭🇰 香港 (vps-hk) → SOCKS5 · Hysteria2');

    expect(buildSuggestedNodeName({
      server: hk,
      deployMode: 'chain',
      exitType: 'MANAGED_SERVER',
      preset: 'ANYTLS',
    })).toBe('🇭🇰 香港 (vps-hk) · AnyTLS');
  });

  it('clamps overly long names safely without splitting flag emojis or exceeding maxLength', () => {
    const server = { name: 'a'.repeat(40), region: '🇯🇵'.repeat(30), countryCode: null };
    const first = buildSuggestedNodeName({
      server,
      preset: 'VLESS_XHTTP_REALITY',
      maxLength: 32,
    });
    const second = buildSuggestedNodeName({
      server,
      preset: 'VLESS_XHTTP_REALITY',
      existingNames: [first],
      maxLength: 32,
    });
    expect(first.length).toBeLessThanOrEqual(32);
    expect(second.length).toBeLessThanOrEqual(32);
    expect(second.endsWith('-2')).toBe(true);
    for (const value of [first, second]) {
      // No unpaired UTF-16 surrogates
      expect(value).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
      // Every flag emoji keeps both regional indicators paired
      const indicators = Array.from(value).filter((ch) => {
        const cp = ch.codePointAt(0) ?? 0;
        return cp >= 0x1f1e6 && cp <= 0x1f1ff;
      });
      expect(indicators.length % 2).toBe(0);
    }
  });

  it('stays compatible with share URIs, Clash YAML, sing-box JSON, and CF variants', () => {
    const name = buildSuggestedNodeName({
      server: { name: 'hk-1', region: 'HK', countryCode: 'HK' },
      deployMode: 'chain',
      exitType: 'MANAGED_SERVER',
      exitServer: { name: 'jp-1', region: 'JP', countryCode: 'JP' },
      preset: 'VLESS_WS_TLS',
    });
    const base = {
      name,
      protocol: 'VLESS',
      host: 'cdn.example.com',
      port: 443,
      transport: 'WS',
      tls: 'TLS',
      domain: 'cdn.example.com',
      credentials: { uuid: '00000000-0000-4000-8000-000000000001', path: '/ws' },
    };

    const shareUri = buildShareUri(base);
    expect(shareUri).toContain(`#${encodeURIComponent(name)}`);

    const clashProxy = buildClashProxy(base);
    expect(clashProxy).toContain(`- name: ${name}`);

    const singbox = buildSingboxOutbound(base);
    expect(singbox).toMatchObject({ tag: name });

    const fixedCf = cfVariants(base, 'node-1', ['104.16.0.1'], '104.16.0.2');
    expect(fixedCf[0].name).toBe(`${name} [CF node-1] P1`);

    const autoCf = automaticVariants(
      base,
      'node-1',
      [{ region: { key: 'ap-guangzhou', label: '广州' }, ips: ['104.16.0.1'] }],
      '104.16.0.2',
    );
    const clashYaml = buildClashSubscription(
      autoCf,
      'https://panel.example.com',
      'https://panel.example.com/api/subscriptions/link/token/cf-provider',
    );
    expect(clashYaml).toContain(name);
    expect(clashYaml).toContain('proxy-groups:');
  });

  it('builds a collision-free batch rename plan and upgrades names lacking server suffixes', () => {
    const jp = { name: 'vps-jp', region: 'JP', countryCode: 'JP' };
    const jp2 = { name: 'Oracle-JP', region: 'JP', countryCode: 'JP' };
    const hk = { name: 'vps-hk', region: 'HK', countryCode: 'HK' };
    const plan = buildBatchRenamePlan([
      {
        id: 'n-old-format-jp',
        name: '🇯🇵 日本 · VLESS-Reality',
        createdAt: '2026-10-01T00:00:00.000Z',
        server: jp,
        protocol: 'VLESS',
        transport: 'TCP',
        tls: 'REALITY',
      },
      {
        id: 'n-jp2',
        name: 'vps-jp-2',
        createdAt: '2026-10-02T00:00:00.000Z',
        server: jp2,
        protocol: 'VLESS',
        transport: 'TCP',
        tls: 'REALITY',
      },
      {
        id: 'n-already-hk',
        name: '🇭🇰 香港 (vps-hk) · VLESS-WS-CDN',
        createdAt: '2026-10-03T00:00:00.000Z',
        server: hk,
        protocol: 'VLESS',
        transport: 'WS',
        tls: 'TLS',
      },
      {
        id: 'n-chain',
        name: 'vps-hk-2',
        createdAt: '2026-10-04T00:00:00.000Z',
        server: hk,
        exitType: 'MANAGED_SERVER',
        exitServer: jp2,
        protocol: 'VLESS',
        transport: 'TCP',
        tls: 'REALITY',
      },
    ]);

    expect(plan).toEqual([
      {
        id: 'n-old-format-jp',
        currentName: '🇯🇵 日本 · VLESS-Reality',
        suggestedName: '🇯🇵 日本 (vps-jp) · VLESS-Reality',
        changed: true,
      },
      {
        id: 'n-jp2',
        currentName: 'vps-jp-2',
        suggestedName: '🇯🇵 日本 (Oracle-JP) · VLESS-Reality',
        changed: true,
      },
      {
        id: 'n-already-hk',
        currentName: '🇭🇰 香港 (vps-hk) · VLESS-WS-CDN',
        suggestedName: '🇭🇰 香港 (vps-hk) · VLESS-WS-CDN',
        changed: false,
      },
      {
        id: 'n-chain',
        currentName: 'vps-hk-2',
        suggestedName: '🇭🇰 香港 (vps-hk) → 🇯🇵 日本 (Oracle-JP) · VLESS-Reality',
        changed: true,
      },
    ]);

    const duplicateConforming = buildBatchRenamePlan([
      {
        id: 'n-1',
        name: '🇯🇵 日本 (vps-jp) · VLESS-Reality',
        createdAt: '2026-10-01T00:00:00.000Z',
        server: jp,
        protocol: 'VLESS',
        transport: 'TCP',
        tls: 'REALITY',
      },
      {
        id: 'n-2',
        name: '🇯🇵 日本 (vps-jp) · VLESS-Reality',
        createdAt: '2026-10-02T00:00:00.000Z',
        server: jp,
        protocol: 'VLESS',
        transport: 'TCP',
        tls: 'REALITY',
      },
    ]);
    expect(duplicateConforming[0]).toMatchObject({ id: 'n-1', suggestedName: '🇯🇵 日本 (vps-jp) · VLESS-Reality', changed: false });
    expect(duplicateConforming[1]).toMatchObject({ id: 'n-2', suggestedName: '🇯🇵 日本 (vps-jp) · VLESS-Reality-2', changed: true });
  });
});

describe('RenameNodeDto', () => {
  it('trims valid names and rejects blank, line-broken, and oversized names', async () => {
    const valid = plainToInstance(RenameNodeDto, { name: '  🇯🇵 日本 (vps-jp) · VLESS-Reality  ' });
    expect(valid.name).toBe('🇯🇵 日本 (vps-jp) · VLESS-Reality');
    expect(await validate(valid)).toHaveLength(0);

    for (const bad of ['', '   ', 'bad\nname', 'a'.repeat(129)]) {
      const dto = plainToInstance(RenameNodeDto, { name: bad });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    }
  });
});
