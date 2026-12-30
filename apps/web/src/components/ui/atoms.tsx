'use client';

import NumberFlow, { usePrefersReducedMotion, type Format } from '@number-flow/react';
import { cn } from '@/lib/utils';

export type StatusTone = 'online' | 'warn' | 'error' | 'info' | 'idle' | 'accent';

const TONE_COLOR: Record<StatusTone, string> = {
  online: 'var(--np-status-online)',
  warn: 'var(--np-status-warn)',
  error: 'var(--np-status-error)',
  info: 'var(--np-status-info)',
  idle: 'var(--np-status-idle)',
  accent: 'var(--np-accent)',
};

export interface StatusDotLabelProps {
  tone: StatusTone;
  label: string;
  /** 仅限进行中瞬态（部署中/删除中/检测中），常驻在线严禁启用 */
  pulse?: boolean;
  /** 渲染为中性发丝边框药丸 */
  pill?: boolean;
  className?: string;
}

/** 统一状态语法：6px 语义圆点 + 简洁中文标签 */
export function StatusDotLabel({
  tone,
  label,
  pulse = false,
  pill = false,
  className,
}: StatusDotLabelProps) {
  return (
    <span className={cn('np-status', pill && 'np-status--pill', className)}>
      <span
        aria-hidden="true"
        className={cn('np-status-dot', pulse && 'np-status-dot--pulse')}
        style={{ background: TONE_COLOR[tone] }}
      />
      <span>{label}</span>
    </span>
  );
}

export interface ProgressRingProps {
  value: number | null | undefined;
  size?: number;
  strokeWidth?: number;
  tone?: 'auto' | StatusTone;
  label?: string;
  className?: string;
}

function autoUsageTone(pct: number | null | undefined): StatusTone {
  if (pct == null) return 'idle';
  if (pct < 70) return 'online';
  if (pct < 90) return 'warn';
  return 'error';
}

/** 轻量内联 SVG 进度环（<1 KB，零 Recharts 依赖） */
export function ProgressRing({
  value,
  size = 24,
  strokeWidth = 2.5,
  tone = 'auto',
  label,
  className,
}: ProgressRingProps) {
  const clamped = value == null ? 0 : Math.max(0, Math.min(100, value));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - clamped / 100);
  const stroke = TONE_COLOR[tone === 'auto' ? autoUsageTone(value) : tone];

  return (
    <span
      className={cn('np-ring', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? (value == null ? '暂无数据' : `${Math.round(clamped)}%`)}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          className="np-ring-track"
        />
        {value != null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            stroke={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className="np-ring-fill"
          />
        )}
      </svg>
    </span>
  );
}

export interface SplitBarSegment {
  key: string;
  value: number;
  color: string;
  label?: string;
}

export interface SplitBarProps {
  segments: SplitBarSegment[];
  total?: number;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

/** 分段比例条（2px 间隔，适用于配额/协议占比） */
export function SplitBar({
  segments,
  total,
  height = 6,
  ariaLabel,
  className,
}: SplitBarProps) {
  const sum = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const denom = total != null && total > 0 ? total : sum;

  return (
    <div
      className={cn('np-split-bar', className)}
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
    >
      {denom > 0 &&
        segments
          .filter((s) => s.value > 0)
          .map((seg) => (
            <div
              key={seg.key}
              className="np-split-seg"
              title={seg.label ? `${seg.label}: ${seg.value}` : String(seg.value)}
              style={{
                width: `${(seg.value / denom) * 100}%`,
                background: seg.color,
              }}
            />
          ))}
    </div>
  );
}

export interface LatencyBarProps {
  ms: number | null | undefined;
  maxMs?: number;
  showValue?: boolean;
  className?: string;
}

/** 延迟阈值条 + 等宽读数（<=50ms 健康 / <=150ms 警告 / >150ms 异常） */
export function LatencyBar({
  ms,
  maxMs = 300,
  showValue = true,
  className,
}: LatencyBarProps) {
  const tone: StatusTone =
    ms == null ? 'idle' : ms <= 50 ? 'online' : ms <= 150 ? 'warn' : 'error';
  const pct = ms == null ? 0 : Math.max(6, Math.min(100, (ms / maxMs) * 100));

  return (
    <span className={cn('np-latency-bar', className)}>
      <span className="np-latency-track" aria-hidden="true">
        {ms != null && (
          <span
            className="np-latency-fill"
            style={{ width: `${pct}%`, background: TONE_COLOR[tone], display: 'block' }}
          />
        )}
      </span>
      {showValue && (
        <span style={{ color: ms == null ? 'var(--np-text-muted)' : 'var(--np-text-primary)' }}>
          {ms == null ? '—' : `${Math.round(ms)} ms`}
        </span>
      )}
    </span>
  );
}

export interface TrackerItem {
  key: string;
  tone: StatusTone;
  label?: string;
}

export interface TrackerProps {
  items: TrackerItem[];
  height?: number;
  ariaLabel?: string;
  className?: string;
}

/** 自研极简状态条（纯 CSS flexbox，用于节点健康快照/探针序列） */
export function Tracker({ items, height = 16, ariaLabel, className }: TrackerProps) {
  return (
    <div
      className={cn('np-tracker', className)}
      role="img"
      aria-label={ariaLabel}
    >
      {items.map((item) => (
        <span
          key={item.key}
          className="np-tracker-cell"
          title={item.label}
          style={{ height, background: TONE_COLOR[item.tone] }}
        />
      ))}
    </div>
  );
}

export interface KpiNumberProps {
  value: number;
  format?: Format;
  prefix?: string;
  suffix?: string;
  className?: string;
}

/** KPI 数字封装：基于 @number-flow/react，遵循 prefers-reduced-motion */
export function KpiNumber({ value, format, prefix, suffix, className }: KpiNumberProps) {
  const prefersReduced = usePrefersReducedMotion();
  return (
    <NumberFlow
      value={value}
      locales="zh-CN"
      format={format}
      prefix={prefix}
      suffix={suffix}
      animated={!prefersReduced}
      className={cn('tabular-nums', className)}
    />
  );
}
