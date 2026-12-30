'use client';

import { useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Grid3x3 } from 'lucide-react';
import { usageApi } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Alert, Empty, Skeleton } from '@/components/ui/display';
import { DataTable } from '@/components/ui/data-table';
import type { UsageHistoryPoint } from '@/types/usage';

function safeBytes(v: string): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function formatAxisBytes(n: number): string {
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(1)}G`;
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)}M`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)}K`;
  return `${Math.round(n)}B`;
}

function hourKey(ts: number): number {
  return Math.floor(ts / 3600_000) * 3600_000;
}

interface ChartPoint {
  ts: number;
  tsKey: string;
  label: string;
  fullTime: string;
  hasRecord: boolean;
  upBytes: number | null;
  downBytes: number | null;
  totalBytes: number | null;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: { payload?: ChartPoint }[];
  slotByKey: Map<string, ChartPoint>;
}

function HistoryTooltip({ active, label, payload, slotByKey }: CustomTooltipProps) {
  const point = payload?.[0]?.payload ?? (label != null ? slotByKey.get(String(label)) : undefined);
  if (!active || !point) return null;
  return (
    <div
      className="rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] px-3 py-2 text-[12px]"
      style={{ boxShadow: 'var(--np-shadow-overlay)' }}
    >
      <div className="mb-1.5 font-mono text-[11.5px] text-[var(--np-text-muted)] tabular-nums">
        {point.fullTime}
      </div>
      {!point.hasRecord ? (
        <div className="text-[12px] text-[var(--np-text-secondary)]">
          无已观测记录（不代表零流量）
        </div>
      ) : (
        <div className="flex flex-col gap-1 tabular-nums">
          <div className="flex items-center justify-between gap-5">
            <span className="inline-flex items-center gap-1.5 text-[var(--np-text-secondary)]">
              <span className="inline-block size-2 rounded-full bg-[var(--chart-1)]" aria-hidden="true" />
              下载
            </span>
            <span className="font-mono font-medium text-[var(--np-text-primary)]">{formatBytes(point.downBytes ?? 0)}</span>
          </div>
          <div className="flex items-center justify-between gap-5">
            <span className="inline-flex items-center gap-1.5 text-[var(--np-text-secondary)]">
              <span className="inline-block size-2 rounded-full bg-[var(--chart-2)]" aria-hidden="true" />
              上传
            </span>
            <span className="font-mono font-medium text-[var(--np-text-primary)]">{formatBytes(point.upBytes ?? 0)}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-5 border-t border-[var(--np-border-subtle)] pt-1">
            <span className="text-[var(--np-text-muted)]">合计</span>
            <span className="font-mono font-medium text-[var(--np-text-primary)]">{formatBytes(point.totalBytes ?? 0)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UsageHistory({ id }: { id: string }) {
  const [view, setView] = useState<'bar' | 'heatmap'>('bar');
  const query = useQuery({
    queryKey: ['usage-history', id],
    queryFn: async () => (await usageApi.history(id)).data,
    staleTime: 60_000,
  });

  const columns = useMemo<ColumnDef<UsageHistoryPoint, unknown>[]>(
    () => [
      {
        id: 'timestamp',
        header: '时间',
        accessorFn: (row) => row.timestamp,
        cell: ({ row }) => (
          <span className="tabular-nums text-[var(--np-text-primary)]">
            {new Date(row.original.timestamp).toLocaleString('zh-CN', { hour12: false })}
          </span>
        ),
      },
      {
        id: 'upBytes',
        header: '上传',
        accessorFn: (row) => safeBytes(row.upBytes),
        meta: { align: 'right', width: 110 },
        cell: ({ row }) => (
          <span className="font-mono tabular-nums text-[var(--np-text-primary)]">
            {formatBytes(safeBytes(row.original.upBytes))}
          </span>
        ),
      },
      {
        id: 'downBytes',
        header: '下载',
        accessorFn: (row) => safeBytes(row.downBytes),
        meta: { align: 'right', width: 110 },
        cell: ({ row }) => (
          <span className="font-mono tabular-nums text-[var(--np-text-primary)]">
            {formatBytes(safeBytes(row.original.downBytes))}
          </span>
        ),
      },
    ],
    [],
  );

  const { hourlySeries, slotByKey, heatmap } = useMemo(() => {
    const raw = query.data ?? [];
    const bucket = new Map<number, { upBytes: number; downBytes: number; totalBytes: number }>();
    let maxTotal = 0;
    let maxPointHour = 0;

    for (const p of raw) {
      const parsed = Date.parse(p.timestamp);
      if (!Number.isFinite(parsed)) continue;
      const hk = hourKey(parsed);
      const upBytes = safeBytes(p.upBytes);
      const downBytes = safeBytes(p.downBytes);
      const prev = bucket.get(hk);
      const merged = prev
        ? {
            upBytes: prev.upBytes + upBytes,
            downBytes: prev.downBytes + downBytes,
            totalBytes: prev.totalBytes + upBytes + downBytes,
          }
        : { upBytes, downBytes, totalBytes: upBytes + downBytes };
      bucket.set(hk, merged);
      if (merged.totalBytes > maxTotal) maxTotal = merged.totalBytes;
      if (hk > maxPointHour) maxPointHour = hk;
    }

    const endHour = Math.max(hourKey(Date.now()), maxPointHour);
    const startHour = endHour - 167 * 3600_000;
    const series: ChartPoint[] = [];
    const byKey = new Map<string, ChartPoint>();

    for (let ts = startHour; ts <= endHour; ts += 3600_000) {
      const rec = bucket.get(ts);
      const tsKey = String(ts);
      const slot: ChartPoint = {
        ts,
        tsKey,
        label: new Date(ts).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }),
        fullTime: new Date(ts).toLocaleString('zh-CN', { hour12: false }),
        hasRecord: rec !== undefined,
        upBytes: rec ? rec.upBytes : null,
        downBytes: rec ? rec.downBytes : null,
        totalBytes: rec ? rec.totalBytes : null,
      };
      series.push(slot);
      byKey.set(tsKey, slot);
    }

    const nowDate = new Date();
    nowDate.setMinutes(0, 0, 0);
    const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
    const days = Array.from({ length: 7 }, (_, i) => {
      const dayStart = todayStart - (6 - i) * 86400_000;
      const dayLabel = new Date(dayStart).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
      const cells = Array.from({ length: 24 }, (_, hour) => {
        const cellTs = dayStart + hour * 3600_000;
        const point = bucket.get(hourKey(cellTs)) ?? null;
        return { cellTs, hour, point };
      });
      return { dayStart, dayLabel, cells };
    });

    return { hourlySeries: series, slotByKey: byKey, heatmap: { days, maxTotal } };
  }, [query.data]);

  if (query.isLoading) {
    return (
      <div className="flex flex-col gap-2.5 py-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-[220px] w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <Alert
        variant="error"
        title="趋势暂时不可用"
        action={
          <Button size="sm" onClick={() => query.refetch()}>
            重试
          </Button>
        }
      />
    );
  }
  const data = query.data ?? [];
  if (!data.length) return <Empty description="近 7 天暂无连续采样到的流量；这不代表节点不可用。" />;

  const intensityBg = (total: number | null): string => {
    if (total === null) return 'var(--np-bg-surface-2)';
    if (total === 0) return 'color-mix(in srgb, var(--np-bg-surface-1), var(--chart-1) 10%)';
    const ratio = heatmap.maxTotal > 0 ? total / heatmap.maxTotal : 0;
    if (ratio < 0.25) return 'color-mix(in srgb, var(--np-bg-surface-1), var(--chart-1) 24%)';
    if (ratio < 0.5) return 'color-mix(in srgb, var(--np-bg-surface-1), var(--chart-1) 46%)';
    if (ratio < 0.75) return 'color-mix(in srgb, var(--np-bg-surface-1), var(--chart-1) 70%)';
    return 'var(--chart-1)';
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-[12.5px] leading-relaxed text-[var(--np-text-secondary)]">
          近 7 天 · 小时汇总。空缺时段表示无已观测记录，不代表零流量；不用于计费。
        </p>
        <div
          role="group"
          aria-label="趋势视图"
          className="inline-flex shrink-0 items-center rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] p-0.5"
        >
          <button
            type="button"
            aria-pressed={view === 'bar'}
            onClick={() => setView('bar')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2 py-1 text-[12px] font-medium transition-colors',
              view === 'bar'
                ? 'bg-[var(--np-bg-surface-1)] text-[var(--np-text-primary)]'
                : 'text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]',
            )}
          >
            <BarChart3 className="size-3.5" strokeWidth={1.75} />
            柱状图
          </button>
          <button
            type="button"
            aria-pressed={view === 'heatmap'}
            onClick={() => setView('heatmap')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2 py-1 text-[12px] font-medium transition-colors',
              view === 'heatmap'
                ? 'bg-[var(--np-bg-surface-1)] text-[var(--np-text-primary)]'
                : 'text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]',
            )}
          >
            <Grid3x3 className="size-3.5" strokeWidth={1.75} />
            热力格
          </button>
        </div>
      </div>

      {view === 'bar' ? (
        <div
          role="img"
          aria-label="近 7 天已观测流量，详细数值见下方表格"
          className="mb-4 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3"
        >
          <div className="mb-2 flex items-center justify-end gap-4 text-[11.5px] text-[var(--np-text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-[2px] bg-[var(--chart-1)]" aria-hidden="true" />
              下载
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-[2px] bg-[var(--chart-2)]" aria-hidden="true" />
              上传
            </span>
          </div>
          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlySeries} barCategoryGap="12%" margin={{ top: 6, right: 8, left: 4, bottom: 2 }}>
                <CartesianGrid vertical={false} stroke="var(--np-border-subtle)" strokeDasharray="3 4" />
                <XAxis
                  dataKey="tsKey"
                  tickFormatter={(value: string) => slotByKey.get(value)?.label ?? ''}
                  minTickGap={42}
                  tick={{ fontSize: 11, fill: 'var(--np-text-muted)' }}
                  axisLine={{ stroke: 'var(--np-border-default)' }}
                  tickLine={false}
                />
                <YAxis
                  width={56}
                  tickFormatter={formatAxisBytes}
                  tick={{ fontSize: 11, fill: 'var(--np-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<HistoryTooltip slotByKey={slotByKey} />}
                  cursor={{ fill: 'var(--np-bg-surface-2)', opacity: 0.6 }}
                />
                <Bar dataKey="downBytes" stackId="traffic" fill="var(--chart-1)" maxBarSize={14} isAnimationActive={false} />
                <Bar dataKey="upBytes" stackId="traffic" fill="var(--chart-2)" radius={[2, 2, 0, 0]} maxBarSize={14} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div
          role="img"
          aria-label="近 7 天已观测流量，详细数值见下方表格"
          className="mb-4 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3"
        >
          <div className="overflow-x-auto">
            <div className="min-w-[440px]">
              <div className="mb-1.5 grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-[3px] text-[10px] font-mono text-[var(--np-text-muted)]">
                <span />
                {[0, 6, 12, 18, 23].map((h) => (
                  <span key={h} style={{ gridColumn: `${h + 2} / span 1` }} className="text-center tabular-nums">
                    {String(h).padStart(2, '0')}
                  </span>
                ))}
              </div>
              <div className="flex flex-col gap-[3px]">
                {heatmap.days.map((day) => (
                  <div key={day.dayStart} className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] items-center gap-[3px]">
                    <span className="font-mono text-[11px] text-[var(--np-text-muted)] tabular-nums">{day.dayLabel}</span>
                    {day.cells.map((cell) => {
                      const isEmpty = cell.point === null;
                      const tip = isEmpty
                        ? `${day.dayLabel} ${String(cell.hour).padStart(2, '0')}:00 · 无已观测记录`
                        : `${day.dayLabel} ${String(cell.hour).padStart(2, '0')}:00 · 下载 ${formatBytes(cell.point!.downBytes)} / 上传 ${formatBytes(cell.point!.upBytes)}`;
                      return (
                        <span
                          key={cell.cellTs}
                          title={tip}
                          className={cn(
                            'h-4 rounded-[3px]',
                            isEmpty && 'border border-dashed border-[var(--np-border-default)]',
                          )}
                          style={{ background: intensityBg(isEmpty ? null : cell.point!.totalBytes) }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--np-text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] border border-dashed border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)]" aria-hidden="true" />
              无记录（非零流量）
            </span>
            <span className="inline-flex items-center gap-1">
              低
              {[10, 24, 46, 70, 100].map((pct) => (
                <span
                  key={pct}
                  className="inline-block size-3 rounded-[2px]"
                  style={{ background: pct === 100 ? 'var(--chart-1)' : `color-mix(in srgb, var(--np-bg-surface-1), var(--chart-1) ${pct}%)` }}
                  aria-hidden="true"
                />
              ))}
              高
            </span>
          </div>
        </div>
      )}

      <DataTable
        data={data}
        columns={columns}
        getRowId={(r) => r.timestamp}
        pageSize={8}
        compact
        stickyRightCol={false}
        ariaLabel="近 7 天流量明细"
      />
    </div>
  );
}
