'use client';

import { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { cn } from '@/lib/utils';

export interface MetricsChartPoint {
  time: string;
  CPU: number;
  内存: number;
  磁盘: number;
  上传: number;
  下载: number;
}

function formatRate(bytes: number): string {
  if (bytes < 1024) return `${bytes.toFixed(0)} B/s`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB/s`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB/s`;
}

interface SeriesDef {
  key: 'CPU' | '内存' | '磁盘' | '上传' | '下载';
  label: string;
  color: string;
  gradientId: string;
}

const RESOURCE_SERIES: SeriesDef[] = [
  { key: 'CPU', label: 'CPU', color: 'var(--chart-1)', gradientId: 'npGradCpu' },
  { key: '内存', label: '内存', color: 'var(--chart-2)', gradientId: 'npGradMem' },
  { key: '磁盘', label: '根分区', color: 'var(--chart-3)', gradientId: 'npGradDisk' },
];

const NETWORK_SERIES: SeriesDef[] = [
  { key: '上传', label: '上传', color: 'var(--chart-2)', gradientId: 'npGradUp' },
  { key: '下载', label: '下载', color: 'var(--chart-1)', gradientId: 'npGradDown' },
];

interface TooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number | string;
  color?: string;
}

function ChartTooltip({
  active,
  label,
  payload,
  valueFormatter,
}: {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
  valueFormatter: (val: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      className="min-w-[140px] rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] px-3 py-2 text-[12px] text-[var(--np-text-primary)]"
      style={{ boxShadow: 'var(--np-shadow-overlay)' }}
    >
      <div className="mb-1.5 font-mono text-[11.5px] tabular-nums text-[var(--np-text-muted)]">
        {label}
      </div>
      <div className="flex flex-col gap-1">
        {payload.map((entry) => (
          <div key={String(entry.dataKey ?? entry.name)} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--np-text-secondary)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ background: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-medium tabular-nums">
              {entry.value != null ? valueFormatter(Number(entry.value)) : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SeriesLegend({
  items,
  hidden,
  onToggle,
}: {
  items: SeriesDef[];
  hidden: Set<string>;
  onToggle: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {items.map((s) => {
        const isHidden = hidden.has(s.key);
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => onToggle(s.key)}
            aria-pressed={!isHidden}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11.5px] transition-colors',
              isHidden
                ? 'border-[var(--np-border-subtle)] bg-transparent text-[var(--np-text-muted)] line-through opacity-60'
                : 'border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] text-[var(--np-text-secondary)] hover:border-[var(--np-border-strong)]',
            )}
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: isHidden ? 'var(--np-status-idle)' : s.color }}
            />
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

interface MetricsChartProps {
  data: MetricsChartPoint[];
  timeRange: string | null;
}

/**
 * 服务器资源趋势图（Recharts 3.7）。
 * 经 next/dynamic 按需加载，避免进入其他页面首屏包。
 */
export default function MetricsChart({ data, timeRange }: MetricsChartProps) {
  const [hiddenResource, setHiddenResource] = useState<Set<string>>(() => new Set());
  const [hiddenNetwork, setHiddenNetwork] = useState<Set<string>>(() => new Set());

  const toggle = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const maxNetKb = useMemo(
    () =>
      data.reduce((acc, d) => Math.max(acc, d.上传 || 0, d.下载 || 0), 0),
    [data],
  );
  const useMb = maxNetKb >= 1024;
  const networkUnit = useMb ? 'MB/s' : 'KB/s';

  const formatNetTick = (val: number) => {
    if (useMb) {
      const mb = val / 1024;
      return mb >= 10 ? mb.toFixed(0) : mb.toFixed(1);
    }
    return val >= 100 ? Math.round(val).toString() : val.toFixed(val === 0 ? 0 : 1);
  };

  const axisTick = { fontSize: 11, fill: 'var(--np-text-muted)' };
  const cursorStyle = { stroke: 'var(--np-border-strong)', strokeWidth: 1 };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* 资源使用率 */}
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[var(--np-text-secondary)]">
            CPU / 内存 / 根分区（%）
          </span>
          <SeriesLegend
            items={RESOURCE_SERIES}
            hidden={hiddenResource}
            onToggle={(k) => toggle(setHiddenResource, k)}
          />
        </div>
        <ResponsiveContainer width="100%" height={232}>
          <AreaChart
            data={data}
            syncId="server-metrics"
            margin={{ top: 8, right: 12, bottom: 0, left: 4 }}
          >
            <defs>
              {RESOURCE_SERIES.map((s) => (
                <linearGradient key={s.gradientId} id={s.gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.14} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--np-border-default)" />
            <XAxis
              dataKey="time"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              minTickGap={32}
            />
            <YAxis
              width={56}
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `${v}%`}
            />
            <ReferenceLine
              y={80}
              stroke="var(--np-status-warn)"
              strokeDasharray="4 4"
              strokeOpacity={0.55}
              label={{ value: '80%', position: 'insideTopRight', fill: 'var(--np-text-muted)', fontSize: 10 }}
            />
            <ReferenceLine
              y={95}
              stroke="var(--np-status-error)"
              strokeDasharray="4 4"
              strokeOpacity={0.6}
              label={{ value: '95%', position: 'insideTopRight', fill: 'var(--np-text-muted)', fontSize: 10 }}
            />
            <Tooltip
              cursor={cursorStyle}
              content={
                <ChartTooltip valueFormatter={(val) => `${val.toFixed(1)}%`} />
              }
            />
            {RESOURCE_SERIES.map((s) =>
              hiddenResource.has(s.key) ? null : (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  fill={`url(#${s.gradientId})`}
                  dot={false}
                  activeDot={{ r: 3.5, strokeWidth: 0, fill: s.color }}
                  strokeWidth={1.75}
                  isAnimationActive={false}
                />
              ),
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* 网络吞吐 */}
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-[12px] font-medium text-[var(--np-text-secondary)]">
              网络流量（{networkUnit}）
            </span>
            {timeRange && (
              <span className="font-mono text-[11.5px] tabular-nums text-[var(--np-text-muted)]">
                {timeRange}
              </span>
            )}
          </div>
          <SeriesLegend
            items={NETWORK_SERIES}
            hidden={hiddenNetwork}
            onToggle={(k) => toggle(setHiddenNetwork, k)}
          />
        </div>
        <ResponsiveContainer width="100%" height={232}>
          <AreaChart
            data={data}
            syncId="server-metrics"
            margin={{ top: 8, right: 12, bottom: 0, left: 4 }}
          >
            <defs>
              {NETWORK_SERIES.map((s) => (
                <linearGradient key={s.gradientId} id={s.gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.14} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--np-border-default)" />
            <XAxis
              dataKey="time"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              minTickGap={32}
            />
            <YAxis
              width={56}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatNetTick}
            />
            <Tooltip
              cursor={cursorStyle}
              content={
                <ChartTooltip valueFormatter={(val) => formatRate(val * 1024)} />
              }
            />
            {NETWORK_SERIES.map((s) =>
              hiddenNetwork.has(s.key) ? null : (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  fill={`url(#${s.gradientId})`}
                  dot={false}
                  activeDot={{ r: 3.5, strokeWidth: 0, fill: s.color }}
                  strokeWidth={1.75}
                  isAnimationActive={false}
                />
              ),
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
