/**
 * Pure, zero-dependency helpers for generating clear, client-friendly node names
 * containing region, protocol/access hints, and chain topology (entry -> exit).
 */

export const DEFAULT_MAX_NODE_NAME_LENGTH = 64;

const ISO_COUNTRY_PATTERN = /^[A-Z]{2}$/;
const REGION_NAME_OVERRIDES: Record<string, string> = {
  HK: '香港',
  TW: '台湾',
  MO: '澳门',
};

const PRESET_SHORT_LABELS: Record<string, string> = {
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
};

export interface NodeNamingServer {
  id?: string | null;
  name?: string | null;
  region?: string | null;
  countryCode?: string | null;
}

export interface ResolveServerRegionOptions {
  /** Include a short server name suffix when the label comes from a region/country code. Defaults to true. */
  includeServerName?: boolean;
}

export interface NodeProtocolLabelInput {
  preset?: string | null;
  protocol?: string | null;
  transport?: string | null;
  tls?: string | null;
  xhttpAlpn?: string | null;
}

export interface SuggestedNodeNameInput extends NodeProtocolLabelInput {
  server?: NodeNamingServer | null;
  deployMode?: 'direct' | 'chain';
  exitType?: 'MANAGED_SERVER' | 'SOCKS5' | null;
  exitServer?: NodeNamingServer | null;
  socksExitName?: string | null;
  socksUri?: string | null;
  existingNames?: Iterable<string>;
  maxLength?: number;
}

let cachedRegionDisplayNames: Intl.DisplayNames | null | undefined;
let cachedEnglishRegionDisplayNames: Intl.DisplayNames | null | undefined;
let cachedGraphemeSegmenter: Intl.Segmenter | null | undefined;

function getRegionDisplayNames(): Intl.DisplayNames | null {
  if (cachedRegionDisplayNames !== undefined) return cachedRegionDisplayNames;
  try {
    cachedRegionDisplayNames = new Intl.DisplayNames(['zh-CN'], { type: 'region' });
  } catch {
    cachedRegionDisplayNames = null;
  }
  return cachedRegionDisplayNames;
}

function getEnglishRegionDisplayNames(): Intl.DisplayNames | null {
  if (cachedEnglishRegionDisplayNames !== undefined) return cachedEnglishRegionDisplayNames;
  try {
    cachedEnglishRegionDisplayNames = new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    cachedEnglishRegionDisplayNames = null;
  }
  return cachedEnglishRegionDisplayNames;
}

function getGraphemeSegmenter(): Intl.Segmenter | null {
  if (cachedGraphemeSegmenter !== undefined) return cachedGraphemeSegmenter;
  try {
    cachedGraphemeSegmenter = new Intl.Segmenter('zh-CN', { granularity: 'grapheme' });
  } catch {
    cachedGraphemeSegmenter = null;
  }
  return cachedGraphemeSegmenter;
}

function normalizeIsoCountryCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase();
  return ISO_COUNTRY_PATTERN.test(upper) ? upper : null;
}

function cleanSegment(value: string | null | undefined): string {
  if (!value) return '';
  // eslint-disable-next-line no-control-regex -- Strip control chars so generated names stay safe for DTOs, systemd, and URIs.
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function truncateByUtf16Units(value: string, maxUnits: number): string {
  if (maxUnits <= 0) return '';
  if (value.length <= maxUnits) return value;
  const segmenter = getGraphemeSegmenter();
  const units = segmenter
    ? Array.from(segmenter.segment(value), (part) => part.segment)
    : Array.from(value);
  let result = '';
  let length = 0;
  for (const unit of units) {
    if (length + unit.length > maxUnits) break;
    result += unit;
    length += unit.length;
  }
  return result.replace(/[\s·→-]+$/, '').trim();
}

/** Convert an ISO 3166-1 alpha-2 country code (e.g. "JP") to a flag emoji (e.g. "🇯🇵"). */
export function countryCodeToFlag(code: string | null | undefined): string | null {
  const upper = normalizeIsoCountryCode(code);
  if (!upper) return null;
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65,
  );
}

/** Convert an ISO 3166-1 alpha-2 country code to a concise Simplified Chinese region name. */
export function countryCodeToZhName(code: string | null | undefined): string | null {
  const upper = normalizeIsoCountryCode(code);
  if (!upper) return null;
  if (REGION_NAME_OVERRIDES[upper]) return REGION_NAME_OVERRIDES[upper];
  const displayNames = getRegionDisplayNames();
  if (!displayNames) return null;
  try {
    const localized = displayNames.of(upper);
    if (!localized || localized === upper || localized === '未知地区') return null;
    return localized;
  } catch {
    return null;
  }
}

function countryCodeToEnName(code: string | null | undefined): string | null {
  const upper = normalizeIsoCountryCode(code);
  if (!upper) return null;
  const displayNames = getEnglishRegionDisplayNames();
  if (!displayNames) return null;
  try {
    const localized = displayNames.of(upper);
    if (!localized || localized === upper) return null;
    return localized;
  } catch {
    return null;
  }
}

function formatServerDisambiguator(server: NodeNamingServer, isoCode: string | null): string | null {
  const rawName = cleanSegment(server.name);
  if (!rawName) return null;
  let short = rawName;
  if (isoCode && rawName.includes('·')) {
    const idx = rawName.indexOf('·');
    const prefix = rawName.slice(0, idx).trim().toLowerCase();
    const rest = rawName.slice(idx + 1).trim();
    const enName = countryCodeToEnName(isoCode)?.toLowerCase();
    const zhName = countryCodeToZhName(isoCode)?.toLowerCase();
    if (rest && (prefix === enName || prefix === zhName || prefix === isoCode.toLowerCase())) {
      short = rest;
    }
  }
  return truncateByUtf16Units(short, 20) || null;
}

/**
 * Format a server's region label with fallback chain:
 * countryCode -> 2-letter ISO region -> custom region text -> server.name -> "节点".
 * Appends a concise "(serverName)" suffix by default when the label comes from a
 * region/country rather than falling back to server.name.
 */
export function resolveServerRegionLabel(
  server?: NodeNamingServer | null,
  options?: ResolveServerRegionOptions,
): string {
  const isoCode = normalizeIsoCountryCode(server?.countryCode)
    ?? normalizeIsoCountryCode(server?.region);
  let baseLabel = '';
  let fromRegion = false;

  if (isoCode) {
    const flag = countryCodeToFlag(isoCode);
    const zhName = countryCodeToZhName(isoCode);
    if (flag && zhName) baseLabel = `${flag} ${zhName}`;
    else if (flag) baseLabel = `${flag} ${isoCode}`;
    else if (zhName) baseLabel = zhName;
    else baseLabel = isoCode;
    fromRegion = true;
  } else {
    const rawRegion = cleanSegment(server?.region);
    if (rawRegion) {
      baseLabel = truncateByUtf16Units(rawRegion, 20) || rawRegion;
      fromRegion = true;
    } else {
      const rawName = cleanSegment(server?.name);
      baseLabel = rawName ? (truncateByUtf16Units(rawName, 20) || rawName) : '节点';
    }
  }

  const includeServerName = options?.includeServerName ?? true;
  if (includeServerName && fromRegion && server) {
    const disambiguator = formatServerDisambiguator(server, isoCode);
    if (disambiguator && disambiguator.toLowerCase() !== baseLabel.toLowerCase()) {
      return `${baseLabel} (${disambiguator})`;
    }
  }

  return baseLabel;
}

/** Format a concise protocol/access label from a preset key or raw node shape fields. */
export function formatProtocolLabel(input: NodeProtocolLabelInput): string {
  const preset = input.preset?.trim().toUpperCase();
  if (preset && PRESET_SHORT_LABELS[preset]) return PRESET_SHORT_LABELS[preset];

  const protocol = input.protocol?.trim().toUpperCase();
  if (!protocol) return '';

  const transport = input.transport?.trim().toUpperCase() || null;
  const tls = input.tls?.trim().toUpperCase() || 'NONE';
  const xhttpAlpn = input.xhttpAlpn?.trim().toLowerCase() || null;

  switch (protocol) {
    case 'VLESS': {
      if (transport === 'XHTTP' && tls === 'TLS') {
        if (xhttpAlpn === 'h3') return 'VLESS-XHTTP-H3-CDN';
        if (xhttpAlpn === 'h2') return 'VLESS-XHTTP-H2-CDN';
        return 'VLESS-XHTTP-CDN';
      }
      if (transport === 'WS' && tls === 'TLS') return 'VLESS-WS-CDN';
      if (transport === 'XHTTP' && tls === 'REALITY') return 'VLESS-XHTTP-Reality';
      if ((!transport || transport === 'TCP') && tls === 'REALITY') return 'VLESS-Reality';
      const parts = ['VLESS'];
      if (transport) parts.push(transport);
      if (tls === 'REALITY') parts.push('Reality');
      else if (tls === 'TLS') parts.push('TLS');
      return parts.join('-');
    }
    case 'VMESS': {
      const parts = ['VMess'];
      if (transport) parts.push(transport);
      if (tls === 'REALITY') parts.push('Reality');
      else if (tls === 'TLS') parts.push('TLS');
      return parts.join('-');
    }
    case 'TROJAN': {
      const parts = ['Trojan'];
      if (transport) parts.push(transport);
      if (tls === 'TLS') parts.push('TLS');
      return parts.join('-');
    }
    case 'SHADOWSOCKS':
      return 'SS';
    case 'HYSTERIA2':
      return 'Hysteria2';
    case 'TUIC':
      return 'TUIC-v5';
    case 'ANYTLS':
      return 'AnyTLS';
    case 'SOCKS5':
      return 'SOCKS5';
    case 'HTTP':
      return tls === 'TLS' ? 'HTTPS' : 'HTTP';
    default:
      return cleanSegment(protocol);
  }
}

/**
 * Safely extract only the URL fragment remark from a SOCKS URI without reading
 * or returning credentials, hostnames, or IP addresses.
 */
export function extractSocksFragmentName(socksUri: string | null | undefined): string | null {
  if (!socksUri) return null;
  const trimmed = socksUri.trim();
  const hashIndex = trimmed.indexOf('#');
  if (hashIndex < 0 || hashIndex === trimmed.length - 1) return null;
  const rawFragment = trimmed.slice(hashIndex + 1);
  let decoded = rawFragment;
  try {
    decoded = decodeURIComponent(rawFragment);
  } catch {
    decoded = rawFragment;
  }
  const cleaned = cleanSegment(decoded);
  if (!cleaned) return null;
  return truncateByUtf16Units(cleaned, 24) || null;
}

/**
 * Build a deduplicated, length-clamped node name combining region, optional
 * chain exit, and concise protocol label.
 */
export function buildSuggestedNodeName(input: SuggestedNodeNameInput): string {
  if (!input.server) return '';

  const entryLabel = resolveServerRegionLabel(input.server);
  let regionPart = entryLabel;

  const isChain = input.deployMode === 'chain'
    || input.exitType === 'MANAGED_SERVER'
    || input.exitType === 'SOCKS5'
    || !!input.exitServer;

  if (isChain) {
    if (input.exitType === 'SOCKS5') {
      const socksLabel = truncateByUtf16Units(cleanSegment(input.socksExitName), 24)
        || extractSocksFragmentName(input.socksUri)
        || 'SOCKS5';
      regionPart = `${entryLabel} → ${socksLabel}`;
    } else if (input.exitServer) {
      const exitLabel = resolveServerRegionLabel(input.exitServer);
      regionPart = `${entryLabel} → ${exitLabel}`;
    }
  }

  const protocolLabel = formatProtocolLabel(input);
  const maxLength = Math.max(8, input.maxLength ?? DEFAULT_MAX_NODE_NAME_LENGTH);
  const rawBase = cleanSegment(protocolLabel ? `${regionPart} · ${protocolLabel}` : regionPart);
  const base = truncateByUtf16Units(rawBase, maxLength) || '节点';

  const used = new Set<string>();
  if (input.existingNames) {
    for (const existing of input.existingNames) {
      const normalized = existing.trim();
      if (normalized) used.add(normalized);
    }
  }

  if (!used.has(base)) return base;

  let index = 2;
  while (index < 10_000) {
    const suffix = `-${index}`;
    const candidate = `${truncateByUtf16Units(rawBase, maxLength - suffix.length) || '节点'}${suffix}`;
    if (!used.has(candidate)) return candidate;
    index++;
  }
  return `${truncateByUtf16Units(rawBase, maxLength - 5) || '节点'}-${index}`;
}

export interface BatchRenameNodeInput extends NodeProtocolLabelInput {
  id: string;
  name: string;
  createdAt?: string | Date | null;
  server?: NodeNamingServer | null;
  exitType?: 'MANAGED_SERVER' | 'SOCKS5' | null;
  exitServer?: NodeNamingServer | null;
  socksExitName?: string | null;
}

export interface BatchRenamePlanItem {
  id: string;
  currentName: string;
  suggestedName: string;
  changed: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function timestampOf(value: string | Date | null | undefined): number {
  if (!value) return 0;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Compute a deterministic, collision-free batch rename plan for existing nodes.
 * Oldest nodes keep clean base names; already-conforming nodes are left unchanged.
 */
export function buildBatchRenamePlan(
  nodes: BatchRenameNodeInput[],
  maxLength: number = DEFAULT_MAX_NODE_NAME_LENGTH,
): BatchRenamePlanItem[] {
  const ordered = [...nodes].sort((a, b) => {
    const timeDiff = timestampOf(a.createdAt) - timestampOf(b.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });

  const reserved = new Set<string>();
  const planById = new Map<string, BatchRenamePlanItem>();
  const pending: BatchRenameNodeInput[] = [];

  for (const node of ordered) {
    const currentName = node.name.trim();
    const base = buildSuggestedNodeName({
      server: node.server,
      exitType: node.exitType,
      exitServer: node.exitServer,
      socksExitName: node.socksExitName,
      protocol: node.protocol,
      transport: node.transport,
      tls: node.tls,
      xhttpAlpn: node.xhttpAlpn,
      preset: node.preset,
      existingNames: [],
      maxLength,
    });
    const suffixPattern = new RegExp(`^${escapeRegExp(base)}-(?:[2-9]|[1-9]\\d+)$`);
    const matchesRule = currentName === base || suffixPattern.test(currentName);

    if (matchesRule && !reserved.has(currentName)) {
      reserved.add(currentName);
      planById.set(node.id, {
        id: node.id,
        currentName: node.name,
        suggestedName: currentName,
        changed: false,
      });
    } else {
      pending.push(node);
    }
  }

  for (const node of pending) {
    const suggestedName = buildSuggestedNodeName({
      server: node.server,
      exitType: node.exitType,
      exitServer: node.exitServer,
      socksExitName: node.socksExitName,
      protocol: node.protocol,
      transport: node.transport,
      tls: node.tls,
      xhttpAlpn: node.xhttpAlpn,
      preset: node.preset,
      existingNames: reserved,
      maxLength,
    });
    reserved.add(suggestedName);
    planById.set(node.id, {
      id: node.id,
      currentName: node.name,
      suggestedName,
      changed: suggestedName !== node.name.trim(),
    });
  }

  return nodes.map((node) => planById.get(node.id)!);
}
