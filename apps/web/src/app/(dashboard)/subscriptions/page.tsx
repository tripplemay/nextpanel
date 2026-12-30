'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Globe,
  Link2,
  MapPin,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Share2,
  ShieldBan,
  Sparkles,
  Trash2,
  Tv,
  Upload,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useIsMobile } from '@/hooks/useIsMobile';
import { subscriptionsApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import SubscriptionFormModal from '@/components/subscriptions/SubscriptionFormModal';
import SubscriptionShareManager from '@/components/subscriptions/SubscriptionShareManager';
import PageHeader from '@/components/common/PageHeader';
import StatusTag from '@/components/common/StatusTag';
import EmptyState from '@/components/common/EmptyState';
import CopyButton from '@/components/common/CopyButton';
import { TableSkeleton } from '@/components/common/skeletons';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useConfirm } from '@/components/ui/confirm';
import { Accordion, Tabs } from '@/components/ui/disclosure';
import { DropdownMenu, type DropdownMenuItem } from '@/components/ui/overlays';
import { Divider } from '@/components/ui/display';
import { DataTable } from '@/components/ui/data-table';
import { SplitBar, StatusDotLabel } from '@/components/ui/atoms';
import { solidStatusColors } from '@/theme/semantic';
import type { Subscription, ViewerSubscriptionList } from '@/types/api';

interface SubFormat {
  key: string;
  label: string;
  url: string;
  /** Hiddify: the actual sing-box subscription URL; `url` is the app deep link. */
  extra?: string;
  compatible?: string;
  modern?: string;
}

type UnifiedNodeRow =
  | {
      kind: 'managed';
      id: string;
      name: string;
      protocol: string;
      listenPort: number;
      status: string;
      enabled: boolean;
      countryCode: string | null;
      region: string | null;
    }
  | {
      kind: 'external';
      id: string;
      name: string;
      protocol: string;
      listenPort: number;
      countryCode: null;
      region: null;
    };

function buildFormats(base: string): SubFormat[] {
  const singboxUrl = `${base}/singbox`;
  return [
    {
      key: 'hiddify',
      label: 'Hiddify',
      url: `hiddify://import/${singboxUrl}#NextPanel`,
      extra: singboxUrl,
    },
    { key: 'clash', label: 'Clash / OpenClash', url: `${base}/clash`, compatible: `${base}/clash?profile=compatible`, modern: `${base}/clash?profile=xhttp` },
    { key: 'singbox', label: 'Sing-box JSON', url: singboxUrl },
    { key: 'homeproxy', label: 'HomeProxy (OpenWrt)', url: `${base}/homeproxy` },
    { key: 'v2ray', label: 'Shadowrocket / Base64', url: base, compatible: `${base}?profile=compatible`, modern: `${base}?profile=xhttp` },
    { key: 'xhttp', label: 'XHTTP · 手动指定', url: `${base}/clash?profile=xhttp`, extra: `${base}?profile=xhttp` },
  ];
}

function getFormats(token: string): SubFormat[] {
  return buildFormats(`${window.location.origin}/api/subscriptions/link/${token}`);
}

function getShareFormats(shareToken: string): SubFormat[] {
  return buildFormats(`${window.location.origin}/api/subscriptions/share/${shareToken}`);
}

function buildNodeRows(sub: Subscription): UnifiedNodeRow[] {
  return [
    ...sub.nodes.map((sn) => ({
      kind: 'managed' as const,
      id: sn.node.id,
      name: sn.node.name,
      protocol: sn.node.protocol,
      listenPort: sn.node.listenPort,
      status: sn.node.status,
      enabled: sn.node.enabled,
      countryCode: sn.node.server?.countryCode?.trim().toLowerCase() || null,
      region: sn.node.server?.region?.trim() || null,
    })),
    ...(sub.externalNodes ?? []).map((en) => ({
      kind: 'external' as const,
      id: en.externalNode.id,
      name: en.externalNode.name,
      protocol: en.externalNode.protocol,
      listenPort: en.externalNode.port,
      countryCode: null,
      region: null,
    })),
  ];
}

function buildRegionCluster(sub: Subscription) {
  const byCountry = new Map<string, number>();
  let unlocatedManaged = 0;
  for (const sn of sub.nodes) {
    const code = sn.node.server?.countryCode?.trim().toLowerCase();
    if (code && /^[a-z]{2}$/.test(code)) {
      byCountry.set(code, (byCountry.get(code) ?? 0) + 1);
    } else {
      unlocatedManaged += 1;
    }
  }
  const externalCount = sub.externalNodes?.length ?? 0;
  const countries = [...byCountry.entries()].sort((a, b) => b[1] - a[1]);
  const cfProtectedCount = sub.cfOnly
    ? sub.nodes.length
    : Math.min(sub.nodes.length, sub.cfProtectedNodeIds?.length ?? 0);
  const directManagedCount = Math.max(0, sub.nodes.length - cfProtectedCount);
  return { countries, unlocatedManaged, externalCount, cfProtectedCount, directManagedCount };
}

function getSummaryText(sub: Subscription, totalCount: number): string {
  const suffix = sub.cfOnly
    ? sub.cfAuto
      ? ' · CF-only / 自动地区候选'
      : ` · CF-only / ${sub.cfPreferredIps?.length ?? 0} 条优选`
    : sub.cfAuto
      ? ' · 混合订阅 / CF 自动优选'
      : sub.cfProtectedNodeIds?.length
        ? ' · 混合订阅 / CF 默认 CDN'
        : '';
  return `${totalCount} 个节点${suffix}`;
}

/** 链接展示行：语义表面底色块 + 等宽字体 + 复制按钮 */
function LinkBlock({ url, label }: { url: string; label?: string }) {
  return (
    <div>
      {label && (
        <span className="mb-1.5 block text-[12px] text-[var(--np-text-secondary)]">
          {label}
        </span>
      )}
      <div className="flex items-center gap-2 rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] py-1.5 pl-3 pr-2">
        <code
          title={url}
          className="min-w-0 flex-1 truncate font-mono text-[12px] text-[var(--np-text-primary)]"
        >
          {url}
        </code>
        <CopyButton text={url} size="small" />
      </div>
    </div>
  );
}

/** 二维码卡片：始终保持白底黑码，暗色主题下也可正常扫码 */
function QrCard({ value, size = 200, caption = '扫码导入客户端' }: { value: string; size?: number; caption?: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="rounded-lg border border-[var(--np-border-default)] bg-white p-3 leading-none">
        <QRCodeSVG value={value} size={size} fgColor="#000000" bgColor="#ffffff" level="M" />
      </div>
      <span className="text-[12px] text-[var(--np-text-secondary)]">{caption}</span>
    </div>
  );
}

/** Hiddify 一键导入主按钮：AA 安全实底成功色 + CSS 微过渡 */
function HiddifyImportButton({ url }: { url: string }) {
  return (
    <a
      href={url}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg px-8 text-[14px] font-medium text-white transition-[transform,filter] duration-150 ease-out hover:-translate-y-px hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]"
      style={{ background: solidStatusColors.success }}
    >
      <span>一键导入 Hiddify</span>
      <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

/** 订阅头部：国家旗帜集群 + CF 保护占比 SplitBar */
function SubscriptionMetaBar({ sub, totalCount }: { sub: Subscription; totalCount: number }) {
  const { countries, unlocatedManaged, externalCount, cfProtectedCount, directManagedCount } =
    useMemo(() => buildRegionCluster(sub), [sub]);

  const hasCluster = countries.length > 0 || unlocatedManaged > 0 || externalCount > 0;
  const segments = [
    { key: 'cf', value: cfProtectedCount, color: 'var(--np-accent)', label: 'CF 保护节点' },
    { key: 'direct', value: directManagedCount, color: 'var(--np-status-idle)', label: '直连托管节点' },
    { key: 'external', value: externalCount, color: 'var(--chart-3)', label: '外部节点' },
  ];

  return (
    <div className="mt-1.5 flex flex-col gap-1.5 font-normal">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[var(--np-text-secondary)]">
        <span className="tabular-nums">{getSummaryText(sub, totalCount)}</span>
        {hasCluster && (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {countries.slice(0, 5).map(([code, count]) => (
              <span
                key={code}
                className="inline-flex items-center gap-1 rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--np-text-primary)] tabular-nums"
                title={`${code.toUpperCase()} ×${count}`}
              >
                <span className={`fi fi-${code} rounded-[2px]`} aria-hidden="true" />
                <span>×{count}</span>
              </span>
            ))}
            {countries.length > 5 && (
              <span className="rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--np-text-muted)] tabular-nums">
                +{countries.length - 5}
              </span>
            )}
            {unlocatedManaged > 0 && countries.length === 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11px] text-[var(--np-text-secondary)] tabular-nums">
                托管 ×{unlocatedManaged}
              </span>
            )}
            {unlocatedManaged > 0 && countries.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11px] text-[var(--np-text-muted)] tabular-nums">
                未知地区 ×{unlocatedManaged}
              </span>
            )}
            {externalCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11px] text-[var(--np-text-secondary)] tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--chart-3)' }} aria-hidden="true" />
                外部 ×{externalCount}
              </span>
            )}
          </span>
        )}
      </div>

      {totalCount > 0 && (
        <div className="flex max-w-[260px] items-center gap-2">
          <SplitBar
            segments={segments}
            total={totalCount}
            height={4}
            ariaLabel={`CF 保护 ${cfProtectedCount} / 直连托管 ${directManagedCount} / 外部 ${externalCount}`}
          />
          <span className="shrink-0 font-mono text-[11px] text-[var(--np-text-muted)] tabular-nums">
            {cfProtectedCount > 0 ? `CF ${cfProtectedCount}/${totalCount}` : `${directManagedCount} 托管`}
          </span>
        </div>
      )}
    </div>
  );
}

function NodeTable({ sub }: { sub: Subscription }) {
  const { isMobile, isTablet } = useIsMobile();
  const rows = useMemo(() => buildNodeRows(sub), [sub]);

  const columns = useMemo<ColumnDef<UnifiedNodeRow, unknown>[]>(() => {
    const base: ColumnDef<UnifiedNodeRow, unknown>[] = [
      {
        id: 'name',
        header: '节点名称',
        accessorFn: (row) => row.name,
        meta: { minWidth: 200 },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-[var(--np-text-primary)]" title={item.name}>
                {item.name}
              </span>
              <span
                className={
                  item.kind === 'managed'
                    ? 'shrink-0 rounded border border-[var(--np-border-subtle)] bg-[var(--np-accent-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--np-accent)]'
                    : 'shrink-0 rounded border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--np-text-secondary)]'
                }
              >
                {item.kind === 'managed' ? '托管' : '外部'}
              </span>
            </div>
          );
        },
      },
      {
        id: 'region',
        header: '地区',
        accessorFn: (row) => row.region ?? row.countryCode ?? '',
        meta: { width: 120 },
        cell: ({ row }) => {
          const item = row.original;
          if (item.kind === 'external') {
            return <span className="text-[12px] text-[var(--np-text-muted)]">外部</span>;
          }
          if (!item.countryCode && !item.region) {
            return <span className="text-[12px] text-[var(--np-text-muted)]">—</span>;
          }
          return (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--np-text-secondary)]">
              {item.countryCode && /^[a-z]{2}$/.test(item.countryCode) && (
                <span className={`fi fi-${item.countryCode} rounded-[2px]`} aria-hidden="true" />
              )}
              <span className="truncate">{item.region || item.countryCode?.toUpperCase()}</span>
            </span>
          );
        },
      },
      {
        id: 'protocol',
        header: '协议',
        accessorFn: (row) => row.protocol,
        meta: { width: 110 },
        cell: ({ row }) => (
          <span className="inline-flex items-center rounded border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--np-text-primary)]">
            {row.original.protocol}
          </span>
        ),
      },
      {
        id: 'port',
        header: '端口',
        accessorFn: (row) => row.listenPort,
        meta: { align: 'right', width: 90 },
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-[var(--np-text-secondary)] tabular-nums">
            {row.original.listenPort}
          </span>
        ),
      },
      {
        id: 'status',
        header: '状态',
        accessorFn: (row) => (row.kind === 'managed' ? row.status : 'EXTERNAL'),
        meta: { width: 116 },
        cell: ({ row }) => {
          const item = row.original;
          return item.kind === 'managed' ? (
            <StatusTag status={item.status} enabled={item.enabled} />
          ) : (
            <StatusDotLabel tone="idle" label="外部" pill />
          );
        },
      },
    ];

    if (isTablet) {
      const keep = new Set(['name', 'protocol', 'status']);
      return base.filter((c) => keep.has(c.id ?? ''));
    }
    return base;
  }, [isTablet]);

  if (rows.length === 0) {
    return (
      <div className="py-4">
        <EmptyState title="暂无节点" />
      </div>
    );
  }

  if (isMobile) {
    return (
      <div className="flex flex-col gap-2">
        {rows.map((row) => (
          <div
            key={row.id}
            className="rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="truncate text-[13px] font-medium text-[var(--np-text-primary)]">{row.name}</span>
                <span
                  className={
                    row.kind === 'managed'
                      ? 'shrink-0 rounded bg-[var(--np-accent-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--np-accent)]'
                      : 'shrink-0 rounded border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--np-text-secondary)]'
                  }
                >
                  {row.kind === 'managed' ? '托管' : '外部'}
                </span>
              </div>
              <div className="shrink-0">
                {row.kind === 'managed' ? (
                  <StatusTag status={row.status} enabled={row.enabled} />
                ) : (
                  <StatusDotLabel tone="idle" label="外部" pill />
                )}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="inline-flex items-center rounded border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--np-text-primary)]">
                {row.protocol}
              </span>
              <span className="font-mono text-[var(--np-text-muted)] tabular-nums">:{row.listenPort}</span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <DataTable
      data={rows}
      columns={columns}
      getRowId={(r) => r.id}
      pageSize={rows.length > 10 ? 10 : 0}
      compact
      stickyRightCol={false}
      ariaLabel={`${sub.name} 节点列表`}
    />
  );
}

export default function SubscriptionsPage() {
  const confirm = useConfirm();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isViewer = user?.role === 'VIEWER';

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Subscription | null>(null);
  const [linkTarget, setLinkTarget] = useState<SubFormat[] | null>(null);
  const [shareManagerId, setShareManagerId] = useState<string | null>(null);

  const { isMobile } = useIsMobile();

  const { data: rawData, isLoading } = useQuery({
    queryKey: ['subscriptions'],
    queryFn: () => subscriptionsApi.list().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  // Detect response shape instead of relying on cached role
  // (role in Zustand may be stale if admin changed it after login)
  const isViewerResponse = rawData != null && !Array.isArray(rawData) && 'mine' in rawData;
  const viewerData = isViewerResponse ? (rawData as ViewerSubscriptionList) : undefined;
  const ownerData = !isViewerResponse ? (rawData as Subscription[] | undefined) : undefined;

  const deleteMutation = useMutation({
    mutationFn: (id: string) => subscriptionsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscriptions'] });
      toast.success('订阅已删除');
    },
    onError: () => toast.error('删除失败'),
  });

  const refreshTokenMutation = useMutation({
    mutationFn: (id: string) => subscriptionsApi.refreshToken(id),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['subscriptions'] });
      setLinkTarget(getFormats(res.data.token));
      toast.success('订阅链接已刷新，请重新导入');
    },
    onError: () => toast.error('刷新失败'),
  });

  function confirmRefreshToken(record: Subscription) {
    void confirm({
      title: '确认刷新订阅链接？',
      content: '旧链接将立即失效，所有使用旧链接的客户端需重新导入新链接才能正常使用。',
      confirmText: '确认刷新',
      cancelText: '取消',
      danger: true,
      onConfirm: () => refreshTokenMutation.mutateAsync(record.id),
    });
  }

  function confirmDelete(record: Subscription) {
    void confirm({
      title: '确认删除该订阅？',
      confirmText: '删除',
      cancelText: '取消',
      danger: true,
      onConfirm: () => deleteMutation.mutateAsync(record.id),
    });
  }

  function buildAccordionItems(subs: Subscription[], opts: { readonly?: boolean; useShareToken?: boolean }) {
    return subs.map((sub) => {
      const totalCount = sub.nodes.length + (sub.externalNodes?.length ?? 0);
      const shareCount = sub.shares?.length ?? 0;

      const overflowMenuItems: DropdownMenuItem[] = [
        ...(!isViewer
          ? [{ key: 'share', icon: <Share2 className="size-3.5" aria-hidden="true" />, label: '分享', onClick: () => setShareManagerId(sub.id) }]
          : []),
        ...(isMobile
          ? [{ key: 'edit', icon: <Pencil className="size-3.5" aria-hidden="true" />, label: '编辑', onClick: () => setEditTarget(sub) }]
          : []),
        {
          key: 'refresh',
          icon: <RefreshCw className="size-3.5" aria-hidden="true" />,
          label: '刷新链接',
          disabled: refreshTokenMutation.isPending,
          onClick: () => confirmRefreshToken(sub),
        },
        { type: 'divider' },
        { key: 'delete', icon: <Trash2 className="size-3.5" aria-hidden="true" />, label: '删除', danger: true, onClick: () => confirmDelete(sub) },
      ];

      const exportLinks = () => {
        const token = opts.useShareToken ? sub.shareToken : sub.token;
        if (!token) {
          toast.error('订阅凭证缺失，请刷新页面');
          return;
        }
        setLinkTarget(opts.useShareToken ? getShareFormats(token) : getFormats(token));
      };

      return {
        key: sub.id,
        label: (
          <div className="min-w-0 flex-1 py-0.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span
                className="truncate text-[14px] font-semibold text-[var(--np-text-primary)]"
                title={sub.name}
              >
                {sub.name}
              </span>
              {!opts.readonly && !isViewer && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2 py-0.5 text-[11px] font-normal text-[var(--np-text-secondary)] tabular-nums">
                  <Users size={11} aria-hidden="true" />
                  <span>已分享 {shareCount} 人</span>
                </span>
              )}
            </div>
            <SubscriptionMetaBar sub={sub} totalCount={totalCount} />
          </div>
        ),
        extra: (
          <div className="flex shrink-0 items-center gap-1.5 pr-3">
            {isMobile ? (
              <>
                <Button
                  size="iconSm"
                  variant="primary"
                  icon={<ExternalLink className="size-3.5" aria-hidden="true" />}
                  aria-label={`导出 ${sub.name} 的订阅链接`}
                  onClick={exportLinks}
                />
                {!opts.readonly && (
                  <DropdownMenu
                    items={overflowMenuItems}
                    trigger={
                      <Button
                        size="iconSm"
                        aria-label="更多操作"
                        icon={<MoreHorizontal className="size-4" aria-hidden="true" />}
                      />
                    }
                  />
                )}
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="primary"
                  icon={<ExternalLink className="size-3.5" aria-hidden="true" />}
                  aria-label={`导出 ${sub.name} 的订阅链接`}
                  onClick={exportLinks}
                >
                  导出链接
                </Button>
                {!opts.readonly && (
                  <>
                    <Button
                      size="sm"
                      icon={<Pencil className="size-3.5" aria-hidden="true" />}
                      onClick={() => setEditTarget(sub)}
                    >
                      编辑
                    </Button>
                    <DropdownMenu
                      items={overflowMenuItems}
                      trigger={
                        <Button
                          size="iconSm"
                          aria-label={`${sub.name} 更多操作`}
                          icon={<MoreHorizontal className="size-4" aria-hidden="true" />}
                        />
                      }
                    />
                  </>
                )}
              </>
            )}
          </div>
        ),
        children: <NodeTable sub={sub} />,
      };
    });
  }

  if (isLoading) {
    return <TableSkeleton rows={4} />;
  }

  // ── VIEWER view ─────────────────────────────────────────────────────────────
  if (isViewerResponse) {
    const mine = viewerData?.mine ?? [];
    const shared = viewerData?.shared ?? [];

    return (
      <>
        <PageHeader
          title="我的订阅"
          addLabel="新增订阅"
          onAdd={() => setCreateOpen(true)}
        />
        <div className="flex flex-col gap-6">
          {mine.length === 0 ? (
            <div className="rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] py-8">
              <EmptyState
                title="还没有订阅"
                description="创建订阅后可将一组节点打包成一个订阅链接，导入客户端即可使用"
                actionLabel="新增订阅"
                onAction={() => setCreateOpen(true)}
              />
            </div>
          ) : (
            <Accordion
              defaultValue={mine.map((s) => s.id)}
              items={buildAccordionItems(mine, { readonly: false })}
            />
          )}

          <div>
            <div className="mb-3 flex items-center gap-2 text-[12px] font-medium text-[var(--np-text-secondary)]">
              <span>共享订阅</span>
              <span className="h-px flex-1 bg-[var(--np-border-subtle)]" aria-hidden="true" />
            </div>
            {shared.length === 0 ? (
              <div className="rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] py-6">
                <EmptyState title="暂无分享给你的订阅" />
              </div>
            ) : (
              <Accordion
                defaultValue={shared.map((s) => s.id)}
                items={buildAccordionItems(shared, { readonly: true, useShareToken: true })}
              />
            )}
          </div>
        </div>

        <SubscriptionFormModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onSuccess={() => {
            setCreateOpen(false);
            qc.invalidateQueries({ queryKey: ['subscriptions'] });
          }}
        />
        <SubscriptionFormModal
          open={!!editTarget}
          subscription={editTarget}
          onClose={() => setEditTarget(null)}
          onSuccess={() => {
            setEditTarget(null);
            qc.invalidateQueries({ queryKey: ['subscriptions'] });
          }}
        />

        <Dialog open={!!linkTarget} onClose={() => setLinkTarget(null)} title="订阅链接" width={580}>
          {linkTarget && <LinkTabs formats={linkTarget} />}
        </Dialog>
      </>
    );
  }

  // ── ADMIN / OPERATOR view ────────────────────────────────────────────────────
  const subs = ownerData ?? [];

  return (
    <>
      <PageHeader
        title="订阅管理"
        addLabel="新增订阅"
        extra={
          <Link href="/usage" className={buttonVariants({ variant: 'default', size: 'md' })}>
            <Users className="size-3.5" aria-hidden="true" />
            <span>使用观测</span>
          </Link>
        }
        onAdd={() => setCreateOpen(true)}
      />
      {subs.length === 0 ? (
        <div className="rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] py-8">
          <EmptyState
            title="还没有订阅"
            description="创建订阅后可将一组节点打包成一个订阅链接，导入客户端即可使用"
            actionLabel="新增订阅"
            onAction={() => setCreateOpen(true)}
          />
        </div>
      ) : (
        <Accordion
          defaultValue={subs.map((s) => s.id)}
          items={buildAccordionItems(subs, { readonly: false })}
        />
      )}

      <SubscriptionFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSuccess={() => {
          setCreateOpen(false);
          qc.invalidateQueries({ queryKey: ['subscriptions'] });
        }}
      />
      <SubscriptionFormModal
        open={!!editTarget}
        subscription={editTarget}
        onClose={() => setEditTarget(null)}
        onSuccess={() => {
          setEditTarget(null);
          qc.invalidateQueries({ queryKey: ['subscriptions'] });
        }}
      />

      <Dialog
        open={!!shareManagerId}
        onClose={() => setShareManagerId(null)}
        title="分享订阅给用户"
        width={480}
      >
        {shareManagerId && (
          <>
            <p className="m-0 text-[13px] text-[var(--np-text-secondary)]">
              被分享的用户将获得专属链接，可导入到客户端使用。取消分享后专属链接立即失效。
            </p>
            <Divider />
            <SubscriptionShareManager subscriptionId={shareManagerId} />
          </>
        )}
      </Dialog>

      <Dialog open={!!linkTarget} onClose={() => setLinkTarget(null)} title="订阅链接" width={580}>
        {linkTarget && <LinkTabs formats={linkTarget} />}
      </Dialog>
    </>
  );
}

const FORMAT_DESCRIPTIONS: Record<string, string> = {
  clash: '原订阅地址不变。识别到 Meta/Mihomo 1.19.22+ 时自动包含 XHTTP CDN 节点；无法确认内核版本时保持兼容。客户端隐藏或自定义标识时，可使用下方 XHTTP 链接。旧 Clash 不支持 XHTTP。',
  xhttp: '用于已确认支持 XHTTP、但自动识别未生效的客户端。支持新版 Shadowrocket、Xray 和 Meta/Mihomo；不适用于旧 Clash 或 sing-box。原有 WS 服务仍保留；遇到兼容问题可换回对应客户端页中的兼容链接。纯 XHTTP 订阅在不支持的入口会明确拒绝，不会直连源站。',
  singbox: '适合 sing-box 原生客户端及 Hiddify，支持 TUIC 和 AnyTLS。sing-box 暂不支持 XHTTP，因此不会包含 XHTTP 节点。',
  v2ray: '原订阅地址不变。识别到 Shadowrocket 2.2.67+、v2rayN 7.3+、v2rayNG 1.9.24+ 或支持的 Xray 时，更新订阅即加入 XHTTP CDN 节点。未知版本保持兼容，可在确认客户端支持后使用下方 XHTTP 链接。保留已有 WS 节点；TUIC 不包含在此格式中。',
  homeproxy: '适合 OpenWrt 上的 HomeProxy，支持 TUIC 和 AnyTLS，并包含完整分流规则。sing-box 暂不支持 XHTTP，因此不会包含 XHTTP 节点。',
};

function LinkTabs({ formats }: { formats: SubFormat[] }) {
  const { isMobile } = useIsMobile();
  const [showQr, setShowQr] = useState(isMobile);

  const qrToggle = (value: string, caption?: string) => (
    <div className="text-center">
      <Button variant="link" size="sm" onClick={() => setShowQr((v) => !v)}>
        {showQr ? '收起二维码' : '显示二维码'}
      </Button>
      {showQr && (
        <div className="mt-2">
          <QrCard value={value} caption={caption} />
        </div>
      )}
    </div>
  );

  return (
    <Tabs
      defaultValue={isMobile ? 'v2ray' : 'clash'}
      items={formats.map((f) => ({
        key: f.key,
        label: f.label,
        children: f.key === 'hiddify' ? (
          <div className="flex w-full flex-col gap-4">
            <p className="m-0 text-[13px] leading-relaxed text-[var(--np-text-secondary)]">
              Hiddify 支持 iOS、Android、Windows、macOS 和 Linux。本入口使用 sing-box JSON，支持 TUIC 和 AnyTLS；sing-box 暂不支持 XHTTP，因此不会包含 XHTTP 节点。
            </p>
            <div className="text-center">
              <HiddifyImportButton url={f.url} />
            </div>
            {f.extra && <LinkBlock url={f.extra} label="订阅链接（手动添加时复制此链接）" />}
            {f.extra && (isMobile ? <QrCard value={f.extra} size={160} /> : qrToggle(f.extra))}
            <div className="text-center text-[12px] text-[var(--np-text-secondary)]">
              下载 Hiddify：
              <a
                href="https://hiddify.com"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--np-accent)] hover:underline"
              >
                hiddify.com
              </a>
            </div>
          </div>
        ) : f.key === 'homeproxy' ? (
          <HomeProxyTab url={f.url} />
        ) : (
          <div className="flex w-full flex-col gap-4">
            {FORMAT_DESCRIPTIONS[f.key] && (
              <p className="m-0 text-[13px] leading-relaxed text-[var(--np-text-secondary)]">
                {FORMAT_DESCRIPTIONS[f.key]}
              </p>
            )}
            <LinkBlock url={f.url} label={f.key === 'xhttp' ? 'Clash / OpenClash XHTTP 链接' : '订阅链接'} />
            {f.modern && f.compatible && (
              <Accordion
                items={[
                  {
                    key: 'compatibility',
                    label: '未看到新节点？手动指定与兼容回退',
                    children: (
                      <div className="flex w-full flex-col gap-3">
                        <LinkBlock url={f.modern} label="包含 XHTTP（已确认支持的客户端）" />
                        <LinkBlock url={f.compatible} label="兼容 / 回退链接（不含新 XHTTP CDN 节点）" />
                      </div>
                    ),
                  },
                ]}
              />
            )}
            {f.key === 'xhttp' && f.extra && <LinkBlock url={f.extra} label="Shadowrocket / Xray Base64 链接" />}
            {isMobile ? (
              <QrCard
                value={f.key === 'xhttp' && f.extra ? f.extra : f.url}
                size={160}
                caption={f.key === 'xhttp' ? '扫码导入 Shadowrocket / Xray' : undefined}
              />
            ) : (
              qrToggle(f.url, f.key === 'xhttp' ? '扫码导入 Clash / OpenClash' : undefined)
            )}
          </div>
        ),
      }))}
    />
  );
}

const HOMEPROXY_PLUGIN_URL = 'https://github.com/tripplemay/nextpanel/releases/latest/download/luci-app-nextpanel_all.ipk';

const HOMEPROXY_INSTALL_HIGHLIGHTS = [
  { icon: Download, title: '下载 .ipk', desc: '架构无关插件' },
  { icon: Upload, title: '上传安装', desc: 'LuCI 软件包页' },
  { icon: Link2, title: '填入 URL', desc: '定期自动刷新' },
] as const;

const HOMEPROXY_STEPS = [
  '从上方下载 .ipk 文件',
  '进入路由器 LuCI → 系统 → 软件包 → 上传软件包，安装 .ipk',
  '安装完成后进入 LuCI → 服务 → NextPanel，填入下方配置 URL',
  '设置刷新间隔（推荐 24 小时），保存并启用',
  '按插件内向导完成 HomeProxy 初次配置（透明代理模式、LAN 接口等）',
];

const HOMEPROXY_RULE_STAGES = [
  { key: 'ads', icon: ShieldBan, label: '广告屏蔽', tone: 'var(--np-status-error)' },
  { key: 'cn', icon: MapPin, label: '国内直连', tone: 'var(--np-status-online)' },
  { key: 'ai', icon: Sparkles, label: 'AI 服务代理', tone: 'var(--chart-4)' },
  { key: 'media', icon: Tv, label: '流媒体代理', tone: 'var(--np-accent)' },
  { key: 'fallback', icon: Globe, label: '其余走代理', tone: 'var(--np-text-secondary)' },
] as const;

function HomeProxyTab({ url }: { url: string }) {
  return (
    <div className="flex w-full flex-col gap-4">
      <p className="m-0 text-[13px] leading-relaxed text-[var(--np-text-secondary)]">
        {FORMAT_DESCRIPTIONS['homeproxy']}
      </p>

      {/* 3 步图标安装导览 */}
      <div className="grid grid-cols-3 gap-2">
        {HOMEPROXY_INSTALL_HIGHLIGHTS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex flex-col items-center gap-1 rounded-lg border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2 py-2.5 text-center"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--np-bg-surface-1)] text-[var(--np-accent)]">
                <Icon size={14} aria-hidden="true" />
              </span>
              <span className="text-[12px] font-medium text-[var(--np-text-primary)]">
                {idx + 1}. {item.title}
              </span>
              <span className="text-[11px] text-[var(--np-text-muted)]">{item.desc}</span>
            </div>
          );
        })}
      </div>

      {/* Download plugin */}
      <div>
        <span className="mb-2 block text-[13px] font-medium text-[var(--np-text-primary)]">
          第一步：下载路由器插件
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={HOMEPROXY_PLUGIN_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-[13px] font-medium text-white transition-[filter] duration-150 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]"
            style={{ background: 'var(--np-accent-solid-bg)' }}
          >
            <Download size={14} aria-hidden="true" />
            <span>下载 luci-app-nextpanel.ipk</span>
          </a>
          <span className="text-[12px] text-[var(--np-text-secondary)]">
            适用于 OpenWrt 21.02+ / immortalwrt 23.05+，架构无关
          </span>
        </div>
      </div>

      {/* Config URL */}
      <div>
        <span className="mb-2 block text-[13px] font-medium text-[var(--np-text-primary)]">
          第二步：在插件中填入配置 URL
        </span>
        <LinkBlock url={url} />
        <span className="mt-1.5 block text-[12px] text-[var(--np-text-secondary)]">
          包含完整分流规则，插件将自动定期拉取最新节点和规则
        </span>
      </div>

      {/* Setup guide */}
      <div>
        <span className="mb-2.5 block text-[13px] font-medium text-[var(--np-text-primary)]">
          安装步骤
        </span>
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {HOMEPROXY_STEPS.map((step, i) => (
            <li key={step} className="flex items-start gap-2.5">
              <span
                className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white tabular-nums"
                style={{ background: 'var(--np-accent-solid-bg)' }}
              >
                {i + 1}
              </span>
              <span className="text-[13px] leading-snug text-[var(--np-text-secondary)]">{step}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Visual routing rule flow */}
      <div className="rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] p-3.5">
        <span className="mb-2.5 block text-[13px] font-medium text-[var(--np-text-primary)]">
          内置分流规则
        </span>
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="list"
          aria-label="分流规则匹配顺序"
        >
          {HOMEPROXY_RULE_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            return (
              <div key={stage.key} role="listitem" className="inline-flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-2 py-1 text-[12px] font-medium text-[var(--np-text-primary)]">
                  <Icon size={13} style={{ color: stage.tone }} aria-hidden="true" />
                  <span>{stage.label}</span>
                </span>
                {idx < HOMEPROXY_RULE_STAGES.length - 1 && (
                  <ArrowRight size={12} className="text-[var(--np-text-muted)]" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>
        <span className="mt-2.5 block text-[12px] text-[var(--np-text-secondary)]">
          规则集每日自动更新（geosite-cn、geoip-cn、Netflix、YouTube 等）；AI 服务规则随订阅刷新更新
        </span>
      </div>
    </div>
  );
}
