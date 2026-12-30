'use client';

import { Button } from '@/components/ui/button';
import { Accordion } from '@/components/ui/disclosure';
import { Skeleton } from '@/components/ui/display';
import { Tooltip } from '@/components/ui/overlays';
import { cn } from '@/lib/utils';
import {
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  Tv,
  Clapperboard,
  Globe,
  MapPin,
  Network,
} from 'lucide-react';
import { siNetflix, siYoutube, siBilibili } from 'simple-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from '@/lib/dayjs';
import { ipCheckApi } from '@/lib/api';
import AppCard from '@/components/common/AppCard';
import { StatusDotLabel, type StatusTone } from '@/components/ui/atoms';
import { statusColors } from '@/theme/semantic';
import type { ServerIpCheck, RouteData, OutboundNode, InboundNode, RouteHop } from '@/types/api';

interface Props {
  serverId: string;
}

/**
 * AI 品牌矢量图标（取自 @lobehub/icons-static-svg@1.107.0 单色 currentColor 路径，
 * 因 simple-icons@16 已移除 OpenAI，统一使用本地内联 SVG 避免额外请求）。
 */
const LOBE_AI_PATHS = {
  openai:
    'M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z',
  claude:
    'M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z',
  gemini:
    'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z',
} as const;

const BACKBONE_ASNS = new Set(['AS4134', 'AS4809', 'AS4837', 'AS9929', 'AS58453']);

function BrandSvg({ path, color, title }: { path: string; color?: string; title: string }) {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill={color ?? 'currentColor'}
      aria-label={title}
      className="shrink-0"
    >
      <path d={path} />
    </svg>
  );
}

function UnlockTile({
  icon,
  name,
  value,
  region,
  isChecking,
  netflixMode = false,
}: {
  icon: React.ReactNode;
  name: string;
  value: string | null;
  region?: string | null;
  isChecking: boolean;
  netflixMode?: boolean;
}) {
  let tone: StatusTone = 'idle';
  let label = '未知';

  if (value === 'UNLOCKED') {
    tone = 'online';
    label = netflixMode ? '完全解锁' : '可用';
  } else if (value === 'AVAILABLE') {
    tone = 'online';
    label = '可用';
  } else if (value === 'ORIGINALS_ONLY') {
    tone = 'warn';
    label = '仅自制';
  } else if (value) {
    tone = 'error';
    label = '不可用';
  }

  return (
    <div className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2.5 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex shrink-0 items-center text-[var(--np-text-secondary)]">{icon}</span>
        <span className="truncate text-[12px] font-medium text-[var(--np-text-primary)]">{name}</span>
      </div>
      {!value ? (
        <Skeleton className={cn('h-[18px] w-[52px] shrink-0', !isChecking && 'animate-none')} />
      ) : (
        <div className="flex shrink-0 items-center gap-1.5">
          {region && (
            <span className="rounded border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-1 py-0 font-mono text-[11.5px] leading-[1.3] text-[var(--np-text-secondary)]">
              {region}
            </span>
          )}
          <StatusDotLabel tone={tone} label={label} />
        </div>
      )}
    </div>
  );
}

const CITIES = ['北京', '上海', '广州'];
const ISPS = ['联通', '电信', '移动'];

/**
 * 3×3 运营商延迟热力格背景色：
 * 按 DESIGN.md 强制格内文字使用 var(--np-text-primary)（实测 AA >= 12.04:1）。
 */
function heatBg(ms: number): string {
  if (ms < 0) return 'var(--np-heat-timeout)';
  if (ms < 50) return 'var(--np-heat-good)';
  if (ms <= 150) return 'var(--np-heat-warn)';
  return 'var(--np-heat-high)';
}

function RouteInboundHeatmap({ inbound }: { inbound: InboundNode[] }) {
  const map = new Map<string, Map<string, InboundNode>>();
  for (const n of inbound) {
    if (!map.has(n.isp)) map.set(n.isp, new Map());
    map.get(n.isp)!.set(n.city, n);
  }
  const source = inbound[0]?.source;

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[44px_repeat(3,minmax(0,1fr))] gap-1.5 text-[12px]">
        <div className="flex items-center text-[11.5px] text-[var(--np-text-muted)]">运营商</div>
        {CITIES.map((city) => (
          <div
            key={city}
            className="text-center text-[11.5px] font-medium text-[var(--np-text-secondary)]"
          >
            {city}
          </div>
        ))}
        {ISPS.map((isp) => (
          <div key={isp} className="contents">
            <div className="flex items-center text-[12px] font-medium text-[var(--np-text-secondary)]">
              {isp}
            </div>
            {CITIES.map((city) => {
              const node = map.get(isp)?.get(city);
              if (!node) {
                return (
                  <div
                    key={city}
                    className="flex h-9 items-center justify-center rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] font-mono text-[12px] text-[var(--np-text-muted)]"
                  >
                    —
                  </div>
                );
              }
              return (
                <div
                  key={city}
                  className="flex h-9 flex-col items-center justify-center rounded-md border border-[var(--np-border-subtle)] px-1 font-mono text-[12px] font-medium tabular-nums text-[var(--np-text-primary)]"
                  style={{ background: heatBg(node.pingMs) }}
                >
                  {node.pingMs < 0 ? '超时' : `${node.pingMs.toFixed(1)} ms`}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--np-text-muted)]">
        <div className="flex flex-wrap items-center gap-2.5">
          {[
            { bg: 'var(--np-heat-good)', text: '<50ms' },
            { bg: 'var(--np-heat-warn)', text: '50–150ms' },
            { bg: 'var(--np-heat-high)', text: '>150ms' },
            { bg: 'var(--np-heat-timeout)', text: '超时' },
          ].map((l) => (
            <span key={l.text} className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-sm border border-[var(--np-border-default)]"
                style={{ background: l.bg }}
              />
              {l.text}
            </span>
          ))}
        </div>
        {source && <span className="truncate">来源: {source}</span>}
      </div>
    </div>
  );
}

function HopWaterfall({ hops }: { hops: RouteHop[] }) {
  const maxMs = Math.max(
    1,
    ...hops.filter((h) => h.ms >= 0).map((h) => h.ms),
  );

  return (
    <div className="flex flex-col gap-1 font-mono text-[12px] leading-5">
      {hops.map((h) => {
        const isTimeout = h.ip === '*' || h.ms < 0;
        const asnKey = h.asn?.toUpperCase() ?? '';
        const isBackbone = BACKBONE_ASNS.has(asnKey);
        const pct = isTimeout ? 0 : Math.max(4, Math.min(100, (h.ms / maxMs) * 100));
        const barColor =
          h.ms < 50 ? statusColors.success : h.ms <= 150 ? statusColors.warning : statusColors.error;

        return (
          <div
            key={h.n}
            className="grid grid-cols-[20px_minmax(0,1fr)_56px_54px] items-center gap-2 rounded px-1 py-0.5 hover:bg-[var(--np-bg-surface-2)] sm:grid-cols-[20px_minmax(0,1fr)_88px_58px]"
          >
            <span className="text-right text-[11.5px] tabular-nums text-[var(--np-text-muted)]">
              {h.n}
            </span>
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate tabular-nums text-[var(--np-text-primary)]">
                {h.ip === '*' ? '*' : h.ip}
              </span>
              {h.asn && (
                <Tooltip title={[h.asn, h.org].filter(Boolean).join(' · ')}>
                  <span
                    className={
                      isBackbone
                        ? 'shrink-0 rounded border border-[var(--np-accent)] bg-[var(--np-accent-subtle)] px-1 text-[11.5px] leading-[1.3] font-medium text-[var(--np-accent)]'
                        : 'shrink-0 truncate max-w-[78px] rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1 text-[11.5px] leading-[1.3] text-[var(--np-text-secondary)]'
                    }
                  >
                    {h.asn}
                  </span>
                </Tooltip>
              )}
            </div>
            {isTimeout ? (
              <div
                className="h-2 w-full rounded-sm border border-dashed"
                style={{ borderColor: statusColors.error }}
                aria-label="请求超时"
              />
            ) : (
              <div className="h-2 w-full overflow-hidden rounded-sm bg-[var(--np-bg-surface-2)]">
                <div
                  className="h-full rounded-sm"
                  style={{ width: `${pct}%`, background: barColor }}
                />
              </div>
            )}
            <span className="text-right text-[11.5px] tabular-nums text-[var(--np-text-primary)]">
              {isTimeout ? '超时' : `${h.ms.toFixed(1)} ms`}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function RouteOutboundList({ outbound }: { outbound: OutboundNode[] }) {
  const items = outbound.map((node) => ({
    key: `${node.isp}-${node.city}`,
    label: (
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <span className="rounded border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--np-text-secondary)]">
          {node.isp}
        </span>
        <span className="text-[var(--np-text-primary)]">{node.city}</span>
        <span
          className="rounded px-1.5 py-0.5 font-mono text-[11.5px] tabular-nums text-[var(--np-text-primary)]"
          style={{ background: heatBg(node.pingMs) }}
        >
          {node.pingMs < 0 ? '超时' : `${node.pingMs.toFixed(1)} ms`}
        </span>
        {node.loss > 0 && (
          <span
            className="rounded border border-[var(--np-border-subtle)] bg-[var(--np-heat-timeout)] px-1.5 py-0.5 font-mono text-[11.5px] tabular-nums text-[var(--np-text-primary)]"
          >
            丢包 {node.loss}/3
          </span>
        )}
      </div>
    ),
    children:
      node.hops && node.hops.length > 0 ? (
        <HopWaterfall hops={node.hops} />
      ) : (
        <span className="text-[12px] text-[var(--np-text-muted)]">无路由数据</span>
      ),
  }));

  return <Accordion ghost items={items} />;
}

export default function IpCheckCard({ serverId }: Props) {
  const queryClient = useQueryClient();

  const { data: check, isLoading } = useQuery({
    queryKey: ['ip-check', serverId],
    queryFn: () => ipCheckApi.get(serverId).then((r) => r.data),
    refetchInterval: (query) => {
      const data = query.state.data as ServerIpCheck | null;
      if (data && (data.status === 'PENDING' || data.status === 'RUNNING')) return 3000;
      return false;
    },
  });

  const triggerMutation = useMutation({
    mutationFn: () => ipCheckApi.trigger(serverId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ip-check', serverId] });
    },
  });

  const neverChecked = !check;
  const isChecking = !!check && (check.status === 'PENDING' || check.status === 'RUNNING');
  const isFailed = check?.status === 'FAILED';
  const hasIpInfo = check && (check.ipType || check.asn);
  const hasStreamingInfo = check && (check.netflix || check.disney || isFailed);
  const routeData: RouteData | null = check?.routeData ?? null;

  const cardExtra = (
    <Tooltip title="重新检测全部">
      <Button
        size="sm"
        icon={<RefreshCw size={13} className={triggerMutation.isPending || isChecking ? 'animate-spin' : undefined} />}
        loading={triggerMutation.isPending || isChecking}
        onClick={() => triggerMutation.mutate()}
      >
        {isChecking ? '检测中...' : '重新检测'}
      </Button>
    </Tooltip>
  );

  if (isLoading) {
    return (
      <AppCard title="IP 质量检测" size="small" extra={cardExtra}>
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </AppCard>
    );
  }

  if (neverChecked) {
    return (
      <AppCard title="IP 质量检测" size="small">
        <div className="py-6 text-center">
          <div className="text-[13px] text-[var(--np-text-muted)]">尚未检测</div>
          <Button
            variant="primary"
            className="mt-3"
            loading={triggerMutation.isPending}
            onClick={() => triggerMutation.mutate()}
          >
            立即检测
          </Button>
        </div>
      </AppCard>
    );
  }

  return (
    <AppCard title="IP 质量检测" size="small" extra={cardExtra}>
      <div className="flex flex-col gap-5">
        {/* IP 属性 & GFW 安全摘要行 */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2">
            <Globe size={14} className="shrink-0 text-[var(--np-text-muted)]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[11.5px] text-[var(--np-text-muted)]">IP 类型</div>
              {hasIpInfo && check.ipType ? (
                <StatusDotLabel
                  tone={check.ipType === 'RESIDENTIAL' ? 'online' : 'warn'}
                  label={check.ipType === 'RESIDENTIAL' ? '原生 IP' : '机房 IP'}
                />
              ) : (
                <Skeleton className={cn('mt-0.5 h-[18px] w-16', !isChecking && 'animate-none')} />
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2">
            <Network size={14} className="shrink-0 text-[var(--np-text-muted)]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[11.5px] text-[var(--np-text-muted)]">ASN</div>
              {hasIpInfo ? (
                <div className="truncate font-mono text-[12px] text-[var(--np-text-primary)]">
                  {check.asn ?? '—'}
                  {check.org ? ` · ${check.org}` : ''}
                </div>
              ) : (
                <Skeleton className={cn('mt-0.5 h-[18px] w-[120px]', !isChecking && 'animate-none')} />
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2">
            <MapPin size={14} className="shrink-0 text-[var(--np-text-muted)]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[11.5px] text-[var(--np-text-muted)]">归属地</div>
              {hasIpInfo ? (
                <div className="truncate text-[12px] text-[var(--np-text-primary)]">
                  {check.country ?? '—'}
                  {check.city ? ` · ${check.city}` : ''}
                </div>
              ) : (
                <Skeleton className={cn('mt-0.5 h-[18px] w-24', !isChecking && 'animate-none')} />
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2">
            {check.gfwBlocked === false ? (
              <ShieldCheck size={14} className="shrink-0" style={{ color: statusColors.success }} aria-hidden="true" />
            ) : check.gfwBlocked === true ? (
              <ShieldAlert size={14} className="shrink-0" style={{ color: statusColors.error }} aria-hidden="true" />
            ) : (
              <ShieldQuestion size={14} className="shrink-0 text-[var(--np-text-muted)]" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <div className="text-[11.5px] text-[var(--np-text-muted)]">GFW 封锁</div>
              <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--np-text-primary)]">
                <span>
                  {check.gfwBlocked === null
                    ? '未检测'
                    : check.gfwBlocked
                      ? '已被封锁'
                      : '未封锁'}
                </span>
                {check.gfwCheckedAt && (
                  <span className="text-[11.5px] text-[var(--np-text-muted)]">
                    {dayjs(check.gfwCheckedAt).fromNow()}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 解锁矩阵：流媒体 (5) + AI 服务 (3) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="text-[12px] font-medium text-[var(--np-text-secondary)]">流媒体解锁</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UnlockTile
                icon={<BrandSvg path={siNetflix.path} color={`#${siNetflix.hex}`} title="Netflix" />}
                name="Netflix"
                value={hasStreamingInfo ? check.netflix : null}
                region={check.netflixRegion}
                isChecking={isChecking}
                netflixMode
              />
              <UnlockTile
                icon={<Tv size={15} aria-hidden="true" />}
                name="Disney+"
                value={hasStreamingInfo ? check.disney : null}
                region={check.disneyRegion}
                isChecking={isChecking}
              />
              <UnlockTile
                icon={<BrandSvg path={siYoutube.path} color={`#${siYoutube.hex}`} title="YouTube" />}
                name="YouTube Premium"
                value={hasStreamingInfo ? check.youtube : null}
                region={check.youtubeRegion}
                isChecking={isChecking}
              />
              <UnlockTile
                icon={<Clapperboard size={15} aria-hidden="true" />}
                name="Hulu"
                value={hasStreamingInfo ? check.hulu : null}
                isChecking={isChecking}
              />
              <UnlockTile
                icon={<BrandSvg path={siBilibili.path} color={`#${siBilibili.hex}`} title="Bilibili" />}
                name="Bilibili 港澳台"
                value={hasStreamingInfo ? check.bilibili : null}
                isChecking={isChecking}
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <div className="text-[12px] font-medium text-[var(--np-text-secondary)]">AI 服务解锁</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UnlockTile
                icon={<BrandSvg path={LOBE_AI_PATHS.openai} title="OpenAI" />}
                name="OpenAI"
                value={hasStreamingInfo ? check.openai : null}
                isChecking={isChecking}
              />
              <UnlockTile
                icon={<BrandSvg path={LOBE_AI_PATHS.claude} title="Claude" />}
                name="Claude"
                value={hasStreamingInfo ? check.claude : null}
                isChecking={isChecking}
              />
              <UnlockTile
                icon={<BrandSvg path={LOBE_AI_PATHS.gemini} title="Gemini" />}
                name="Gemini"
                value={hasStreamingInfo ? check.gemini : null}
                isChecking={isChecking}
              />
            </div>
            {isFailed && check.error && (
              <div className="mt-1 text-[12px] text-[var(--np-text-muted)]">
                检测失败: {check.error}
              </div>
            )}
          </div>
        </div>

        {/* 路由测试：去程热力格 + 回程跃点瀑布 */}
        <div className="grid grid-cols-1 gap-5 border-t border-[var(--np-border-subtle)] pt-4 lg:grid-cols-2">
          <div className="min-w-0">
            <div className="mb-2 text-[12px] font-medium text-[var(--np-text-secondary)]">
              去程（中国 → 节点）
            </div>
            {isChecking ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : routeData?.inbound && routeData.inbound.length > 0 ? (
              <RouteInboundHeatmap inbound={routeData.inbound} />
            ) : (
              <span className="text-[12px] text-[var(--np-text-muted)]">去程数据暂不支持</span>
            )}
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[var(--np-text-secondary)]">
                回程（节点 → 中国）
              </span>
              {routeData?.checkedAt && (
                <span className="font-mono text-[11.5px] tabular-nums text-[var(--np-text-muted)]">
                  检测时间: {dayjs(routeData.checkedAt).format('MM-DD HH:mm')}
                </span>
              )}
            </div>
            {isChecking ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-4/5" />
              </div>
            ) : routeData?.outbound && routeData.outbound.length > 0 ? (
              <RouteOutboundList outbound={routeData.outbound} />
            ) : (
              <span className="text-[12px] text-[var(--np-text-muted)]">
                {routeData ? '回程数据为空' : '暂无路由数据，点击「重新检测」获取'}
              </span>
            )}
          </div>
        </div>
      </div>
    </AppCard>
  );
}
