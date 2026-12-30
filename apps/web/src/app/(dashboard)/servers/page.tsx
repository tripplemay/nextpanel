'use client';

import { useMemo, useRef, useState, useEffect, startTransition, ViewTransition } from 'react';
import dynamic from 'next/dynamic';
import { toast } from 'sonner';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpCircle,
  CheckCircle2,
  CloudDownload,
  FileText,
  Globe,
  Info,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { serversApi, agentApi, nodesApi } from '@/lib/api';
import ServerFormModal from '@/components/servers/ServerFormModal';
import AgentInstallDrawer from '@/components/servers/AgentInstallDrawer';
import AutoSetupDrawer from '@/components/servers/AutoSetupDrawer';
import ServerCard from '@/components/servers/ServerCard';
import ResourceLifecyclePanel from '@/components/servers/ResourceLifecyclePanel';
import PageHeader from '@/components/common/PageHeader';
import StatusTag from '@/components/common/StatusTag';
import EmptyState from '@/components/common/EmptyState';
import { TableSkeleton, CardGridSkeleton } from '@/components/common/skeletons';
import { DataTable, type DataTableColumnMeta } from '@/components/ui/data-table';
import { KpiNumber, LatencyBar, SplitBar } from '@/components/ui/atoms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, MultiSelect } from '@/components/ui/select';
import { Popover, Tooltip, DropdownMenu } from '@/components/ui/overlays';
import { Alert } from '@/components/ui/display';
import { useConfirm } from '@/components/ui/confirm';
import { formatRate, formatTimeAgo } from '@/lib/format';
import { statusColors, usageColor, heartbeatColor } from '@/theme/semantic';
import { useIsMobile } from '@/hooks/useIsMobile';
import { cn } from '@/lib/utils';
import type { Node, Server } from '@/types/api';

const ServerGeoMap = dynamic(() => import('@/components/servers/ServerGeoMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[380px] items-center justify-center rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[13px] text-[var(--np-text-muted)]">
      加载全球分布视图…
    </div>
  ),
});

type ViewMode = 'table' | 'card' | 'map';

function GfwShield({ gfwBlocked }: { gfwBlocked: boolean | null }) {
  if (gfwBlocked === false) {
    return (
      <Tooltip title="未被封锁">
        <ShieldCheck
          size={13}
          style={{ color: statusColors.success }}
          className="shrink-0"
          aria-label="未被封锁"
        />
      </Tooltip>
    );
  }
  if (gfwBlocked === true) {
    return (
      <Tooltip title="已被封锁">
        <ShieldAlert
          size={13}
          style={{ color: statusColors.error }}
          className="shrink-0"
          aria-label="已被封锁"
        />
      </Tooltip>
    );
  }
  return (
    <Tooltip title="GFW 未检测">
      <ShieldQuestion
        size={13}
        className="shrink-0 text-[var(--np-text-muted)]"
        aria-label="GFW 未检测"
      />
    </Tooltip>
  );
}

/** 单枚手动标签药丸：点击弹出重命名/删除 Popover（中性发丝边框，零彩虹噪音） */
function ManualTagPill({
  name,
  onRename,
  onDelete,
}: {
  name: string;
  onRename: (oldName: string, newName: string) => void;
  onDelete: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editValue, setEditValue] = useState(name);

  const handleRename = () => {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== name) {
      onRename(name, trimmed);
    }
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setEditValue(name);
        setOpen(next);
      }}
      title="编辑标签"
      side="bottom"
      content={
        <div className="flex w-[184px] flex-col gap-2" onClick={(e) => e.stopPropagation()}>
          <Input
            className="h-7 text-[12px]"
            aria-label={`重命名标签 ${name}`}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRename();
            }}
            autoFocus
          />
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="primary" icon={<Pencil size={12} />} onClick={handleRename}>
              改名
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 size={12} />}
              onClick={() => {
                onDelete(name);
                setOpen(false);
              }}
            >
              删除
            </Button>
          </div>
        </div>
      }
    >
      <button
        type="button"
        aria-label={`编辑标签 ${name}`}
        onClick={(e) => e.stopPropagation()}
        className="max-w-[76px] cursor-pointer truncate rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11.5px] leading-tight text-[var(--np-text-secondary)] transition-colors hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)]"
      >
        {name}
      </button>
    </Popover>
  );
}

/** 紧凑服务器标签列（2 + '+N'）：保留内联改名/删除手动标签，自动标签只读 */
function CompactServerTags({
  tags,
  autoTags,
  onRename,
  onDelete,
}: {
  tags: string[];
  autoTags: string[];
  onRename: (oldName: string, newName: string) => void;
  onDelete: (name: string) => void;
}) {
  const entries = [
    ...tags.map((name) => ({ key: `m:${name}`, name, isAuto: false })),
    ...autoTags.map((name) => ({ key: `a:${name}`, name, isAuto: true })),
  ];
  if (entries.length === 0) return <span className="text-[var(--np-text-muted)]">—</span>;

  const renderEntry = (entry: { key: string; name: string; isAuto: boolean }) =>
    entry.isAuto ? (
      <Tooltip key={entry.key} title="自动标签，由 IP 检测结果生成">
        <span className="inline-flex max-w-[76px] items-center gap-0.5 truncate rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11.5px] italic leading-tight text-[var(--np-text-muted)]">
          <Unlock size={10} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{entry.name}</span>
        </span>
      </Tooltip>
    ) : (
      <ManualTagPill
        key={entry.key}
        name={entry.name}
        onRename={onRename}
        onDelete={onDelete}
      />
    );

  const visible = entries.slice(0, 2);
  const overflow = entries.slice(2);

  return (
    <div className="flex max-w-[118px] flex-wrap items-center gap-1">
      {visible.map(renderEntry)}
      {overflow.length > 0 && (
        <Popover
          title={`其余标签（${overflow.length}）`}
          side="bottom"
          content={
            <div className="flex max-w-[240px] flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
              {overflow.map(renderEntry)}
            </div>
          }
        >
          <button
            type="button"
            aria-label={`查看其余 ${overflow.length} 个标签`}
            onClick={(e) => e.stopPropagation()}
            className="cursor-pointer rounded border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1 py-0.5 font-mono text-[11.5px] leading-tight text-[var(--np-text-muted)] transition-colors hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)]"
          >
            +{overflow.length}
          </button>
        </Popover>
      )}
    </div>
  );
}

/** 紧凑 3 轨资源微条（CPU / 内存 / 磁盘） */
function ResourceMiniBars({ server }: { server: Server }) {
  if (server.cpuUsage == null && server.memUsage == null && server.diskUsage == null) {
    return <span className="text-[var(--np-text-muted)]">—</span>;
  }
  const rows = [
    { key: 'C', val: server.cpuUsage },
    { key: 'M', val: server.memUsage },
    { key: 'D', val: server.diskUsage },
  ];
  return (
    <div className="flex w-[104px] flex-col gap-1">
      {rows.map(({ key, val }) => (
        <div key={key} className="flex items-center gap-1.5 text-[11.5px] leading-none">
          <span className="w-3 shrink-0 font-mono text-[var(--np-text-muted)]">{key}</span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--np-bg-surface-2)]">
            {val != null && (
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(4, Math.min(100, val))}%`, background: usageColor(val) }}
              />
            )}
          </div>
          <span className="w-7 shrink-0 text-right font-mono tabular-nums text-[var(--np-text-secondary)]">
            {val != null ? `${Math.round(val)}%` : '—'}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function ServersPage() {
  const confirm = useConfirm();
  const qc = useQueryClient();
  const router = useRouter();
  const { isMobile } = useIsMobile();
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Server | null>(null);
  const [installTarget, setInstallTarget] = useState<Server | null>(null);
  const [autoSetupTarget, setAutoSetupTarget] = useState<{ server: Server; templateIds: string[] } | null>(null);

  // 视图模式（表格 / 卡片 / 地图）
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('servers_view_mode') as ViewMode | null;
      if (saved === 'table' || saved === 'card' || saved === 'map') return saved;
      return window.innerWidth < 768 ? 'card' : 'table';
    }
    return 'table';
  });

  const switchView = (mode: ViewMode) => {
    localStorage.setItem('servers_view_mode', mode);
    startTransition(() => {
      setViewMode(mode);
    });
  };

  // 批量选择
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [bulkTestingIds, setBulkTestingIds] = useState<Set<string>>(new Set());
  const [upgradingIds, setUpgradingIds] = useState<Set<string>>(new Set());

  // 筛选状态
  const [searchInput, setSearchInput] = useState('');
  const [searchText, setSearchText] = useState('');
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [tagsFilter, setTagsFilter] = useState<string[]>([]);
  const [regionFilter, setRegionFilter] = useState<string | undefined>(undefined);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['servers'],
    queryFn: () => serversApi.list().then((r) => r.data as Server[]),
    refetchInterval: 30_000,
  });

  const { data: latestAgent } = useQuery({
    queryKey: ['agent-latest-version'],
    queryFn: () => agentApi.latestVersion().then((r) => r.data),
    staleTime: 60 * 60 * 1000,
  });

  // 仅在地图视图按需加载节点以绘制链式弧线
  const { data: mapNodes = [] } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => nodesApi.list().then((r) => r.data as Node[]),
    enabled: viewMode === 'map',
    staleTime: 30_000,
  });

  const updateTagsMutation = useMutation({
    mutationFn: ({ id, tags }: { id: string; tags: string[] }) => serversApi.update(id, { tags }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['servers'] }),
    onError: () => toast.error('标签更新失败'),
  });

  const agentUpdateMutation = useMutation({
    mutationFn: (id: string) => agentApi.update(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['servers'] });
      toast.success('更新指令已下发，Agent 将在下次心跳时开始更新');
    },
    onError: () => toast.error('下发更新指令失败'),
    onSettled: (_data, _err, id) => {
      setUpgradingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    },
  });

  const agentUpdateBatchMutation = useMutation({
    mutationFn: (ids: string[]) => agentApi.updateBatch(ids),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['servers'] });
      toast.success(`已向 ${res.data.count} 台服务器下发更新指令`);
    },
    onError: () => toast.error('批量下发更新指令失败'),
  });

  // Auto-open AgentInstallDrawer when navigated here with ?install=<id>
  useEffect(() => {
    if (!data) return;
    const installId = new URLSearchParams(window.location.search).get('install');
    if (!installId) return;
    const server = data.find((s) => s.id === installId);
    if (server) {
      setInstallTarget(server);
      router.replace('/servers');
    }
  }, [data, router]);

  useEffect(() => {
    if (isError) void toast.error('加载服务器失败');
  }, [isError]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => serversApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['servers'] });
      toast.info('正在清理服务器，请稍候...');
    },
    onError: () => toast.error('删除失败'),
  });

  const forceDeleteMutation = useMutation({
    mutationFn: (id: string) => serversApi.delete(id, true),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['servers'] });
      qc.invalidateQueries({ queryKey: ['resource-lifecycle'] });
      toast.success('服务器已移出列表，远程清理任务将继续重试');
    },
    onError: () => toast.error('强制删除失败'),
  });

  const [testingSshId, setTestingSshId] = useState<string | null>(null);
  const testSshMutation = useMutation({
    mutationFn: (id: string) => {
      setTestingSshId(id);
      return serversApi.testSsh(id);
    },
    onSuccess: (res) => {
      if (res.data.success) toast.success('SSH 连接成功');
      else toast.error(`SSH 连接失败: ${res.data.message}`);
    },
    onSettled: () => setTestingSshId(null),
  });

  const handleAddServer = () => {
    setEditTarget(null);
    setModalOpen(true);
  };

  const handleDelete = (record: Server) =>
    void confirm({
      title: '确认删除该服务器？',
      content: `将删除「${record.name}」及其所有节点，此操作不可撤销。`,
      confirmText: '删除',
      danger: true,
      onConfirm: () => deleteMutation.mutateAsync(record.id),
    });

  const handleForceDelete = (record: Server) => {
    let failures: { nodeName: string; error: string }[] = record.deleteError
      ? [{ nodeName: '资源核对', error: record.deleteError }]
      : [];
    if (record.deleteError) {
      try {
        const parsed: unknown = JSON.parse(record.deleteError);
        if (Array.isArray(parsed) && parsed.every((f) => f && typeof f.nodeName === 'string' && typeof f.error === 'string')) {
          failures = parsed;
        }
      } catch { /* New cleanup errors are plain text; older versions stored arrays. */ }
    }
    void confirm({
      title: '移出列表并保留清理任务？',
      content: (
        <div>
          <p className="m-0">仍有资源尚未确认清理完成，远程服务可能仍在运行：</p>
          <ul className="my-2 pl-4">
            {failures.map((f) => (
              <li key={f.nodeName} className="text-[12px]" style={{ color: statusColors.error }}>
                <strong>{f.nodeName}</strong>：{f.error}
              </li>
            ))}
          </ul>
          <p className="m-0 mb-1.5">服务器将立即移出正常列表。清理任务及必要的加密连接信息会保留；入口、出口和 DNS 分别重试，完成后再最终删除。</p>
          <p className="m-0">归属不明或配置已改变的服务不会自动停止，可在“部署资源核对”中查看原因。</p>
        </div>
      ),
      confirmText: '移出并继续清理',
      danger: true,
      onConfirm: () => forceDeleteMutation.mutateAsync(record.id),
    });
  };

  const handleEdit = (record: Server) => {
    setEditTarget(record);
    setModalOpen(true);
  };

  const handleBulkDelete = () => {
    void confirm({
      title: `确认删除 ${selectedRowKeys.length} 台服务器？`,
      content: '将异步清理节点并删除记录，此操作不可撤销。',
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        await Promise.allSettled(selectedRowKeys.map((id) => serversApi.delete(id)));
        qc.invalidateQueries({ queryKey: ['servers'] });
        setSelectedRowKeys([]);
        toast.info('正在清理服务器，请稍候...');
      },
    });
  };

  const handleBulkTestSsh = async () => {
    const ids = [...selectedRowKeys];
    setBulkTestingIds(new Set(ids));
    const results = await Promise.allSettled(ids.map((id) => serversApi.testSsh(id)));
    setBulkTestingIds(new Set());
    const succeeded = results.filter(
      (r) => r.status === 'fulfilled' && r.value.data.success,
    ).length;
    toast.info(`SSH 测试完成：${succeeded} 台成功，${ids.length - succeeded} 台失败`);
  };

  const allTags = useMemo(() => {
    const set = new Set<string>();
    data?.forEach((s) => {
      s.tags.forEach((t) => set.add(t));
      s.autoTags?.forEach((t) => set.add(t));
    });
    return [...set].sort();
  }, [data]);

  const allRegions = useMemo(() => {
    const set = new Set<string>();
    data?.forEach((s) => {
      if (s.region) set.add(s.region);
    });
    return [...set].sort();
  }, [data]);

  const filteredData = useMemo(() => {
    if (!data) return [];
    return data.filter((s) => {
      const q = searchText.toLowerCase();
      const matchSearch = !q || s.name.toLowerCase().includes(q) || s.ip.includes(q);
      const matchStatus = !statusFilter || s.status === statusFilter;
      const allServerTags = [...s.tags, ...(s.autoTags ?? [])];
      const matchTags = tagsFilter.length === 0 || tagsFilter.every((t) => allServerTags.includes(t));
      const matchRegion = !regionFilter || s.region === regionFilter;
      return matchSearch && matchStatus && matchTags && matchRegion;
    });
  }, [data, searchText, statusFilter, tagsFilter, regionFilter]);

  const hasActiveFilter = Boolean(searchText || statusFilter || tagsFilter.length > 0 || regionFilter);

  const upgradableIds = useMemo(() => {
    if (!data || !latestAgent?.version) return [];
    return data
      .filter((s) => s.agentVersion && s.agentVersion !== latestAgent.version && !s.pendingAgentUpdate)
      .map((s) => s.id);
  }, [data, latestAgent]);

  const kpi = useMemo(() => {
    const list = data ?? [];
    const total = list.length;
    const online = list.filter((s) => s.status === 'ONLINE').length;
    const offline = list.filter((s) => s.status === 'OFFLINE' || s.status === 'ERROR').length;
    const other = Math.max(0, total - online - offline);
    const gfwClear = list.filter((s) => s.ipCheck?.gfwBlocked === false).length;
    const gfwBlocked = list.filter((s) => s.ipCheck?.gfwBlocked === true).length;
    const gfwUntested = Math.max(0, total - gfwClear - gfwBlocked);
    const agentInstalled = list.filter((s) => !!s.agentVersion).length;
    const totalOut = list.reduce((sum, s) => sum + (s.networkOut ?? 0), 0);
    const totalIn = list.reduce((sum, s) => sum + (s.networkIn ?? 0), 0);
    return { total, online, offline, other, gfwClear, gfwBlocked, gfwUntested, agentInstalled, totalOut, totalIn };
  }, [data]);

  const mapArcs = useMemo(
    () =>
      mapNodes
        .filter((n) => !!n.exitServerId)
        .map((n) => ({
          fromServerId: n.serverId,
          toServerId: n.exitServerId!,
          label: n.name,
          healthy: n.status === 'RUNNING' || n.status === 'ONLINE',
        })),
    [mapNodes],
  );

  const handleBulkAgentUpdate = () => {
    void confirm({
      title: `确认升级 ${upgradableIds.length} 台服务器的 Agent？`,
      content: `将从 当前版本 升级到 v${latestAgent?.version}，升级在后台完成，无需 SSH 窗口。`,
      confirmText: '确认升级',
      onConfirm: () => agentUpdateBatchMutation.mutateAsync(upgradableIds),
    });
  };

  // 总列宽控制在 ~970px，1440×900 展开侧栏（1122px 内容区）下操作列 100% 可见、0 溢出
  const columns: ColumnDef<Server, unknown>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      header: '名称',
      meta: { width: 190, minWidth: 168 } satisfies DataTableColumnMeta,
      cell: ({ row }) => {
        const record = row.original;
        return (
          <div className="flex max-w-[184px] flex-col gap-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              {record.countryCode && (
                <span
                  className={`fi fi-${record.countryCode.toLowerCase()} fis h-4 w-4 shrink-0 rounded-full`}
                  aria-hidden="true"
                />
              )}
              <Tooltip title={record.region ? `${record.name} · ${record.region}` : record.name}>
                <button
                  type="button"
                  onClick={() => router.push(`/servers/${record.id}`)}
                  className="min-w-0 cursor-pointer truncate text-left font-medium text-[var(--np-accent)] hover:underline"
                >
                  {record.name}
                </button>
              </Tooltip>
              {record.notes && (
                <Tooltip title={record.notes}>
                  <FileText size={12} className="shrink-0 text-[var(--np-text-muted)]" />
                </Tooltip>
              )}
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-mono text-[11.5px] tabular-nums text-[var(--np-text-muted)]">
                {record.ip}
              </span>
              <GfwShield gfwBlocked={record.ipCheck?.gfwBlocked ?? null} />
            </div>
          </div>
        );
      },
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: '状态',
      meta: { width: 132 } satisfies DataTableColumnMeta,
      cell: ({ row }) => {
        const record = row.original;
        return (
          <div className="flex flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-1">
              <StatusTag status={record.status} />
              {record.credentialsDestroyed && (
                <span className="rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-heat-timeout)] px-1.5 py-0 text-[11.5px] text-[var(--np-text-primary)]">
                  凭证已销毁
                </span>
              )}
            </div>
            <span
              className="text-[11.5px] tabular-nums"
              style={{ color: heartbeatColor(record.lastSeenAt) }}
            >
              {formatTimeAgo(record.lastSeenAt, '从未连接')}
            </span>
          </div>
        );
      },
    },
    {
      id: 'resources',
      header: '资源',
      enableSorting: false,
      meta: { width: 118 } satisfies DataTableColumnMeta,
      cell: ({ row }) => <ResourceMiniBars server={row.original} />,
    },
    {
      id: 'network',
      header: '网络',
      enableSorting: false,
      meta: { width: 108, align: 'right' } satisfies DataTableColumnMeta,
      cell: ({ row }) => {
        const record = row.original;
        return (
          <div className="flex flex-col items-end gap-0.5 whitespace-nowrap font-mono text-[11.5px] leading-tight tabular-nums">
            <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[var(--np-text-primary)]">
              <ArrowUp size={11} className="shrink-0" style={{ color: 'var(--chart-2)' }} aria-label="上传" />
              {formatRate(record.networkOut)}
            </span>
            <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[var(--np-text-secondary)]">
              <ArrowDown size={11} className="shrink-0" style={{ color: 'var(--chart-1)' }} aria-label="下载" />
              {formatRate(record.networkIn)}
            </span>
          </div>
        );
      },
    },
    {
      id: 'pingMs',
      accessorKey: 'pingMs',
      header: '延迟',
      meta: { width: 122, align: 'right' } satisfies DataTableColumnMeta,
      cell: ({ row }) => <LatencyBar ms={row.original.pingMs} maxMs={250} className="whitespace-nowrap" />,
    },
    {
      id: 'tags',
      header: '标签',
      enableSorting: false,
      meta: { width: 124 } satisfies DataTableColumnMeta,
      cell: ({ row }) => {
        const record = row.original;
        return (
          <CompactServerTags
            tags={record.tags}
            autoTags={record.autoTags ?? []}
            onRename={(oldName, newName) => {
              const newTags = record.tags.map((t) => (t === oldName ? newName : t));
              updateTagsMutation.mutate({ id: record.id, tags: newTags });
            }}
            onDelete={(name) => {
              const newTags = record.tags.filter((t) => t !== name);
              updateTagsMutation.mutate({ id: record.id, tags: newTags });
            }}
          />
        );
      },
    },
    {
      id: 'agent',
      accessorKey: 'agentVersion',
      header: 'Agent',
      meta: { width: 88 } satisfies DataTableColumnMeta,
      cell: ({ row }) => {
        const record = row.original;
        if (!record.agentVersion) return <span className="text-[var(--np-text-muted)]">—</span>;
        const isOutdated = latestAgent?.version && record.agentVersion !== latestAgent.version;
        if (record.pendingAgentUpdate) {
          return (
            <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--np-accent)]">
              <RefreshCw size={11} className="animate-spin" aria-hidden="true" />
              更新中
            </span>
          );
        }
        return (
          <div className="flex items-center gap-1 font-mono text-[12px] tabular-nums">
            <span
              style={{
                color: isOutdated ? 'var(--np-status-warn)' : 'var(--np-text-secondary)',
              }}
            >
              v{record.agentVersion}
            </span>
            {isOutdated && latestAgent && (
              <Tooltip title={`升级到 v${latestAgent.version}`}>
                <Button
                  variant="link"
                  size="xs"
                  aria-label={`升级 ${record.name} 的 Agent`}
                  icon={<ArrowUpCircle size={13} />}
                  loading={upgradingIds.has(record.id)}
                  onClick={() => {
                    setUpgradingIds((prev) => new Set([...prev, record.id]));
                    agentUpdateMutation.mutate(record.id);
                  }}
                />
              </Tooltip>
            )}
          </div>
        );
      },
    },
    {
      id: 'actions',
      header: '操作',
      enableSorting: false,
      meta: { width: 118, align: 'right', sticky: 'right' } satisfies DataTableColumnMeta,
      cell: ({ row }) => {
        const record = row.original;
        if (record.status === 'DELETING') {
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button size="sm" onClick={() => handleForceDelete(record)}>
                移出列表
              </Button>
            </div>
          );
        }
        if (record.status === 'ERROR' && record.deleteError) {
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button size="sm" variant="dangerOutline" onClick={() => handleDelete(record)}>
                重试删除
              </Button>
              <Button size="sm" onClick={() => handleForceDelete(record)}>
                强制删除
              </Button>
            </div>
          );
        }
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              size="sm"
              icon={<Pencil size={12} />}
              onClick={() => handleEdit(record)}
            >
              编辑
            </Button>
            <DropdownMenu
              trigger={
                <Button
                  size="iconSm"
                  aria-label={`更多操作 ${record.name}`}
                  icon={<MoreHorizontal size={14} />}
                />
              }
              items={[
                {
                  key: 'ssh',
                  icon: <CheckCircle2 size={13} />,
                  label: testingSshId === record.id ? '测试中...' : '测试 SSH',
                  disabled: testingSshId === record.id,
                  onClick: () => testSshMutation.mutate(record.id),
                },
                {
                  key: 'install',
                  icon: <CloudDownload size={13} />,
                  label: '安装 / 更新 Agent',
                  onClick: () => setInstallTarget(record),
                },
                { type: 'divider' },
                {
                  key: 'delete',
                  icon: <Trash2 size={13} />,
                  label: '删除',
                  danger: true,
                  onClick: () => handleDelete(record),
                },
              ]}
            />
          </div>
        );
      },
    },
  ];

  const viewOptions: { value: ViewMode; label: string; icon: React.ReactNode }[] = [
    { value: 'table', label: '表格视图', icon: <List size={14} aria-hidden="true" /> },
    { value: 'card', label: '卡片视图', icon: <LayoutGrid size={14} aria-hidden="true" /> },
    { value: 'map', label: '地图视图', icon: <Globe size={14} aria-hidden="true" /> },
  ];

  return (
    <>
      <PageHeader
        title="服务器管理"
        addLabel="新增服务器"
        onAdd={handleAddServer}
      />

      <ResourceLifecyclePanel servers={data ?? []} />

      {/* 4 格对称 KPI Bento 汇总条 */}
      {!isLoading && data && data.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div
            className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3.5"
            style={{ boxShadow: 'var(--np-shadow-card)' }}
          >
            <span className="text-[12px] text-[var(--np-text-secondary)]">在线服务器</span>
            <div className="flex items-baseline gap-1.5 font-mono text-[22px] font-semibold leading-none tabular-nums text-[var(--np-text-primary)]">
              <KpiNumber value={kpi.online} />
              <span className="text-[13px] font-normal text-[var(--np-text-muted)]">
                / {kpi.total}
              </span>
            </div>
            <SplitBar
              height={4}
              ariaLabel="服务器状态分布"
              segments={[
                { key: 'online', value: kpi.online, color: 'var(--np-status-online)', label: '在线' },
                { key: 'offline', value: kpi.offline, color: 'var(--np-status-error)', label: '离线/异常' },
                { key: 'other', value: kpi.other, color: 'var(--np-status-warn)', label: '其他' },
              ]}
              total={kpi.total}
            />
          </div>

          <div
            className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3.5"
            style={{ boxShadow: 'var(--np-shadow-card)' }}
          >
            <span className="text-[12px] text-[var(--np-text-secondary)]">GFW 连通状态</span>
            <div className="flex items-baseline gap-1.5 font-mono text-[22px] font-semibold leading-none tabular-nums text-[var(--np-text-primary)]">
              <KpiNumber value={kpi.gfwClear} />
              <span className="text-[13px] font-normal text-[var(--np-text-muted)]">
                {kpi.gfwBlocked > 0 ? `正常 · ${kpi.gfwBlocked} 封锁` : '未封锁'}
              </span>
            </div>
            <SplitBar
              height={4}
              ariaLabel="GFW 状态分布"
              segments={[
                { key: 'clear', value: kpi.gfwClear, color: 'var(--np-status-online)', label: '未封锁' },
                { key: 'blocked', value: kpi.gfwBlocked, color: 'var(--np-status-error)', label: '已封锁' },
                { key: 'untested', value: kpi.gfwUntested, color: 'var(--np-status-idle)', label: '未检测' },
              ]}
              total={kpi.total}
            />
          </div>

          <div
            className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3.5"
            style={{ boxShadow: 'var(--np-shadow-card)' }}
          >
            <span className="text-[12px] text-[var(--np-text-secondary)]">Agent 覆盖</span>
            <div className="flex items-baseline gap-1.5 font-mono text-[22px] font-semibold leading-none tabular-nums text-[var(--np-text-primary)]">
              <KpiNumber value={kpi.agentInstalled} />
              <span className="text-[13px] font-normal text-[var(--np-text-muted)]">
                / {kpi.total}
              </span>
            </div>
            <span className="text-[11.5px] text-[var(--np-text-muted)]">
              {upgradableIds.length > 0 ? `${upgradableIds.length} 台可升级` : '均已安装或最新'}
            </span>
          </div>

          <div
            className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3.5"
            style={{ boxShadow: 'var(--np-shadow-card)' }}
          >
            <span className="text-[12px] text-[var(--np-text-secondary)]">合计实时吞吐</span>
            <div className="flex flex-col gap-0.5 font-mono text-[13px] font-medium leading-tight tabular-nums text-[var(--np-text-primary)]">
              <span className="inline-flex items-center gap-1">
                <ArrowUp size={12} style={{ color: 'var(--chart-2)' }} aria-label="上行" />
                {formatRate(kpi.totalOut)}
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--np-text-secondary)]">
                <ArrowDown size={12} style={{ color: 'var(--chart-1)' }} aria-label="下行" />
                {formatRate(kpi.totalIn)}
              </span>
            </div>
            <span className="text-[11.5px] text-[var(--np-text-muted)]">所有纳管服务器当前瞬时值</span>
          </div>
        </div>
      )}

      {/* 筛选工具条（直铺画布，消除多余套娃边框） */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          placeholder="搜索名称或 IP"
          aria-label="搜索服务器"
          prefix={<Search size={14} aria-hidden="true" />}
          allowClear
          value={searchInput}
          wrapperClassName={isMobile ? 'w-full' : 'w-[210px]'}
          onChange={(e) => {
            const value = e.target.value;
            setSearchInput(value);
            if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
            searchTimerRef.current = setTimeout(() => setSearchText(value), 300);
          }}
          onClear={() => {
            if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
            setSearchInput('');
            setSearchText('');
          }}
        />
        <Select
          ariaLabel="状态筛选"
          placeholder="状态"
          allowClear
          value={statusFilter}
          className={isMobile ? 'w-[calc(50%-4px)]' : 'w-[116px]'}
          onValueChange={setStatusFilter}
          options={[
            { value: 'ONLINE', label: '在线' },
            { value: 'OFFLINE', label: '离线' },
            { value: 'UNKNOWN', label: '未知' },
            { value: 'ERROR', label: '异常' },
          ]}
        />
        <MultiSelect
          ariaLabel="标签筛选"
          placeholder="标签筛选"
          value={tagsFilter}
          onValueChange={setTagsFilter}
          className={isMobile ? 'w-full' : 'w-[180px]'}
          options={allTags.map((t) => ({ value: t, label: t }))}
        />
        <Select
          ariaLabel="区域筛选"
          placeholder="区域"
          allowClear
          value={regionFilter}
          className={isMobile ? 'w-[calc(50%-4px)]' : 'w-[116px]'}
          onValueChange={setRegionFilter}
          options={allRegions.map((r) => ({ value: r, label: r }))}
        />

        {/* 视图切换：表格 / 卡片 / 地图 */}
        <div
          role="group"
          aria-label="切换视图模式"
          className={cn(
            'inline-flex items-center rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-0.5',
            !isMobile && 'ml-auto',
          )}
        >
          {viewOptions.map((opt) => {
            const active = viewMode === opt.value;
            return (
              <Tooltip key={opt.value} title={opt.label}>
                <button
                  type="button"
                  aria-label={opt.label}
                  aria-pressed={active}
                  onClick={() => switchView(opt.value)}
                  className={cn(
                    'inline-flex h-7 w-8 cursor-pointer items-center justify-center rounded transition-colors',
                    active
                      ? 'bg-[var(--np-accent-subtle)] text-[var(--np-accent)]'
                      : 'text-[var(--np-text-secondary)] hover:text-[var(--np-text-primary)]',
                  )}
                >
                  {opt.icon}
                </button>
              </Tooltip>
            );
          })}
        </div>
      </div>

      {/* 批量操作栏 */}
      {selectedRowKeys.length > 0 && (
        <Alert variant="info" showIcon={false} className="mb-3">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--np-text-primary)]">
            <span>已选 {selectedRowKeys.length} 台服务器</span>
            <Button
              size="sm"
              icon={<CheckCircle2 size={13} />}
              loading={bulkTestingIds.size > 0}
              onClick={handleBulkTestSsh}
            >
              批量测试 SSH
            </Button>
            <Button
              size="sm"
              variant="dangerOutline"
              icon={<Trash2 size={13} />}
              onClick={handleBulkDelete}
            >
              批量删除
            </Button>
            <Button size="sm" onClick={() => setSelectedRowKeys([])}>
              取消选择
            </Button>
          </div>
        </Alert>
      )}

      {/* Agent 可升级提示 */}
      {upgradableIds.length > 0 && (
        <Alert variant="warning" showIcon={false} className="mb-3">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--np-text-primary)]">
            <span className="inline-flex items-center gap-1.5">
              <ArrowUpCircle size={14} style={{ color: statusColors.warning }} />
              {upgradableIds.length} 台服务器的 Agent 可升级到 v{latestAgent?.version}
            </span>
            <Popover
              title={`v${latestAgent?.version} 更新内容`}
              content={
                <div className="max-w-[360px] whitespace-pre-wrap text-[12px]">
                  {latestAgent?.releaseNotes || '暂无更新说明'}
                </div>
              }
            >
              <Button size="sm" icon={<Info size={13} />}>
                查看更新内容
              </Button>
            </Popover>
            <Button
              size="sm"
              icon={<RefreshCw size={13} />}
              loading={agentUpdateBatchMutation.isPending}
              onClick={handleBulkAgentUpdate}
            >
              一键升级全部
            </Button>
          </div>
        </Alert>
      )}

      {/* 内容区：骨架屏 / 错误 / 空状态 / 表格 / 卡片 / 地图 */}
      {isLoading ? (
        viewMode === 'card' ? <CardGridSkeleton /> : <TableSkeleton />
      ) : isError ? (
        <EmptyState
          title="加载失败"
          description="无法获取服务器列表，请检查网络连接后重试"
          actionLabel="重新加载"
          onAction={() => refetch()}
        />
      ) : filteredData.length === 0 ? (
        <EmptyState
          title={hasActiveFilter ? '没有匹配的服务器' : '还没有服务器'}
          description={hasActiveFilter ? '试试调整搜索关键词或筛选条件' : '添加第一台服务器，开始部署和管理你的节点'}
          actionLabel={hasActiveFilter ? undefined : '新增服务器'}
          onAction={hasActiveFilter ? undefined : handleAddServer}
        />
      ) : (
        <ViewTransition key={viewMode} enter="np-vt-view" exit="np-vt-view" default="none">
          <div className="min-w-0">
            {viewMode === 'table' ? (
              <DataTable<Server>
                data={filteredData}
                columns={columns}
                getRowId={(s) => s.id}
                pageSize={10}
                enableSorting
                ariaLabel="服务器列表"
                rowSelection={{
                  selectedIds: selectedRowKeys,
                  onChange: setSelectedRowKeys,
                }}
              />
            ) : viewMode === 'card' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredData.map((server) => (
                  <ServerCard
                    key={server.id}
                    server={server}
                    testingSsh={testingSshId === server.id || bulkTestingIds.has(server.id)}
                    onEdit={handleEdit}
                    onInstall={setInstallTarget}
                    onDelete={handleDelete}
                    onForceDelete={handleForceDelete}
                    onTestSsh={(s) => testSshMutation.mutate(s.id)}
                  />
                ))}
              </div>
            ) : (
              <ServerGeoMap
                servers={filteredData}
                arcs={mapArcs}
                onSelectServer={(s) => router.push(`/servers/${s.id}`)}
              />
            )}
          </div>
        </ViewTransition>
      )}

      <ServerFormModal
        open={modalOpen}
        initialValues={editTarget as Record<string, unknown> | null}
        onClose={() => setModalOpen(false)}
        onSuccess={(server, templateIds) => {
          setModalOpen(false);
          qc.invalidateQueries({ queryKey: ['servers'] });
          if (!editTarget && server) {
            if (templateIds && templateIds.length > 0) {
              setAutoSetupTarget({ server: server as Server, templateIds });
            } else {
              setInstallTarget(server as Server);
            }
          }
        }}
      />

      {installTarget && (
        <AgentInstallDrawer
          open={!!installTarget}
          serverId={installTarget.id}
          serverName={installTarget.name}
          onClose={() => setInstallTarget(null)}
        />
      )}

      {autoSetupTarget && (
        <AutoSetupDrawer
          open={!!autoSetupTarget}
          serverId={autoSetupTarget.server.id}
          serverName={autoSetupTarget.server.name}
          templateIds={autoSetupTarget.templateIds}
          onClose={() => {
            setAutoSetupTarget(null);
            qc.invalidateQueries({ queryKey: ['servers'] });
          }}
        />
      )}
    </>
  );
}
