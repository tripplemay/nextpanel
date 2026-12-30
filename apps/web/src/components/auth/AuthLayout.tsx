'use client';

import { Monitor, Moon, Network, Server, Link2, Share2, Sun } from 'lucide-react';
import { useThemeMode } from '@/theme/ThemeContext';
import type { ThemeMode } from '@/theme/ThemeContext';
import { cn } from '@/lib/utils';

const CAPABILITIES = [
  { icon: Server, label: '服务器管理', desc: 'SSH 接入与实时指标' },
  { icon: Network, label: '节点部署', desc: '一键部署 Xray / Sing-Box' },
  { icon: Link2, label: '多端订阅', desc: 'Clash / Sing-Box / Hiddify' },
  { icon: Share2, label: '链式拓扑', desc: '多跳路由可视化编排' },
];

const THEME_MODES: { key: ThemeMode; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { key: 'light', label: '亮色模式', icon: Sun },
  { key: 'dark', label: '暗色模式', icon: Moon },
  { key: 'system', label: '跟随系统', icon: Monitor },
];

function BrandMark() {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--np-accent-solid-bg)] text-white">
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" aria-hidden="true">
        <path d="M5 17L10 7L15 14L19 6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="5" cy="17" r="2" fill="currentColor" />
        <circle cx="19" cy="6" r="2" fill="currentColor" />
      </svg>
    </span>
  );
}

/** 极简多跳链式拓扑插画（双主题语义色，零炫光） */
function ChainTopologyArtwork() {
  return (
    <svg
      viewBox="0 0 400 216"
      className="h-auto w-full select-none"
      fill="none"
      aria-hidden="true"
    >
      {/* Subtle hairline coordinate guides */}
      <line x1="16" y1="108" x2="384" y2="108" stroke="var(--np-border-subtle)" strokeDasharray="3 4" />
      <line x1="124" y1="20" x2="124" y2="196" stroke="var(--np-border-subtle)" strokeDasharray="3 4" />
      <line x1="276" y1="20" x2="276" y2="196" stroke="var(--np-border-subtle)" strokeDasharray="3 4" />

      {/* Primary relay path (Entry -> JP -> Exit) */}
      <path
        d="M 108 100 C 132 100, 134 52, 156 52"
        stroke="var(--np-accent)"
        strokeWidth="1.75"
      />
      <path
        d="M 244 52 C 266 52, 268 100, 292 100"
        stroke="var(--np-accent)"
        strokeWidth="1.75"
      />

      {/* Secondary relay path (Entry -> SG -> Exit) */}
      <path
        d="M 108 116 C 132 116, 134 164, 156 164"
        stroke="var(--np-border-strong)"
        strokeWidth="1.5"
      />
      <path
        d="M 244 164 C 266 164, 268 116, 292 116"
        stroke="var(--np-border-strong)"
        strokeWidth="1.5"
      />

      {/* Inline latency pills */}
      <g>
        <rect x="115" y="61" width="38" height="17" rx="4" fill="var(--np-bg-surface-2)" stroke="var(--np-border-default)" />
        <text x="134" y="72.5" textAnchor="middle" fill="var(--np-text-secondary)" fontSize="9.5" fontFamily="var(--font-mono)">24ms</text>
      </g>
      <g>
        <rect x="247" y="61" width="38" height="17" rx="4" fill="var(--np-bg-surface-2)" stroke="var(--np-border-default)" />
        <text x="266" y="72.5" textAnchor="middle" fill="var(--np-text-secondary)" fontSize="9.5" fontFamily="var(--font-mono)">68ms</text>
      </g>
      <g>
        <rect x="115" y="138" width="38" height="17" rx="4" fill="var(--np-bg-surface-2)" stroke="var(--np-border-default)" />
        <text x="134" y="149.5" textAnchor="middle" fill="var(--np-text-muted)" fontSize="9.5" fontFamily="var(--font-mono)">41ms</text>
      </g>

      {/* Node: Entry */}
      <g>
        <rect x="12" y="82" width="96" height="52" rx="8" fill="var(--np-bg-surface-1)" stroke="var(--np-border-default)" />
        <circle cx="26" cy="99" r="3" fill="var(--np-status-online)" />
        <text x="35" y="102.5" fill="var(--np-text-muted)" fontSize="9.5" fontFamily="var(--font-sans)">入口节点</text>
        <text x="23" y="121" fill="var(--np-text-primary)" fontSize="11" fontWeight="600" fontFamily="var(--font-mono)">HK-Edge-01</text>
      </g>

      {/* Node: Relay A (Primary) */}
      <g>
        <rect x="156" y="26" width="88" height="52" rx="8" fill="var(--np-bg-surface-1)" stroke="var(--np-accent)" strokeOpacity="0.55" />
        <circle cx="170" cy="43" r="3" fill="var(--np-status-online)" />
        <text x="179" y="46.5" fill="var(--np-text-muted)" fontSize="9.5" fontFamily="var(--font-sans)">中转节点</text>
        <text x="167" y="65" fill="var(--np-text-primary)" fontSize="11" fontWeight="600" fontFamily="var(--font-mono)">JP-Relay</text>
      </g>

      {/* Node: Relay B */}
      <g>
        <rect x="156" y="138" width="88" height="52" rx="8" fill="var(--np-bg-surface-1)" stroke="var(--np-border-default)" />
        <circle cx="170" cy="155" r="3" fill="var(--np-status-online)" />
        <text x="179" y="158.5" fill="var(--np-text-muted)" fontSize="9.5" fontFamily="var(--font-sans)">备用中转</text>
        <text x="167" y="177" fill="var(--np-text-primary)" fontSize="11" fontWeight="600" fontFamily="var(--font-mono)">SG-Relay</text>
      </g>

      {/* Node: Exit */}
      <g>
        <rect x="292" y="82" width="96" height="52" rx="8" fill="var(--np-bg-surface-1)" stroke="var(--np-border-default)" />
        <circle cx="306" cy="99" r="3" fill="var(--np-status-online)" />
        <text x="315" y="102.5" fill="var(--np-text-muted)" fontSize="9.5" fontFamily="var(--font-sans)">出口落地</text>
        <text x="303" y="121" fill="var(--np-text-primary)" fontSize="11" fontWeight="600" fontFamily="var(--font-mono)">US-Exit-02</text>
      </g>

      {/* Connector anchors */}
      <circle cx="108" cy="100" r="2.5" fill="var(--np-accent)" />
      <circle cx="156" cy="52" r="2.5" fill="var(--np-accent)" />
      <circle cx="244" cy="52" r="2.5" fill="var(--np-accent)" />
      <circle cx="292" cy="100" r="2.5" fill="var(--np-accent)" />
      <circle cx="108" cy="116" r="2" fill="var(--np-border-strong)" />
      <circle cx="156" cy="164" r="2" fill="var(--np-border-strong)" />
      <circle cx="244" cy="164" r="2" fill="var(--np-border-strong)" />
      <circle cx="292" cy="116" r="2" fill="var(--np-border-strong)" />
    </svg>
  );
}

interface Props {
  children: React.ReactNode;
}

export default function AuthLayout({ children }: Props) {
  const { mode, setMode } = useThemeMode();
  const year = new Date().getFullYear();

  return (
    <div className="flex min-h-screen bg-[var(--np-bg-canvas)] text-[var(--np-text-primary)]">
      {/* Left Calm Zinc Showcase Panel (hidden on mobile via CSS — zero SSR flash) */}
      <aside className="relative hidden w-[460px] shrink-0 flex-col justify-between overflow-hidden border-r border-[var(--np-border-default)] bg-[var(--np-bg-shell)] p-10 md:flex lg:w-[500px] lg:p-12">
        {/* Subtle dot-matrix background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(var(--np-border-strong) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            maskImage: 'radial-gradient(ellipse 85% 75% at 50% 45%, black 25%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 85% 75% at 50% 45%, black 25%, transparent 100%)',
            opacity: 0.55,
          }}
        />

        {/* Brand */}
        <div className="relative">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--np-text-primary)]">
              NextPanel
            </span>
          </div>
          <p className="mt-2.5 text-[14px] text-[var(--np-text-secondary)]">
            多协议代理与服务器基础设施控制面
          </p>
        </div>

        {/* Chain Topology Artwork */}
        <div className="relative my-8 rounded-[10px] border border-[var(--np-border-default)] bg-[var(--np-bg-canvas)] p-4">
          <div className="mb-3 flex items-center justify-between text-[11.5px] text-[var(--np-text-muted)]">
            <span className="font-medium">链式路由拓扑</span>
            <span className="flex items-center gap-1.5 font-mono tabular-nums">
              <span className="inline-block size-1.5 rounded-full bg-[var(--np-status-online)]" />
              4 nodes · active
            </span>
          </div>
          <ChainTopologyArtwork />
        </div>

        {/* Capabilities + Copyright */}
        <div className="relative">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[var(--np-border-subtle)] pt-6">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.label} className="flex items-start gap-2.5">
                  <Icon className="mt-0.5 size-4 shrink-0 text-[var(--np-text-muted)]" strokeWidth={1.75} />
                  <div>
                    <div className="text-[13px] font-medium text-[var(--np-text-primary)]">{cap.label}</div>
                    <div className="mt-0.5 text-[12px] text-[var(--np-text-muted)]">{cap.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-8 text-[12px] text-[var(--np-text-muted)]">© {year} NextPanel</p>
        </div>
      </aside>

      {/* Right Form Canvas */}
      <main className="relative flex flex-1 flex-col items-center justify-center bg-[var(--np-bg-canvas)] px-6 py-16">
        {/* Top-right Pre-login Theme Toggle */}
        <div
          role="group"
          aria-label="切换主题"
          className="absolute top-4 right-4 z-10 inline-flex items-center rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] p-0.5"
        >
          {THEME_MODES.map((opt) => {
            const Icon = opt.icon;
            const active = mode === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-label={opt.label}
                aria-pressed={active}
                title={opt.label}
                onClick={() => setMode(opt.key)}
                className={cn(
                  'flex size-7 cursor-pointer items-center justify-center rounded-[4px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
                  active
                    ? 'bg-[var(--np-bg-surface-1)] text-[var(--np-text-primary)]'
                    : 'text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]',
                )}
                style={active ? { boxShadow: 'var(--np-shadow-card)' } : undefined}
              >
                <Icon className="size-3.5" strokeWidth={1.75} />
              </button>
            );
          })}
        </div>

        <div className="w-full max-w-[360px]">
          {/* Mobile Brand Header (CSS hidden on md+) */}
          <div className="mb-8 flex flex-col items-center text-center md:hidden">
            <BrandMark />
            <h1 className="mt-3 text-[18px] font-semibold tracking-[-0.02em] text-[var(--np-text-primary)]">
              NextPanel
            </h1>
            <p className="mt-1 text-[13px] text-[var(--np-text-muted)]">
              多协议代理与服务器基础设施控制面
            </p>
          </div>

          {children}

          <p className="mt-10 text-center text-[12px] text-[var(--np-text-muted)] md:hidden">
            © {year} NextPanel
          </p>
        </div>
      </main>
    </div>
  );
}
