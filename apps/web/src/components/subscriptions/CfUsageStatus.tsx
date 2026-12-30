'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { subscriptionsApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Alert, Badge, Descriptions, Empty, Skeleton, type AlertVariant } from '@/components/ui/display';
import { SplitBar, StatusDotLabel } from '@/components/ui/atoms';
import type { UsageNode, UsageOverview } from '@/types/usage';

const timestamp = (value: string | number | null) =>
  value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '尚无记录';

const enrollmentLabels: Record<string, { type: AlertVariant; message: string }> = {
  INELIGIBLE: { type: 'warning', message: '此节点尚不符合自动拨测条件' },
  CONFIG_ERROR: { type: 'error', message: '拨测配置异常，暂不能自动纳入' },
  DISABLED: { type: 'warning', message: '全局自动拨测未开启' },
  PAUSED: { type: 'warning', message: '此节点自动维护已暂停' },
  NO_PROBES: { type: 'warning', message: '当前节点未分配可用测点' },
  BUDGET_EXHAUSTED: { type: 'warning', message: '已纳入拨测，本月额度已用尽' },
  WAITING_FIRST_PROBE: { type: 'info', message: '已纳入拨测，等待首次结果' },
  MEASURING: { type: 'info', message: '已开始拨测，等待候选复核' },
  READY: { type: 'success', message: '已纳入拨测，有有效候选' },
  STALE: { type: 'warning', message: '已纳入拨测，候选需要复测' },
  PROBE_ERROR: { type: 'warning', message: '已纳入拨测，最近探查未完成' },
};

function latencyToneColor(ms: number): string {
  if (ms <= 100) return 'var(--np-status-online)';
  if (ms <= 220) return 'var(--np-status-warn)';
  return 'var(--np-status-error)';
}

function BudgetGauge({
  used,
  remaining,
  monthlyLimit,
  constrained,
}: {
  used: number | null;
  remaining: number | null;
  monthlyLimit: number | null;
  constrained: boolean;
}) {
  if (monthlyLimit == null) {
    return <span className="text-[13px] text-[var(--np-text-secondary)]">未设置批次上限</span>;
  }
  const hasNumericRatio =
    monthlyLimit > 0 &&
    used != null &&
    Number.isFinite(used) &&
    used >= 0;
  const safeUsed = hasNumericRatio ? Math.min(used, monthlyLimit) : 0;
  const safeRemaining = hasNumericRatio ? Math.max(0, monthlyLimit - safeUsed) : 0;
  const pct = hasNumericRatio ? Math.round((safeUsed / monthlyLimit) * 1000) / 10 : null;
  const usedColor =
    remaining === 0
      ? 'var(--np-status-error)'
      : constrained
        ? 'var(--np-status-warn)'
        : 'var(--np-accent)';

  return (
    <div className="flex w-full max-w-[460px] flex-col gap-1.5">
      {hasNumericRatio && (
        <div className="flex items-center gap-2.5">
          <div className="min-w-0 flex-1">
            <SplitBar
              segments={[
                { key: 'used', value: safeUsed, color: usedColor, label: '已用批次' },
                { key: 'remaining', value: safeRemaining, color: 'var(--np-bg-surface-2)', label: '剩余批次' },
              ]}
              total={monthlyLimit}
              height={6}
              ariaLabel={`月度批次已用 ${safeUsed} / ${monthlyLimit}`}
            />
          </div>
          {pct != null && (
            <span className="shrink-0 font-mono text-[11.5px] text-[var(--np-text-secondary)] tabular-nums">
              {pct}%
            </span>
          )}
        </div>
      )}
      <span className="text-[12.5px] text-[var(--np-text-primary)] tabular-nums">
        已用 {used ?? '未知'} / {monthlyLimit} 批 · 剩余 {remaining ?? '未知'} 批（不是云账单硬限额）
      </span>
    </div>
  );
}

export default function CfUsageStatus({
  nodes,
  subscriptions,
}: {
  nodes: UsageNode[];
  subscriptions: UsageOverview['subscriptions'];
}) {
  const [selectedId, setSelectedId] = useState<string>();
  const userId = useAuthStore((s) => s.user?.id);
  const eligible = nodes.filter((n) => n.eligible);
  const node = eligible.find((n) => n.id === selectedId) ?? eligible[0];
  const query = useQuery({
    queryKey: ['usage-cf-status', userId, node?.id],
    queryFn: async () => (await subscriptionsApi.cfOptimization(node!.id)).data,
    enabled: !!node,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: 1,
  });

  if (!node) {
    return <Empty description="暂无受 CDN 保护的兼容节点，请先在订阅管理中启用 CF 自动优选。" />;
  }

  const data = query.data;
  const regions = data?.regions ?? [];
  const missingRegions = data?.missingRegions ?? [];
  const enrollment = data?.enrollment;
  const enrollmentLabel = enrollment && enrollmentLabels[enrollment.state];
  const ineligibleDescription =
    enrollment?.reason === 'NODE_INACTIVE'
      ? '节点需启用并处于运行状态。'
      : enrollment?.reason === 'UNSUPPORTED_NODE'
        ? '节点需使用受托管 CDN 保护的 VLESS + WS / XHTTP + TLS，且回源映射就绪。'
        : '需加入同一所有者已开启 CF 自动优选的订阅，并处于 CDN 保护范围内。';

  return (
    <div className="flex w-full flex-col gap-5">
      {/* 订阅下发设置 */}
      <div>
        <h3 className="m-0 mb-2.5 text-[14px] font-semibold text-[var(--np-text-primary)]">
          订阅下发设置
        </h3>
        <div className="mb-2 flex flex-col gap-2">
          {subscriptions
            .filter((s) => s.protectedCount > 0)
            .map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3.5 py-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-medium text-[var(--np-text-primary)]">{s.name}</span>
                  <StatusDotLabel
                    tone={s.automatic ? 'accent' : 'idle'}
                    label={s.automatic ? '自动优选已开启' : '默认 / 手动 CDN'}
                    pill
                  />
                </div>
                <span className="text-[12px] text-[var(--np-text-secondary)] tabular-nums">
                  {s.protectedCount} 个兼容 CF 节点 · 使用观测{s.enabled ? '已开启' : '未开启'}
                </span>
              </div>
            ))}
        </div>
        <span className="text-[12px] text-[var(--np-text-secondary)]">
          自动优选与使用观测是独立开关。修改下发设置请前往{' '}
          <a href="/subscriptions" className="text-[var(--np-accent)] hover:underline">
            订阅管理
          </a>
          。
        </span>
      </div>

      {/* 优选运行状态选择器 */}
      <div>
        <h3 className="m-0 mb-1.5 text-[14px] font-semibold text-[var(--np-text-primary)]">
          优选运行状态
        </h3>
        <p className="m-0 mb-3 text-[13px] leading-relaxed text-[var(--np-text-secondary)]">
          按云测点部署地区维护候选池，自动订阅每地区只取首选 IP，并保留默认 CDN。Clash/Mihomo、Sing-box/HomeProxy 主列表每个托管节点仅一个自动入口，由客户端本地择优。查看本页不触发测速；地区不代表用户所在地、运营商或 CF 实际接入机房。
        </p>
        <div className="w-full max-w-[420px]">
          <Select
            ariaLabel="查看优选状态的节点"
            value={node.id}
            onValueChange={(val) => {
              if (val) setSelectedId(val);
            }}
            options={eligible.map((n) => ({ value: n.id, label: n.name }))}
          />
        </div>
      </div>

      {query.isLoading && (
        <div className="flex flex-col gap-2.5 py-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      )}
      {query.isError && (
        <Alert
          variant="error"
          title="优选状态暂时不可用"
          description="不影响现有代理连接；已保留上次查询结果。"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              重试
            </Button>
          }
        />
      )}

      {data && (
        <>
          <Alert
            variant={enrollmentLabel?.type ?? (data.paused || !data.enabled ? 'warning' : 'info')}
            title={
              enrollmentLabel?.message ??
              (data.paused
                ? '此节点自动维护已暂停'
                : data.enabled
                  ? '后台自动维护已开启'
                  : '后台自动维护未开启')
            }
            description={
              enrollment && !enrollment.eligible
                ? ineligibleDescription
                : '纳入队列不等于已有优选 IP；候选通过协议能力校验及连续复核后才进入订阅，失效不会转为直连源站。'
            }
          />

          <Descriptions
            columns={1}
            items={[
              ...(enrollment
                ? [
                    {
                      key: 'enrollment',
                      label: '纳入策略',
                      value: (
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="neutral">
                            {enrollment.mode === 'auto'
                              ? '符合条件自动纳入'
                              : enrollment.mode === 'restricted'
                                ? '限定名单'
                                : '配置异常'}
                          </Badge>
                          <span className="text-[13px] text-[var(--np-text-primary)] tabular-nums">
                            {enrollment.probeCount} 个已分配测点 / {enrollment.availableProbeCount} 个可用测点
                          </span>
                        </div>
                      ),
                    },
                  ]
                : []),
              {
                key: 'transport',
                label: '接入传输',
                value:
                  data.compatibility === 'XHTTP_CAPABLE_CLIENT' || data.compatibility === 'XHTTP_OPT_IN' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info">XHTTP + TLS · CDN</Badge>
                      <span className="text-[13px] text-[var(--np-text-primary)]">
                        {data.compatibility === 'XHTTP_CAPABLE_CLIENT'
                          ? '支持的客户端自动下发，也可显式指定 XHTTP；兼容入口保留 WS'
                          : '此后端仍需显式指定 XHTTP；兼容入口保留 WS'}
                      </span>
                    </div>
                  ) : (
                    `${data.transport ?? 'WS'} + ${data.tls ?? 'TLS'}`
                  ),
              },
              {
                key: 'regions',
                label: '地区覆盖',
                value: regions.length ? (
                  <div
                    className="grid w-full grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-2"
                    role="list"
                    aria-label="地区测点覆盖矩阵"
                  >
                    {regions.map((r) => {
                      const missing = missingRegions.includes(r.key);
                      return (
                        <div
                          key={r.key}
                          role="listitem"
                          className="flex items-center gap-2 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2.5 py-1.5"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{
                              background: missing ? 'var(--np-status-warn)' : 'var(--np-status-online)',
                            }}
                          />
                          <span className="text-[12px] font-medium text-[var(--np-text-primary)]">
                            {r.label} · {missing ? '缺少新鲜候选' : '有新鲜候选'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : data.profiles.length ? (
                  '当前测点尚未标注地区'
                ) : enrollment?.availableProbeCount ? (
                  '已配置测点，但当前节点未分配地区测点'
                ) : (
                  '尚无启用的地区测点'
                ),
              },
              {
                key: 'range',
                label: 'CF 网段最近更新',
                value: <span className="font-mono text-[12.5px] tabular-nums">{timestamp(data.rangeUpdatedAt)}</span>,
              },
              {
                key: 'schedule',
                label: '探查节奏',
                value: data.budget?.lowBudget
                  ? '低预算试点 · 每 8 小时复测两轮'
                  : data.budget?.intervalMinutes
                    ? `每 ${data.budget.intervalMinutes} 分钟（额度、失败退避与任务队列可能延后）`
                    : '按后台任务策略调度',
              },
              {
                key: 'budget',
                label: '全局月度批次保护',
                value: (
                  <BudgetGauge
                    used={data.budget?.used ?? null}
                    remaining={data.budget?.remaining ?? null}
                    monthlyLimit={data.budget?.monthlyLimit ?? null}
                    constrained={data.budget?.constrained ?? false}
                  />
                ),
              },
            ]}
          />

          {data.budget?.remaining === 0 && (
            <Alert
              variant="warning"
              title="本月全局批次额度已用尽"
              description="新拨测已暂停，等待下个 UTC 月恢复。已有候选仍受有效期限制，不会回退源站。"
            />
          )}
          {data.budget?.constrained && (
            <Alert
              variant="warning"
              title="当前批次额度不足以持续覆盖所有地区"
              description={`${
                data.budget.estimatedMonthlyBatchesTotal !== undefined
                  ? `按全部 ${data.budget.eligibleNodeCount} 个符合条件节点持续拨测估算，每 30 天约需 ${data.budget.estimatedMonthlyBatchesTotal} 批`
                  : `仅此节点按当前节奏每 30 天约需 ${data.budget.estimatedMonthlyBatchesPerNode} 批`
              }，额度由全部节点共享。系统不会自动提高上限或修改频率；达到上限会暂停探查，默认 CDN 保留。`}
            />
          )}
          {data.budget?.dailyConstrained && (
            <Alert
              variant="warning"
              title="每日候选检测额度可能不足"
              description={`按每批最多 8 个 IP 估算，单测点每天最多需要 ${data.budget.estimatedMaxDailyRequestsPerProbe} 次候选检测，当前上限 ${data.budget.dailyRequestLimitPerProbe} 次。达到上限会延后任务，不会自动提高配额。`}
            />
          )}
          {(data.registryError || data.rangeError || data.budget?.error) && (
            <Alert
              variant="error"
              title="优选维护存在配置异常"
              description={[
                data.registryError && '测点登记异常',
                data.rangeError && 'CF 网段同步异常',
                data.budget?.error && '预算配置异常',
              ]
                .filter(Boolean)
                .join('；')}
            />
          )}

          {!data.profiles.length && (
            <Empty description="此节点尚未分配可用测点。默认 CDN 候选不等于地区实测。" />
          )}

          {/* 各云测点卡片 + 候选 IP 水平延迟条 */}
          <div className="flex flex-col gap-3">
            {data.profiles.map((profile) => {
              const maxLatency = Math.max(200, ...profile.candidates.map((c) => c.latency));
              const stateTone = profile.error ? 'error' : profile.stale ? 'warn' : 'info';
              const stateLabel = profile.error ? '最近探查异常' : profile.stale ? '未测或结果陈旧' : '近期有测点结果';

              return (
                <section
                  key={profile.probeId}
                  className="rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-[var(--np-text-primary)]">
                        {profile.region} · 云测点
                      </span>
                      <span className="rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11px] text-[var(--np-text-secondary)]">
                        {profile.classification === 'REGIONAL' ? '地区探查' : '兼容通用测点'}
                      </span>
                    </div>
                    <StatusDotLabel tone={stateTone} label={stateLabel} pill />
                  </div>

                  <p
                    className="mb-3 mt-1.5 font-mono text-[11.5px] leading-relaxed text-[var(--np-text-muted)]"
                    style={{ overflowWrap: 'anywhere' }}
                  >
                    {profile.probeId} · {profile.regionKey ?? '未登记地区身份'}
                    <br />
                    最近成功检测：{timestamp(profile.checkedAt)} · 候选版本 {profile.revision}
                  </p>

                  {profile.error && (
                    <div className="mb-3">
                      <Alert
                        variant="warning"
                        title="测点上次检查未完成；已有记录不代表此刻可用。"
                      />
                    </div>
                  )}

                  <div className="rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]">
                    <div className="grid grid-cols-[minmax(120px,1.2fr)_minmax(110px,1.5fr)_auto] items-center gap-3 border-b border-[var(--np-border-subtle)] px-3 py-2 text-[11.5px] font-medium text-[var(--np-text-secondary)]">
                      <span>候选池（非全部下发）</span>
                      <span>测点延迟</span>
                      <span className="text-right">复查</span>
                    </div>
                    {profile.candidates.length === 0 ? (
                      <div className="px-3 py-4 text-center text-[12px] text-[var(--np-text-muted)]">
                        此测点暂无候选池记录
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--np-border-subtle)]">
                        {profile.candidates.map((candidate) => {
                          const widthPct = Math.max(6, Math.min(100, (candidate.latency / maxLatency) * 100));
                          const barColor = latencyToneColor(candidate.latency);
                          return (
                            <div
                              key={candidate.ip}
                              className="grid grid-cols-[minmax(120px,1.2fr)_minmax(110px,1.5fr)_auto] items-center gap-3 px-3 py-2"
                            >
                              <code
                                className="truncate font-mono text-[12px] text-[var(--np-text-primary)]"
                                title={candidate.ip}
                              >
                                {candidate.ip}
                              </code>
                              <div className="flex min-w-0 items-center gap-2">
                                <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--np-bg-surface-1)]">
                                  <div
                                    className="h-full rounded-full transition-[width] duration-150 ease-out"
                                    style={{ width: `${widthPct}%`, background: barColor }}
                                    aria-hidden="true"
                                  />
                                </div>
                                <span className="w-[54px] shrink-0 text-right font-mono text-[12px] text-[var(--np-text-primary)] tabular-nums">
                                  {candidate.latency} ms
                                </span>
                              </div>
                              <div className="shrink-0 text-right">
                                {candidate.failed ? (
                                  <span className="inline-flex items-center rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] px-2 py-0.5 text-[11px] font-medium text-[var(--np-status-warn)] tabular-nums">
                                    失败 {candidate.failed} 次
                                  </span>
                                ) : (
                                  <span className="text-[11.5px] text-[var(--np-text-muted)]">无连续失败</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          <span className="text-[12px] leading-relaxed text-[var(--np-text-secondary)]">
            候选池保留多条备选，不会全部展开为订阅节点。自动订阅每地区最多下发 1 个首选，缺测时保留通用候选，并加入默认 CDN、合并重复 IP。测点结果不承诺所有用户最快；地区或分组变化后需刷新客户端完整订阅。
          </span>
        </>
      )}
    </div>
  );
}
