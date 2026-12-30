'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import createGlobe, { type Arc, type Globe, type Marker } from 'cobe';
import { Globe as GlobeIcon, Map as MapIcon, MapPinOff } from 'lucide-react';
import { useThemeMode } from '@/theme/ThemeContext';
import { cn } from '@/lib/utils';
import { WORLD_DOT_POINTS, WORLD_DOT_VIEWBOX } from './world-dots';
import type { Server } from '@/types/api';

export interface ServerGeoMapArc {
  fromServerId: string;
  toServerId: string;
  label?: string;
  healthy?: boolean;
}

export interface ServerGeoMapProps {
  servers: Server[];
  arcs?: ServerGeoMapArc[];
  onSelectServer?: (server: Server) => void;
  height?: number;
  className?: string;
}

/** 常用 VPS 国家/地区中心经纬度（ISO 3166-1 alpha-2） */
const COUNTRY_COORDS: Record<string, { label: string; coords: [number, number] }> = {
  SG: { label: '新加坡', coords: [1.3521, 103.8198] },
  JP: { label: '日本', coords: [35.6762, 139.6503] },
  HK: { label: '中国香港', coords: [22.3193, 114.1694] },
  TW: { label: '中国台湾', coords: [25.033, 121.5654] },
  KR: { label: '韩国', coords: [37.5665, 126.978] },
  US: { label: '美国', coords: [36.7783, -119.4179] },
  CA: { label: '加拿大', coords: [43.6532, -79.3832] },
  DE: { label: '德国', coords: [50.1109, 8.6821] },
  GB: { label: '英国', coords: [51.5074, -0.1278] },
  NL: { label: '荷兰', coords: [52.3676, 4.9041] },
  FR: { label: '法国', coords: [48.8566, 2.3522] },
  CH: { label: '瑞士', coords: [47.3769, 8.5417] },
  SE: { label: '瑞典', coords: [59.3293, 18.0686] },
  FI: { label: '芬兰', coords: [60.1699, 24.9384] },
  NO: { label: '挪威', coords: [59.9139, 10.7522] },
  DK: { label: '丹麦', coords: [55.6761, 12.5683] },
  IE: { label: '爱尔兰', coords: [53.3498, -6.2603] },
  BE: { label: '比利时', coords: [50.8503, 4.3517] },
  AT: { label: '奥地利', coords: [48.2082, 16.3738] },
  ES: { label: '西班牙', coords: [40.4168, -3.7038] },
  IT: { label: '意大利', coords: [41.9028, 12.4964] },
  PT: { label: '葡萄牙', coords: [38.7223, -9.1393] },
  PL: { label: '波兰', coords: [52.2297, 21.0122] },
  CZ: { label: '捷克', coords: [50.0755, 14.4378] },
  RO: { label: '罗马尼亚', coords: [44.4268, 26.1025] },
  BG: { label: '保加利亚', coords: [42.6977, 23.3219] },
  HU: { label: '匈牙利', coords: [47.4979, 19.0402] },
  UA: { label: '乌克兰', coords: [50.4501, 30.5234] },
  RU: { label: '俄罗斯', coords: [55.7558, 37.6173] },
  TR: { label: '土耳其', coords: [41.0082, 28.9784] },
  AE: { label: '阿联酋', coords: [25.2048, 55.2708] },
  IL: { label: '以色列', coords: [32.0853, 34.7818] },
  IN: { label: '印度', coords: [19.076, 72.8777] },
  MY: { label: '马来西亚', coords: [3.139, 101.6869] },
  TH: { label: '泰国', coords: [13.7563, 100.5018] },
  VN: { label: '越南', coords: [10.8231, 106.6297] },
  ID: { label: '印度尼西亚', coords: [-6.2088, 106.8456] },
  PH: { label: '菲律宾', coords: [14.5995, 120.9842] },
  AU: { label: '澳大利亚', coords: [-33.8688, 151.2093] },
  NZ: { label: '新西兰', coords: [-36.8485, 174.7633] },
  BR: { label: '巴西', coords: [-23.5505, -46.6333] },
  AR: { label: '阿根廷', coords: [-34.6037, -58.3816] },
  CL: { label: '智利', coords: [-33.4489, -70.6693] },
  MX: { label: '墨西哥', coords: [19.4326, -99.1332] },
  ZA: { label: '南非', coords: [-26.2041, 28.0473] },
  CN: { label: '中国', coords: [31.2304, 121.4737] },
  LU: { label: '卢森堡', coords: [49.6116, 6.1319] },
  EE: { label: '爱沙尼亚', coords: [59.437, 24.7536] },
  LV: { label: '拉脱维亚', coords: [56.9496, 24.1052] },
  LT: { label: '立陶宛', coords: [54.6872, 25.2797] },
  IS: { label: '冰岛', coords: [64.1466, -21.9426] },
  GR: { label: '希腊', coords: [37.9838, 23.7275] },
  KZ: { label: '哈萨克斯坦', coords: [43.222, 76.8512] },
};

function getCountryEntry(countryCode: string | null | undefined) {
  if (!countryCode) return null;
  const code = countryCode.toUpperCase();
  const entry = COUNTRY_COORDS[code];
  return entry ? { code, ...entry } : null;
}

/** 将经纬度投影至 precompiled dotted-map SVG 坐标系 */
function projectToDotSvg(lat: number, lng: number): [number, number] {
  const clampedLat = Math.max(-72, Math.min(78, lat));
  const x = 33.5 + lng * 0.1994;
  const mercY = Math.log(Math.tan(Math.PI / 4 + (clampedLat * Math.PI) / 360));
  const y = 20.4 - mercY * 11.4;
  return [
    Math.max(1, Math.min(WORLD_DOT_VIEWBOX.width - 1, x)),
    Math.max(1, Math.min(WORLD_DOT_VIEWBOX.height - 1, y)),
  ];
}

function detectWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

interface CountryGroup {
  code: string;
  label: string;
  coords: [number, number];
  servers: Server[];
  onlineCount: number;
  offlineCount: number;
}

/**
 * 服务器全球分布视图：
 * - 优先使用 cobe v2 WebGL 球面/平面双态（支持链路弧线与拖拽）
 * - WebGL 不可用时无缝降级为预编译 dotted-map 静态 2D SVG 点阵（零运行时库体积）
 * - 遵循 prefers-reduced-motion（暂停旋转并默认展开为平面）
 * - 未定位服务器在底部药丸汇总展示，绝不静默丢弃
 */
export default function ServerGeoMap({
  servers,
  arcs = [],
  onSelectServer,
  height = 380,
  className,
}: ServerGeoMapProps) {
  const { resolvedMode } = useThemeMode();
  const isDark = resolvedMode === 'dark';

  const [webglAvailable, setWebglAvailable] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [mode, setMode] = useState<'globe' | 'flat'>('globe');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [showUnlocated, setShowUnlocated] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const globeRef = useRef<Globe | null>(null);
  const phiRef = useRef(4.35);
  const targetFlattenRef = useRef(0);
  const currentFlattenRef = useRef(0);
  const dragStartRef = useRef<{ x: number; phi: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const rm = mq.matches;
    setReducedMotion(rm);
    const hasGl = detectWebGL();
    setWebglAvailable(hasGl);
    if (rm) {
      setMode('flat');
      targetFlattenRef.current = 1;
      currentFlattenRef.current = 1;
    }
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    targetFlattenRef.current = mode === 'flat' ? 1 : 0;
  }, [mode]);

  const { groups, unlocated, serverCoords } = useMemo(() => {
    const grouped = new Map<string, CountryGroup>();
    const missing: Server[] = [];
    const coordMap = new Map<string, [number, number]>();

    for (const s of servers) {
      const entry = getCountryEntry(s.countryCode);
      if (!entry) {
        missing.push(s);
        continue;
      }
      coordMap.set(s.id, entry.coords);
      const existing = grouped.get(entry.code);
      if (existing) {
        existing.servers.push(s);
        if (s.status === 'ONLINE') existing.onlineCount += 1;
        else if (s.status === 'OFFLINE' || s.status === 'ERROR') existing.offlineCount += 1;
      } else {
        grouped.set(entry.code, {
          code: entry.code,
          label: entry.label,
          coords: entry.coords,
          servers: [s],
          onlineCount: s.status === 'ONLINE' ? 1 : 0,
          offlineCount: s.status === 'OFFLINE' || s.status === 'ERROR' ? 1 : 0,
        });
      }
    }

    return {
      groups: [...grouped.values()].sort((a, b) => b.servers.length - a.servers.length),
      unlocated: missing,
      serverCoords: coordMap,
    };
  }, [servers]);

  const { cobeMarkers, cobeArcs, svgArcs } = useMemo(() => {
    const markers: Marker[] = groups.map((g) => ({
      id: g.code,
      location: g.coords,
      size: Math.min(0.11, 0.05 + g.servers.length * 0.012),
      color:
        g.offlineCount > 0
          ? [0.96, 0.38, 0.36]
          : isDark
            ? [0.3, 0.57, 0.96]
            : [0.01, 0.38, 0.83],
    }));

    const seenArc = new Set<string>();
    const builtArcs: Arc[] = [];
    const builtSvgArcs: { key: string; from: [number, number]; to: [number, number]; healthy: boolean }[] = [];

    for (const a of arcs) {
      const from = serverCoords.get(a.fromServerId);
      const to = serverCoords.get(a.toServerId);
      if (!from || !to) continue;
      if (from[0] === to[0] && from[1] === to[1]) continue;
      const key = `${from[0]},${from[1]}->${to[0]},${to[1]}`;
      if (seenArc.has(key)) continue;
      seenArc.add(key);
      builtArcs.push({
        id: key,
        from,
        to,
        color: a.healthy === false ? [0.96, 0.38, 0.36] : isDark ? [0.3, 0.57, 0.96] : [0.01, 0.38, 0.83],
      });
      builtSvgArcs.push({ key, from, to, healthy: a.healthy !== false });
    }

    return { cobeMarkers: markers, cobeArcs: builtArcs, svgArcs: builtSvgArcs };
  }, [groups, arcs, serverCoords, isDark]);

  useEffect(() => {
    if (!webglAvailable || !canvasRef.current || !containerRef.current) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    let rafId = 0;
    let destroyed = false;

    const getSize = () => ({
      width: Math.max(280, container.clientWidth),
      height,
    });

    const { width } = getSize();
    let globe: Globe | null = null;
    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        width: width * 2,
        height: height * 2,
        phi: phiRef.current,
        theta: 0.28,
        dark: isDark ? 1 : 0,
        diffuse: 1.1,
        mapSamples: 14000,
        mapBrightness: isDark ? 4.2 : 5.5,
        baseColor: isDark ? [0.13, 0.14, 0.16] : [0.92, 0.93, 0.95],
        markerColor: isDark ? [0.3, 0.57, 0.96] : [0.01, 0.38, 0.83],
        glowColor: isDark ? [0.09, 0.1, 0.13] : [0.95, 0.96, 0.98],
        arcColor: isDark ? [0.3, 0.57, 0.96] : [0.01, 0.38, 0.83],
        arcWidth: 0.65,
        arcHeight: 0.25,
        markerElevation: 0.02,
        flatten: currentFlattenRef.current,
        markers: cobeMarkers,
        arcs: cobeArcs,
      });
      globeRef.current = globe;
    } catch {
      setWebglAvailable(false);
      return;
    }

    const ro = new ResizeObserver(() => {
      if (!globeRef.current || destroyed) return;
      const nextW = Math.max(280, container.clientWidth);
      globeRef.current.update({ width: nextW * 2, height: height * 2 });
    });
    ro.observe(container);

    const tick = () => {
      if (destroyed || !globeRef.current) return;
      if (!reducedMotion && mode === 'globe' && !dragStartRef.current) {
        phiRef.current += 0.0022;
      }
      const diff = targetFlattenRef.current - currentFlattenRef.current;
      if (Math.abs(diff) > 0.005) {
        currentFlattenRef.current += reducedMotion ? diff : diff * 0.14;
      } else {
        currentFlattenRef.current = targetFlattenRef.current;
      }
      globeRef.current.update({
        phi: phiRef.current,
        flatten: currentFlattenRef.current,
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      globe?.destroy();
      globeRef.current = null;
    };
  }, [webglAvailable, isDark, height, cobeMarkers, cobeArcs, reducedMotion, mode]);

  const activeGroup = groups.find((g) => g.code === activeCode) ?? null;

  return (
    <div
      className={cn(
        'relative flex w-full flex-col overflow-hidden rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]',
        className,
      )}
    >
      {/* 顶部模式切换 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2">
        <div className="flex items-center gap-2 text-[12px] text-[var(--np-text-secondary)]">
          <span className="font-medium text-[var(--np-text-primary)]">全球节点分布</span>
          <span className="tabular-nums text-[var(--np-text-muted)]">
            {groups.length} 个地区 · {servers.length - unlocated.length} 台已定位
          </span>
        </div>
        {webglAvailable ? (
          <div className="inline-flex rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-0.5 text-[12px]">
            <button
              type="button"
              onClick={() => setMode('globe')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 transition-colors',
                mode === 'globe'
                  ? 'bg-[var(--np-accent-subtle)] font-medium text-[var(--np-accent)]'
                  : 'text-[var(--np-text-secondary)] hover:text-[var(--np-text-primary)]',
              )}
            >
              <GlobeIcon size={12} aria-hidden="true" />
              球面
            </button>
            <button
              type="button"
              onClick={() => setMode('flat')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 transition-colors',
                mode === 'flat'
                  ? 'bg-[var(--np-accent-subtle)] font-medium text-[var(--np-accent)]'
                  : 'text-[var(--np-text-secondary)] hover:text-[var(--np-text-primary)]',
              )}
            >
              <MapIcon size={12} aria-hidden="true" />
              平面
            </button>
          </div>
        ) : (
          <span className="text-[11.5px] text-[var(--np-text-muted)]">2D 点阵静态视图</span>
        )}
      </div>

      {/* 画布区域 */}
      <div
        ref={containerRef}
        className="relative w-full bg-[var(--np-bg-canvas)]"
        style={{ height }}
      >
        {webglAvailable ? (
          <canvas
            ref={canvasRef}
            className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
            aria-label="服务器全球分布 WebGL 地图"
            onPointerDown={(e) => {
              if (mode !== 'globe') return;
              dragStartRef.current = { x: e.clientX, phi: phiRef.current };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!dragStartRef.current) return;
              const dx = e.clientX - dragStartRef.current.x;
              phiRef.current = dragStartRef.current.phi + dx * 0.008;
            }}
            onPointerUp={() => {
              dragStartRef.current = null;
            }}
            onPointerCancel={() => {
              dragStartRef.current = null;
            }}
          />
        ) : (
          <svg
            viewBox={`0 0 ${WORLD_DOT_VIEWBOX.width} ${WORLD_DOT_VIEWBOX.height}`}
            className="h-full w-full p-3"
            role="img"
            aria-label="服务器全球分布 2D 点阵地图"
          >
            <g fill="var(--np-border-strong)" opacity={isDark ? 0.9 : 0.7}>
              {WORLD_DOT_POINTS.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r={0.28} />
              ))}
            </g>
            {svgArcs.map((arc) => {
              const [x1, y1] = projectToDotSvg(arc.from[0], arc.from[1]);
              const [x2, y2] = projectToDotSvg(arc.to[0], arc.to[1]);
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2 - Math.min(8, Math.hypot(x2 - x1, y2 - y1) * 0.2);
              return (
                <path
                  key={arc.key}
                  d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                  fill="none"
                  stroke={arc.healthy ? 'var(--np-accent)' : 'var(--np-status-error)'}
                  strokeWidth={0.32}
                  strokeOpacity={0.75}
                />
              );
            })}
            {groups.map((g) => {
              const [cx, cy] = projectToDotSvg(g.coords[0], g.coords[1]);
              const fill = g.offlineCount > 0 ? 'var(--np-status-error)' : 'var(--np-accent)';
              return (
                <g
                  key={g.code}
                  className="cursor-pointer"
                  onClick={() => setActiveCode(activeCode === g.code ? null : g.code)}
                >
                  <circle cx={cx} cy={cy} r={1.35} fill={fill} opacity={0.22} />
                  <circle cx={cx} cy={cy} r={0.7} fill={fill} />
                </g>
              );
            })}
          </svg>
        )}

        {/* 选中地区明细浮卡 */}
        {activeGroup && (
          <div
            className="absolute right-3 top-3 z-10 max-h-[260px] w-60 overflow-y-auto rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] p-2.5 text-[12px]"
            style={{ boxShadow: 'var(--np-shadow-overlay)' }}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[var(--np-border-subtle)] pb-1.5">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--np-text-primary)]">
                <span className={`fi fi-${activeGroup.code.toLowerCase()} fis h-3.5 w-3.5 rounded-full`} />
                {activeGroup.label}（{activeGroup.servers.length}）
              </span>
              <button
                type="button"
                onClick={() => setActiveCode(null)}
                className="cursor-pointer text-[11.5px] text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]"
              >
                关闭
              </button>
            </div>
            <div className="flex flex-col gap-1">
              {activeGroup.servers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectServer?.(s)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-1 text-left transition-colors hover:bg-[var(--np-bg-surface-2)]"
                >
                  <span className="truncate font-medium text-[var(--np-text-primary)]">{s.name}</span>
                  <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[var(--np-text-muted)]">
                    {s.pingMs != null ? `${s.pingMs} ms` : '—'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 未定位服务器明细浮卡 */}
        {showUnlocated && unlocated.length > 0 && (
          <div
            className="absolute bottom-3 right-3 z-10 max-h-[220px] w-60 overflow-y-auto rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] p-2.5 text-[12px]"
            style={{ boxShadow: 'var(--np-shadow-overlay)' }}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[var(--np-border-subtle)] pb-1.5">
              <span className="font-medium text-[var(--np-text-primary)]">
                未定位服务器（{unlocated.length}）
              </span>
              <button
                type="button"
                onClick={() => setShowUnlocated(false)}
                className="cursor-pointer text-[11.5px] text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]"
              >
                关闭
              </button>
            </div>
            <div className="flex flex-col gap-1">
              {unlocated.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectServer?.(s)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-1 text-left transition-colors hover:bg-[var(--np-bg-surface-2)]"
                >
                  <span className="truncate text-[var(--np-text-primary)]">{s.name}</span>
                  <span className="shrink-0 font-mono text-[11.5px] text-[var(--np-text-muted)]">
                    {s.ip}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 底部地区索引 & 未定位药丸 */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] px-3 py-2">
        {groups.map((g) => (
          <button
            key={g.code}
            type="button"
            onClick={() => {
              setShowUnlocated(false);
              setActiveCode(activeCode === g.code ? null : g.code);
            }}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] transition-colors',
              activeCode === g.code
                ? 'border-[var(--np-accent)] bg-[var(--np-accent-subtle)] text-[var(--np-accent)]'
                : 'border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] text-[var(--np-text-secondary)] hover:border-[var(--np-border-strong)]',
            )}
          >
            <span className={`fi fi-${g.code.toLowerCase()} fis h-3 w-3 rounded-full`} aria-hidden="true" />
            <span>{g.code}</span>
            <span className="font-mono tabular-nums text-[var(--np-text-muted)]">×{g.servers.length}</span>
          </button>
        ))}

        {unlocated.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setActiveCode(null);
              setShowUnlocated((v) => !v);
            }}
            className={cn(
              'ml-auto inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] transition-colors',
              showUnlocated
                ? 'border-[var(--np-status-warn)] bg-[var(--np-heat-warn)] text-[var(--np-text-primary)]'
                : 'border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] text-[var(--np-text-secondary)] hover:border-[var(--np-border-strong)]',
            )}
          >
            <MapPinOff size={12} aria-hidden="true" />
            <span className="tabular-nums">未定位 {unlocated.length} 台</span>
          </button>
        )}
      </div>
    </div>
  );
}
