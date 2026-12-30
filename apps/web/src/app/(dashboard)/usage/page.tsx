'use client';

import { cfProfileLabel } from '@/lib/cf-profile';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, ArrowDown, ArrowRight, ArrowUp, Info, RefreshCw, Search, Server, ShieldCheck, Users } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { subscriptionsApi, usageApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { useIsMobile } from '@/hooks/useIsMobile';
import PageHeader from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Dialog, Drawer } from '@/components/ui/dialog';
import { Switch, Tabs } from '@/components/ui/disclosure';
import { Tooltip } from '@/components/ui/overlays';
import { Alert, Badge, Descriptions, Empty, Result, Skeleton, Steps } from '@/components/ui/display';
import { DataTable } from '@/components/ui/data-table';
import { ProgressRing, SplitBar, StatusDotLabel, type StatusTone } from '@/components/ui/atoms';
import type { UsageRow, UsageStatus } from '@/types/usage';
import styles from './usage.module.css';

function PanelSkeleton() {
  return (
    <div className="flex flex-col gap-3 py-2">
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

const UsageHistory = dynamic(() => import('@/components/subscriptions/UsageHistory'), { loading: () => <PanelSkeleton /> });
const CfUsageStatus = dynamic(() => import('@/components/subscriptions/CfUsageStatus'), { loading: () => <PanelSkeleton /> });

const STATUSES: Record<UsageStatus, { label: string; shortLabel: string; tone: StatusTone; hint: string; barColor: string }> = {
  ACTIVE: { label: '近期有流量', shortLabel: '活跃', tone: 'online', barColor: 'var(--np-status-online)', hint: '近 60 秒观测到流量增长，可能包含客户端自动健康检查。' },
  IDLE: { label: '暂无近期流量', shortLabel: '静默', tone: 'idle', barColor: 'var(--np-status-idle)', hint: '采样正常，但近期没有流量增长；不等于用户离线或节点故障。' },
  STALE: { label: '数据待更新', shortLabel: '待更新', tone: 'warn', barColor: 'var(--np-status-warn)', hint: '缺少新鲜采样。请检查服务器 Agent 版本与状态。' },
  PENDING: { label: '凭据待同步', shortLabel: '待同步', tone: 'accent', barColor: 'var(--np-accent)', hint: '新凭据尚未验证可用；订阅继续使用原有 CDN 凭据。' },
  PAUSED: { label: '观测已暂停', shortLabel: '已暂停', tone: 'idle', barColor: 'var(--np-border-strong)', hint: '不再发布新观测凭据；已导入的代理配置继续可用。' },
  REVOKING: { label: '撤销待确认', shortLabel: '撤销中', tone: 'error', barColor: 'var(--np-status-error)', hint: '授权已失效，等待服务器确认移除认证身份。' },
};

const SPLIT_ORDER: UsageStatus[] = ['ACTIVE', 'IDLE', 'STALE', 'PENDING', 'REVOKING', 'PAUSED'];

const ERRORS: Record<string, string> = {
  PREPARATION_REQUIRED: '需要先准备节点统计能力', SYNC_FAILED: '同步未完成，请检查 SSH 和节点状态',
  CREDENTIAL_LIMIT: '候选身份达到保护上限，新候选继续使用原凭据', UNSUPPORTED_API: '当前 Xray 不支持所需用户管理接口',
  CONFIG_DRIFT: '远端配置已变化，已停止自动修改', ROLLBACK_FAILED: '回退未验证，请先检查节点服务',
  CONFIG_VALIDATION_FAILED: '配置校验失败，未应用新配置', REVOCATION_PENDING: '凭据撤销尚未确认',
  CONFIG_ACTIVATION_FAILED: '配置切换未完成，请检查文件权限和磁盘空间', RESTART_FAILED: '首次启动验证失败，已执行配置回退',
  VERIFICATION_FAILED: '运行凭据验证未通过，新身份仍不下发', RUNTIME_IDENTITY_CONFLICT: '远端身份与面板不一致，已停止自动修改',
  UNSUPPORTED_CONFIG: '节点配置不兼容，请检查 Xray 和统计入口', INVALID_CONFIG: '配置格式无法安全识别',
  RESERVED_LEVEL_CONFLICT: '统计策略编号与现有配置冲突，未自动覆盖', INVALID_RUNTIME_USERS: '无法确认运行中的认证身份',
};

function time(value: string | null) { return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '尚无记录'; }
function rate(value: number | null) {
  if (value === null) return '—';
  if (value >= 1048576) return `${(value / 1048576).toFixed(1)} MB/s`;
  return `${(value / 1024).toFixed(1)} KB/s`;
}

function State({ value }: { value: UsageStatus }) {
  const s = STATUSES[value];
  return (
    <Tooltip title={s.hint}>
      <span className="inline-flex">
        <StatusDotLabel tone={s.tone} label={s.label} pill />
      </span>
    </Tooltip>
  );
}

function PipeStep({ ok, warn, label }: { ok: boolean; warn?: boolean; label: string }) {
  const color = ok ? 'var(--np-status-online)' : warn ? 'var(--np-status-warn)' : 'var(--np-status-idle)';
  return (
    <span className={`${styles.pipeStep} ${ok ? styles.pipeStepOk : ''}`}>
      <span className={styles.pipeDot} style={{ background: color }} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

interface ConfirmDialogState {
  title: string;
  content: string;
  confirmText: string;
  onConfirm: () => Promise<unknown>;
}

export default function UsagePage() {
  const { isMobile } = useIsMobile();
  const user = useAuthStore(s => s.user);
  const allowed = !!user && user.role !== 'VIEWER';
  const cache = useQueryClient();
  const [subscription, setSubscription] = useState<string>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<UsageStatus>();
  const [tab, setTab] = useState('activity');
  const [selectedId, setSelectedId] = useState<string>();
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer); }, []);

  const query = useQuery({
    queryKey: ['usage', user?.id],
    queryFn: async () => (await usageApi.overview()).data,
    enabled: allowed,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: 1,
  });
  const update = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => subscriptionsApi.setUsage(id, enabled),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['usage'] }); toast.success('观测设置已更新'); },
    onError: () => { void cache.invalidateQueries({ queryKey: ['usage'] }); toast.error('设置未完成，请刷新确认状态后重试。'); },
  });
  const prepare = useMutation({
    mutationFn: ({ id, restart }: { id: string; restart: boolean }) => usageApi.prepare(id, restart),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['usage'] }); toast.success('服务器验证通过，请在客户端更新订阅'); },
    onError: () => { void cache.invalidateQueries({ queryKey: ['usage'] }); toast.error('节点同步未通过，请查看接入状态；未确认的新凭据不会下发。'); },
  });

  const data = query.data;
  const freshMs = (data?.freshnessSeconds ?? 90) * 1000;
  const activeMs = (data?.activeWindowSeconds ?? 60) * 1000;
  const rows = (data?.rows ?? []).map(row => {
    const stale = !row.sampledAt || now - Date.parse(row.sampledAt) > freshMs;
    const freshStatus: UsageStatus = ['ACTIVE', 'IDLE', 'STALE'].includes(row.status)
      ? stale ? 'STALE' : row.lastActiveAt && now - Date.parse(row.lastActiveAt) <= activeMs ? 'ACTIVE' : 'IDLE'
      : row.status;
    return { ...row, status: freshStatus, upRate: stale ? null : row.upRate, downRate: stale ? null : row.downRate };
  });

  const scoped = rows.filter(r => !subscription || r.subscriptionId === subscription);
  const filtered = scoped.filter(r => (!status || r.status === status) && `${r.subjectName} ${r.subscriptionName} ${r.nodeName} ${r.candidateIp}`.toLowerCase().includes(search.toLowerCase()));
  filtered.sort((a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE') || (b.downRate ?? -1) - (a.downRate ?? -1));
  const selected = rows.find(r => r.id === selectedId);
  const active = scoped.filter(r => r.status === 'ACTIVE');
  const maxDownRate = filtered.reduce((max, r) => Math.max(max, r.downRate ?? 0), 0);

  const observingPreparedNodes = data ? data.nodes.filter(n => n.preparedAt && n.observing) : [];
  const freshReportingCount = data ? data.nodes.filter(n => n.fresh && n.sampledAt && now - Date.parse(n.sampledAt) <= freshMs).length : 0;
  const freshPct = observingPreparedNodes.length > 0 ? Math.round((freshReportingCount / observingPreparedNodes.length) * 100) : null;

  const statusCounts = SPLIT_ORDER.reduce<Record<UsageStatus, number>>((acc, key) => {
    acc[key] = scoped.filter(r => r.status === key).length;
    return acc;
  }, { ACTIVE: 0, IDLE: 0, STALE: 0, PENDING: 0, PAUSED: 0, REVOKING: 0 });
  const splitSegments = SPLIT_ORDER.map(key => ({
    key,
    value: statusCounts[key],
    color: STATUSES[key].barColor,
    label: STATUSES[key].label,
  }));

  const openPrepare = (id: string, name: string, prepared: boolean) =>
    setConfirmState({
      title: prepared ? `同步 ${name} 的凭据？` : `准备 ${name} 的观测能力？`,
      content: prepared
        ? '只同步认证身份，不重启节点。新凭据经持久化和运行验证后才会进入订阅。'
        : '首次准备可能需要重启此节点，现有连接会短暂重连。系统保留旧凭据并准备回退；其他节点不受影响。请在维护窗口执行。',
      confirmText: prepared ? '同步凭据' : '确认准备节点',
      onConfirm: () => prepare.mutateAsync({ id, restart: !prepared }),
    });

  const toggle = (id: string, enabled: boolean) =>
    setConfirmState({
      title: enabled ? '开启服务端使用观测？' : '暂停使用观测？',
      content: enabled
        ? '为该订阅生成独立授权身份。无需安装电脑软件；仅观察节点、候选配置和流量，不采集访问网站。开启后仍需准备节点，最后更新客户端订阅。'
        : '停止发布新的观测凭据和记录此订阅的身份流量。已有代理凭据继续可用，不会断开连接。',
      confirmText: enabled ? '开启观测' : '暂停观测',
      onConfirm: () => update.mutateAsync({ id, enabled }),
    });

  async function runConfirmAction() {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch {
      // Mutation onError already surfaces toast; keep dialog open or close cleanly? Close to allow retry.
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  const columns = useMemo<ColumnDef<UsageRow, unknown>[]>(
    () => [
      {
        id: 'subject',
        header: '授权身份 / 订阅',
        meta: { minWidth: 180 },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className={styles.cell}>
              <span className="font-medium text-[var(--np-text-primary)]">{r.subjectName}</span>
              <span className={styles.secondary}>
                {r.subscriptionName} · {r.grantKind === 'OWNER' ? '所有者' : '分享接收者'}
              </span>
            </div>
          );
        },
      },
      {
        id: 'nodeName',
        header: '服务端节点',
        accessorFn: r => r.nodeName,
        meta: { minWidth: 190 },
        cell: ({ row }) => <span className="text-[13px] text-[var(--np-text-primary)]">{row.original.nodeName}</span>,
      },
      {
        id: 'candidate',
        header: '候选配置指定 IP',
        meta: { minWidth: 190 },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className={styles.cell}>
              <span className={styles.mono}>{r.candidateIp}</span>
              <span className={styles.secondary}>{cfProfileLabel(r.profile)} · 实际拨入 IP 未验证</span>
            </div>
          );
        },
      },
      {
        id: 'status',
        header: '观测状态',
        meta: { width: 140 },
        cell: ({ row }) => <State value={row.original.status} />,
      },
      {
        id: 'rate',
        header: '采样速率',
        meta: { width: 150 },
        cell: ({ row }) => {
          const r = row.original;
          const barPct =
            maxDownRate > 0 && r.downRate != null && r.downRate > 0
              ? Math.max(4, Math.min(100, (r.downRate / maxDownRate) * 100))
              : 0;
          return (
            <div className={styles.cell}>
              <span className={`${styles.mono} inline-flex items-center gap-1`}>
                <ArrowDown className="size-3 shrink-0 text-[var(--chart-1)]" strokeWidth={2} />
                {rate(r.downRate)}
              </span>
              <span className={`${styles.secondary} ${styles.mono} inline-flex items-center gap-1`}>
                <ArrowUp className="size-3 shrink-0 text-[var(--chart-2)]" strokeWidth={2} />
                {rate(r.upRate)}
              </span>
              {barPct > 0 && (
                <span className={styles.rateTrack} aria-hidden="true">
                  <span className={styles.rateFill} style={{ width: `${barPct}%`, display: 'block' }} />
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'last',
        header: '最近活动',
        meta: { width: 145 },
        cell: ({ row }) => <span className={`${styles.secondary} tabular-nums`}>{time(row.original.lastActiveAt)}</span>,
      },
      {
        id: 'actions',
        header: '',
        meta: { align: 'right', width: 72, sticky: 'right' },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <Button
              variant="link"
              size="sm"
              onClick={() => setSelectedId(r.id)}
              aria-label={`查看 ${r.subjectName} 在 ${r.nodeName} 的证据`}
            >
              详情
            </Button>
          );
        },
      },
    ],
    [maxDownRate],
  );

  if (user && !allowed) return <Result status="403" title="无权查看使用观测" subTitle="此页面仅对资源所有者开放。" />;

  return (
    <div className={styles.page}>
      <PageHeader
        title="使用观测"
        extra={
          <Button
            icon={<RefreshCw className={query.isFetching ? 'size-3.5 animate-spin' : 'size-3.5'} strokeWidth={1.75} />}
            onClick={() => query.refetch()}
            loading={query.isFetching}
          >
            刷新状态
          </Button>
        }
      />

      <div className={styles.intro}>
        <div>
          <div className={styles.subtitle}>
            <Activity className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>服务端认证与流量观测</span>
          </div>
          <h2
            className="m-0 mb-2 font-semibold tracking-[-0.02em] text-[var(--np-text-primary)]"
            style={{ fontSize: isMobile ? 22 : 26 }}
          >
            从发布配置，到真实使用
          </h2>
          <p className={styles.description}>
            查看授权身份实际使用的节点与候选配置。无需电脑采集器，始终保留 CDN；不把订阅下载、自动测速或过期数据当作用户在线证明。
          </p>
        </div>
        <Badge variant="neutral" icon={<ShieldCheck className="size-3.5" strokeWidth={1.75} />}>
          无需客户端安装
        </Badge>
      </div>

      {query.isError && (
        <Alert
          className={styles.notice}
          variant="error"
          title="状态刷新失败"
          description="已保留上次结果，并按采样时间判断是否过期。刷新不会触发云端测速。"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              重试
            </Button>
          }
        />
      )}
      {data && !data.enabled && (
        <Alert
          className={styles.notice}
          variant="info"
          title="服务端观测尚未启用"
          description="管理员完成迁移和 Agent 升级后，可开启 USAGE_OBSERVATION_ENABLED。当前订阅与代理转发不受影响。"
        />
      )}
      {data?.limited && (
        <Alert
          className={styles.notice}
          variant="warning"
          title="当前展示最多 1,000 条候选身份，汇总仅覆盖展示范围。"
        />
      )}

      {query.isLoading ? (
        <div className="flex flex-col gap-3">
          <div className={styles.metrics}>
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : data && (
        <>
          <div className={styles.metrics}>
            {[
              { icon: <Users className="size-3.5" strokeWidth={1.75} />, label: '近期活动身份', value: new Set(active.map(r => r.subjectId)).size, hint: '近 60 秒有流量 · 非人数或设备数' },
              { icon: <ArrowDown className="size-3.5" strokeWidth={1.75} />, label: '活动授权路径', value: active.length, hint: '授权身份 × 节点 × 候选配置' },
              {
                icon: <Server className="size-3.5" strokeWidth={1.75} />,
                label: '新鲜上报节点',
                value: `${freshReportingCount} / ${observingPreparedNodes.length}`,
                hint: '全部订阅 · 90 秒内有效采样',
                ring: data.enabled ? <ProgressRing value={freshPct} size={28} strokeWidth={3} tone="online" label={`新鲜上报节点占比 ${freshPct ?? 0}%`} /> : null,
              },
              { icon: <Info className="size-3.5" strokeWidth={1.75} />, label: '旧共享凭据活动', value: data.nodes.filter(n => n.fresh && n.sampledAt && now - Date.parse(n.sampledAt) <= freshMs && n.legacyActiveAt && now - Date.parse(n.legacyActiveAt) <= activeMs).length, hint: '全部订阅 · 节点数，无法归属具体用户' },
            ].map(m => (
              <div className={styles.metric} key={m.label}>
                <div className={styles.metricTop}>
                  <div className={styles.metricLabel}>{m.icon}{m.label}</div>
                  {'ring' in m ? m.ring : null}
                </div>
                <div className={styles.metricValue}>{data.enabled ? m.value : '—'}</div>
                <div className={styles.metricHint}>{m.hint}</div>
              </div>
            ))}
          </div>

          {data.enabled && scoped.length > 0 && (
            <div className={styles.splitCard}>
              <div className={styles.splitHeader}>
                <span className={styles.splitTitle}>授权路径状态分布</span>
                <span className={styles.secondary}>共 {scoped.length} 条路径</span>
              </div>
              <SplitBar segments={splitSegments} total={scoped.length} height={6} ariaLabel="授权路径状态分布" />
              <div className={styles.splitLegend}>
                {SPLIT_ORDER.filter(k => statusCounts[k] > 0).map(k => (
                  <span className={styles.splitLegendItem} key={k}>
                    <span className={styles.splitLegendDot} style={{ background: STATUSES[k].barColor }} aria-hidden="true" />
                    <span>{STATUSES[k].shortLabel}</span>
                    <span style={{ color: 'var(--np-text-primary)', fontWeight: 500 }}>{statusCounts[k]}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <Tabs
            value={tab}
            onValueChange={setTab}
            items={[
              {
                key: 'activity',
                label: '活跃使用',
                children: (
                  <div className={styles.surface}>
                    <div className={styles.toolbar}>
                      <div className={styles.filters}>
                        <Input
                          aria-label="搜索使用记录"
                          placeholder="搜索身份、节点或 IP"
                          prefix={<Search className="size-3.5 text-[var(--np-text-muted)]" strokeWidth={1.75} />}
                          value={search}
                          onChange={e => setSearch(e.target.value)}
                          allowClear
                          wrapperClassName={isMobile ? 'w-full' : 'w-[240px]'}
                        />
                        <Select
                          ariaLabel="筛选订阅"
                          placeholder="全部订阅"
                          value={subscription}
                          onValueChange={setSubscription}
                          allowClear
                          className="w-[160px]"
                          options={data.subscriptions.map(s => ({ value: s.id, label: s.name }))}
                        />
                        <Select
                          ariaLabel="筛选观测状态"
                          placeholder="全部状态"
                          value={status}
                          onValueChange={v => setStatus(v as UsageStatus | undefined)}
                          allowClear
                          className="w-[160px]"
                          options={Object.entries(STATUSES).map(([value, s]) => ({ value, label: s.label }))}
                        />
                      </div>
                      <span className="text-[12.5px] text-[var(--np-text-secondary)] tabular-nums">
                        {filtered.length} 条授权路径
                      </span>
                    </div>

                    {!filtered.length ? (
                      <Empty
                        className="py-11 px-4"
                        description={
                          search || status || subscription
                            ? '没有符合筛选条件的记录'
                            : '尚无观测身份。开启订阅、准备节点后，更新客户端订阅即可开始。'
                        }
                        action={
                          search || status || subscription ? (
                            <Button
                              onClick={() => {
                                setSearch('');
                                setStatus(undefined);
                                setSubscription(undefined);
                              }}
                            >
                              清除筛选
                            </Button>
                          ) : (
                            <Button variant="primary" onClick={() => setTab('coverage')}>
                              查看接入步骤
                            </Button>
                          )
                        }
                      />
                    ) : isMobile ? (
                      <div className={styles.cards}>
                        {filtered.slice(0, 100).map(r => (
                          <article className={styles.mobileCard} key={r.id}>
                            <div className={styles.cardTop}>
                              <div className={styles.cell}>
                                <span className="font-medium text-[var(--np-text-primary)]">{r.subjectName}</span>
                                <span className={styles.secondary}>
                                  {r.subscriptionName} · {r.grantKind === 'OWNER' ? '所有者' : '分享接收者'}
                                </span>
                              </div>
                              <State value={r.status} />
                            </div>
                            <div className={styles.cardGrid}>
                              <div>
                                <div className={styles.secondary}>服务端节点</div>
                                <div className="text-[13px]">{r.nodeName}</div>
                              </div>
                              <div>
                                <div className={styles.secondary}>候选配置</div>
                                <div className="text-[13px]">{cfProfileLabel(r.profile)}</div>
                                <div className={styles.mono}>{r.candidateIp}</div>
                              </div>
                              <div>
                                <div className={styles.secondary}>下载 / 上传</div>
                                <div className={styles.mono}>
                                  {rate(r.downRate)} / {rate(r.upRate)}
                                </div>
                              </div>
                              <div className="flex items-end justify-end">
                                <Button
                                  size="sm"
                                  onClick={() => setSelectedId(r.id)}
                                  aria-label={`查看 ${r.subjectName} 在 ${r.nodeName} 的证据`}
                                >
                                  查看证据
                                </Button>
                              </div>
                            </div>
                          </article>
                        ))}
                        {filtered.length > 100 && (
                          <span className="text-[12px] text-[var(--np-text-secondary)]">
                            移动端展示前 100 条，请使用筛选缩小范围。
                          </span>
                        )}
                      </div>
                    ) : (
                      <DataTable
                        data={filtered}
                        columns={columns}
                        getRowId={r => r.id}
                        pageSize={20}
                        showTotal={n => `共 ${n} 条授权路径`}
                        className="rounded-none border-0"
                        ariaLabel="活跃使用路径"
                      />
                    )}
                  </div>
                ),
              },
              {
                key: 'optimization',
                label: '优选状态',
                children: (
                  <div className={styles.surface}>
                    <div className={styles.section}>
                      <CfUsageStatus nodes={data.nodes} subscriptions={data.subscriptions} />
                    </div>
                  </div>
                ),
              },
              {
                key: 'coverage',
                label: '接入与覆盖',
                children: (
                  <div className={styles.surface}>
                    <div className={styles.section}>
                      <h3 className="m-0 mb-3 text-[14px] font-semibold text-[var(--np-text-primary)]">
                        三步接入，无需安装电脑软件
                      </h3>
                      <Steps
                        className={styles.steps}
                        current={0}
                        items={[
                          { title: '开启订阅观测', description: '生成独立授权身份' },
                          { title: '准备服务器节点', description: '首次可能短暂重连' },
                          { title: '更新客户端订阅', description: '原链接不变，自动携带凭据' },
                        ]}
                      />
                      <Alert
                        variant="info"
                        title="目前覆盖托管的 VLESS + WS + TLS CDN 节点"
                        description="普通节点和外部节点保持原样。关闭观测不会断开已有连接；删除分享后的凭据撤销需等待服务器确认。"
                      />

                      <h3 className="m-0 mt-6 mb-2 text-[14px] font-semibold text-[var(--np-text-primary)]">
                        订阅
                      </h3>
                      {!data.subscriptions.length && <Empty description="暂无可管理的订阅" />}
                      {data.subscriptions.map(s => (
                        <div className={styles.node} key={s.id}>
                          <div>
                            <span className="font-medium text-[var(--np-text-primary)]">{s.name}</span>
                            <div className={styles.secondary}>
                              {s.enabled ? '已开启 · 新凭据验证通过后才下发' : '未开启 · 原有订阅保持不变'}
                              {s.externalCount > 0 && ` · ${s.externalCount} 个外部节点不在观测范围`}
                            </div>
                          </div>
                          <Switch
                            ariaLabel={`${s.name} 服务端观测`}
                            checked={s.enabled}
                            disabled={(!data.enabled && !s.enabled) || update.isPending}
                            onCheckedChange={v => toggle(s.id, v)}
                          />
                        </div>
                      ))}

                      <h3 className="m-0 mt-7 mb-2 text-[14px] font-semibold text-[var(--np-text-primary)]">
                        节点准备情况
                      </h3>
                      {data.nodes.map(n => {
                        const isFreshNode = Boolean(n.fresh && n.sampledAt && now - Date.parse(n.sampledAt) <= freshMs);
                        const statusLabel = !n.eligible ? '不在观测范围' : n.error ? '需要处理' : n.preparedAt ? '已准备' : '待准备';
                        const statusTone: StatusTone = !n.eligible ? 'idle' : n.error ? 'warn' : n.preparedAt ? 'accent' : 'idle';
                        return (
                          <div className={styles.node} key={n.id}>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium text-[var(--np-text-primary)]">{n.name}</span>
                                <StatusDotLabel tone={statusTone} label={statusLabel} pill />
                              </div>
                              <div className={styles.secondary}>
                                {n.error
                                  ? ERRORS[n.error] ?? '准备未通过，请检查节点配置与权限'
                                  : n.preparedAt
                                    ? `最近同步：${time(n.syncedAt)}`
                                    : '保留旧凭据，准备前不会改变订阅认证'}
                              </div>
                              {n.eligible && (
                                <div className={styles.pipeline} aria-label={`${n.name} 接入阶段`}>
                                  <PipeStep ok={!n.error} warn={!!n.error} label="兼容校验" />
                                  <ArrowRight className="size-3 text-[var(--np-text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                                  <PipeStep ok={!!n.preparedAt} warn={!!n.error && !n.preparedAt} label="已准备" />
                                  <ArrowRight className="size-3 text-[var(--np-text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                                  <PipeStep ok={isFreshNode} warn={!!n.preparedAt && !isFreshNode} label="新鲜上报" />
                                </div>
                              )}
                              <div className={`${styles.secondary} mt-1.5`}>
                                Agent <span className={styles.mono}>{n.agentVersion ?? '未上报'}</span> · 本功能需要{' '}
                                <span className={styles.mono}>1.8.0+</span> ·{' '}
                                <Link
                                  href={`/servers/${encodeURIComponent(n.serverId)}`}
                                  className="text-[var(--np-accent)] no-underline hover:underline"
                                >
                                  查看服务器
                                </Link>
                              </div>
                            </div>
                            {n.eligible && (
                              <Button
                                disabled={!data.enabled || prepare.isPending || (!n.preparedAt && !n.observing)}
                                onClick={() => openPrepare(n.id, n.name, !!n.preparedAt)}
                              >
                                {n.preparedAt ? '同步凭据' : '准备节点'}
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ),
              },
            ]}
          />

          <div className={styles.footnote}>
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <div>
              仅记录授权身份、节点、候选配置与聚合流量，不记录访问网站。自动健康检查也可能产生流量；同一授权身份不等于一个人或一台设备。
              <br />
              最后获取：<span className="tabular-nums">{time(data.asOf)}</span> · 每 15 秒刷新 · 刷新状态不产生云端探针费用。
            </div>
          </div>
        </>
      )}

      {/* 保留 role="dialog" 的确认弹窗以兼容 usage-browser.py 既有 get_by_role('dialog') 断言 */}
      <Dialog
        open={confirmState !== null}
        onClose={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
        title={confirmState?.title ?? ''}
        width={440}
        footer={
          <>
            <Button variant="outline" disabled={confirmBusy} onClick={() => setConfirmState(null)}>
              取消
            </Button>
            <Button variant="primary" loading={confirmBusy} onClick={() => void runConfirmAction()}>
              {confirmState?.confirmText ?? '确认'}
            </Button>
          </>
        }
      >
        <p className="m-0 text-[13px] leading-relaxed text-[var(--np-text-secondary)]">
          {confirmState?.content}
        </p>
      </Dialog>

      <Drawer
        title="使用证据"
        open={!!selectedId}
        onClose={() => setSelectedId(undefined)}
        width={isMobile ? 480 : 620}
      >
        {!selected ? (
          <Empty description="记录已不在当前结果中，请刷新后重新选择。" />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2.5">
              <h3 className="m-0 text-[18px] font-semibold text-[var(--np-text-primary)]">
                {selected.subjectName}
              </h3>
              <State value={selected.status} />
            </div>
            <div className={styles.evidence}>
              <div className="mb-1 flex items-center gap-1.5 font-medium text-[var(--np-text-primary)]">
                <ShieldCheck className="size-3.5 text-[var(--np-accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>服务端认证与流量证据</span>
              </div>
              {selected.lastActiveAt
                ? '已观测到此凭据的流量增长，证明该身份曾在此节点被使用。'
                : '尚未观测到此凭据的流量增长；仅有配置发布或凭据同步不能证明已经使用。'}
              不证明客户端实际拨入的 CF IP，也不证明有人正在操作。到达源站之前的 timeout 不在此观测范围。
            </div>
            <Tabs
              items={[
                {
                  key: 'evidence',
                  label: '归因与时间',
                  children: (
                    <Descriptions
                      columns={1}
                      items={[
                        { key: 'sub', label: '订阅', value: selected.subscriptionName },
                        { key: 'node', label: '服务端节点', value: selected.nodeName },
                        { key: 'label', label: '候选配置', value: <span style={{ overflowWrap: 'anywhere' }}>{selected.label}</span> },
                        { key: 'ip', label: '配置指定 CF IP', value: <span className={styles.mono}>{selected.candidateIp}</span> },
                        { key: 'actual', label: '实际拨入 CF IP', value: '未独立验证' },
                        { key: 'installed', label: '凭据验证', value: <span className="tabular-nums">{time(selected.installedAt)}</span> },
                        { key: 'sample', label: '最近成功采样', value: <span className="tabular-nums">{time(selected.sampledAt)}</span> },
                        { key: 'active', label: '最近流量增长', value: <span className="tabular-nums">{time(selected.lastActiveAt)}</span> },
                      ]}
                    />
                  ),
                },
                { key: 'history', label: '流量趋势', children: <UsageHistory id={selected.id} /> },
              ]}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}
