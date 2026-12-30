'use client';

import { useEffect, useMemo, useState } from 'react';
import { App, Button, Tag, Space, Switch, Dropdown, Typography, Collapse, Empty, Tooltip } from 'antd';
import { EllipsisOutlined } from '@ant-design/icons';
import {
  Activity,
  ArrowRight,
  CloudUpload,
  FileText,
  Globe,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsMobile } from '@/hooks/useIsMobile';
import ServerTagList from '@/components/servers/ServerTagList';
import { nodesApi, serversApi } from '@/lib/api';
import { formatBytes, formatTimeAgo } from '@/lib/format';
import NodePresetModal from '@/components/nodes/NodePresetModal';
import BatchRenameModal from '@/components/nodes/BatchRenameModal';
import NodePort from '@/components/nodes/NodePort';
import PageHeader from '@/components/common/PageHeader';
import StatusTag from '@/components/common/StatusTag';
import EmptyState from '@/components/common/EmptyState';
import { TableSkeleton } from '@/components/common/skeletons';
import { DataTable, type DataTableColumnMeta } from '@/components/ui/data-table';
import { SplitBar, StatusDotLabel, type StatusTone } from '@/components/ui/atoms';
import { useNodeActions } from '@/hooks/useNodeActions';
import type { Node } from '@/types/api';

function serverStatusTone(status: string): StatusTone {
  if (status === 'ONLINE') return 'online';
  if (status === 'OFFLINE' || status === 'ERROR') return 'error';
  if (status === 'DELETING') return 'warn';
  return 'idle';
}

function formatTraffic(bytes: number, hasStats: boolean): string {
  if (!hasStats) return '—';
  if (bytes <= 0) return '0 B';
  return formatBytes(bytes);
}

/** 紧凑链式胶囊：SG → JP / SG → SOCKS5 */
function ChainPill({ node }: { node: Node }) {
  if (node.exitServer) {
    const entryCode = node.server?.countryCode?.toLowerCase();
    const exitCode = node.exitServer.countryCode?.toLowerCase();
    return (
      <Tooltip title={`链式 → ${node.exitServer.name}`}>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--np-text-secondary)]">
          {entryCode ? (
            <span className={`fi fi-${entryCode} fis size-3 rounded-full`} aria-hidden="true" />
          ) : (
            <span className="font-mono">{node.server?.region?.slice(0, 2) ?? '入'}</span>
          )}
          <ArrowRight className="size-2.5 text-[var(--np-text-muted)]" strokeWidth={2} aria-hidden="true" />
          {exitCode ? (
            <span className={`fi fi-${exitCode} fis size-3 rounded-full`} aria-hidden="true" />
          ) : null}
          <span className="max-w-[72px] truncate">{node.exitServer.name}</span>
        </span>
      </Tooltip>
    );
  }
  if (node.exitType === 'SOCKS5') {
    const label = node.socksExitName ?? 'SOCKS5';
    return (
      <Tooltip title={`链式 → ${label}`}>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--np-text-secondary)]">
          <ArrowRight className="size-2.5 text-[var(--np-text-muted)]" strokeWidth={2} aria-hidden="true" />
          <span className="max-w-[76px] truncate font-mono">{label}</span>
        </span>
      </Tooltip>
    );
  }
  return null;
}

export default function NodesPage() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();

  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [presetServerId, setPresetServerId] = useState<string | undefined>(undefined);
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<string[]>([]);

  const { isMobile, isTablet } = useIsMobile();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => nodesApi.list().then((r) => r.data),
    staleTime: 2 * 60 * 1000,
    refetchInterval: (query) => (query.state.data?.some((node) => node.publicPort != null) ? 30_000 : false),
  });

  const { data: servers, isLoading: serversLoading } = useQuery({
    queryKey: ['servers'],
    queryFn: () => serversApi.list().then((r) => r.data),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (isError) void message.error('加载节点失败');
  }, [isError, message]);

  const nodes = useMemo(() => data ?? [], [data]);
  const nodeActions = useNodeActions({ nodes });
  const {
    testResults,
    testingId,
    batchTesting,
    batchProgress,
    togglingId,
    openDeploy,
    openDelete,
    openRename,
    openEgressPolicy,
    openXhttpProfile,
    testNode,
    toggleNode,
    openShare,
    openLogs,
  } = nodeActions;

  const groups = useMemo(() => {
    if (!servers) return [];
    const nodesByServer = new Map<string, Node[]>();
    for (const node of nodes) {
      const arr = nodesByServer.get(node.serverId) ?? [];
      arr.push(node);
      nodesByServer.set(node.serverId, arr);
    }
    return servers.map((server) => ({
      server,
      nodes: nodesByServer.get(server.id) ?? [],
    }));
  }, [servers, nodes]);

  const activeKeys = useMemo(
    () => groups.map((g) => g.server.id).filter((id) => !collapsedIds.includes(id)),
    [groups, collapsedIds],
  );

  const summary = useMemo(() => {
    let running = 0;
    let stopped = 0;
    let error = 0;
    let pending = 0;
    let chainCount = 0;
    let maxTraffic = 0;

    for (const n of nodes) {
      if (n.exitServerId || n.exitType === 'SOCKS5') chainCount++;
      const total = (n.trafficUpBytes ?? 0) + (n.trafficDownBytes ?? 0);
      if (n.statsPort !== null && total > maxTraffic) maxTraffic = total;

      if (!n.enabled || n.status === 'STOPPED') stopped++;
      else if (n.status === 'RUNNING') running++;
      else if (n.status === 'ERROR') error++;
      else pending++;
    }

    return { running, stopped, error, pending, chainCount, maxTraffic };
  }, [nodes]);

  function openPresetForServer(serverId: string) {
    setPresetServerId(serverId);
    setPresetModalOpen(true);
  }

  function buildMoreItems(record: Node) {
    return [
      ...(record.protocol === 'VLESS' && record.transport === 'XHTTP' && record.tls === 'TLS'
        ? [{
            key: 'xhttp-profile',
            icon: <Pencil className="size-3.5" strokeWidth={1.75} />,
            label: 'XHTTP 传输设置',
            onClick: () => openXhttpProfile(record),
          }]
        : []),
      {
        key: 'deploy',
        icon: <CloudUpload className="size-3.5" strokeWidth={1.75} />,
        label: '部署',
        onClick: () => openDeploy(record),
      },
      {
        key: 'log',
        icon: <FileText className="size-3.5" strokeWidth={1.75} />,
        label: '日志',
        onClick: () => openLogs(record),
      },
      {
        key: 'egress-policy',
        icon: <Globe className="size-3.5" strokeWidth={1.75} />,
        label: '出口 IP 策略',
        disabled: (record.implementation ?? 'XRAY') !== 'XRAY',
        onClick: () => openEgressPolicy(record),
      },
      {
        key: 'rename',
        icon: <Pencil className="size-3.5" strokeWidth={1.75} />,
        label: '重命名',
        onClick: () => openRename(record),
      },
      { type: 'divider' as const },
      {
        key: 'delete',
        icon: <Trash2 className="size-3.5" strokeWidth={1.75} />,
        label: '删除',
        danger: true,
        onClick: () => {
          modal.confirm({
            title: '确认删除该节点？',
            content: '将同步停止并移除代理服务器上的对应服务',
            okText: '删除',
            okType: 'danger',
            cancelText: '取消',
            onOk: () => openDelete(record),
          });
        },
      },
    ];
  }

  function renderConnectivity(r: Node) {
    const sessionResult = testResults[r.id];
    const isTestingThis = testingId === r.id || (batchTesting && !sessionResult);

    if (isTestingThis) {
      return <StatusDotLabel tone="info" label="测试中" pulse pill />;
    }

    const source = sessionResult
      ? { reachable: sessionResult.reachable, latency: sessionResult.latency, testedAt: sessionResult.testedAt }
      : r.lastTestedAt
        ? { reachable: r.lastReachable, latency: r.lastLatency, testedAt: r.lastTestedAt }
        : null;

    if (!source) {
      return <StatusDotLabel tone="idle" label="未测试" className="text-[12px] text-[var(--np-text-muted)]" />;
    }

    const tone: StatusTone = source.reachable
      ? source.latency != null && source.latency > 150
        ? 'warn'
        : 'online'
      : 'error';
    const label = source.reachable ? `${source.latency}ms` : '失败';

    return (
      <div className="flex flex-col items-start gap-0.5">
        <StatusDotLabel tone={tone} label={label} className="font-mono text-[12px] tabular-nums" />
        <span className="text-[11px] text-[var(--np-text-muted)] tabular-nums">
          {formatTimeAgo(source.testedAt, '')}
        </span>
      </div>
    );
  }

  const columns: ColumnDef<Node, unknown>[] = useMemo(() => {
    const base: ColumnDef<Node, unknown>[] = [
      {
        id: 'name',
        header: '名称',
        meta: { minWidth: 190 } satisfies DataTableColumnMeta,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 truncate text-[13px] font-medium text-[var(--np-text-primary)]" title={r.name}>
                {r.name}
              </span>
              <ChainPill node={r} />
            </div>
          );
        },
      },
      {
        id: 'protocol',
        header: '协议',
        meta: { width: 145 } satisfies DataTableColumnMeta,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1">
              <span className="rounded-[4px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--np-text-primary)]">
                {r.protocol}
              </span>
              {r.transport && (
                <span className="rounded-[4px] border border-[var(--np-border-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--np-text-secondary)]">
                  {r.transport}
                </span>
              )}
              {r.tls !== 'NONE' && (
                <span className="rounded-[4px] border border-[var(--np-border-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--np-status-online)]">
                  {r.tls}
                </span>
              )}
              {r.egressIpPolicy === 'IPV4_ONLY' && (
                <span className="rounded-[4px] border border-[var(--np-border-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--np-text-muted)]">
                  IPv4
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'port',
        header: '端口 / 回源',
        meta: { width: 136 } satisfies DataTableColumnMeta,
        cell: ({ row }) => <NodePort node={row.original} />,
      },
      {
        id: 'status',
        header: '状态 / 启用',
        meta: { width: 138 } satisfies DataTableColumnMeta,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex items-center gap-2">
              <StatusTag status={r.status} enabled={r.enabled} />
              <Switch
                size="small"
                checked={r.enabled}
                loading={togglingId === r.id}
                aria-label={`${r.name} 启用状态`}
                onChange={() => toggleNode(r.id)}
              />
            </div>
          );
        },
      },
      {
        id: 'traffic',
        header: () => (
          <Tooltip title="自上次部署/重启起累计上传 / 下载流量">
            <span>↑ / ↓ 流量</span>
          </Tooltip>
        ),
        meta: { width: 140, align: 'right' } satisfies DataTableColumnMeta,
        cell: ({ row }) => {
          const r = row.original;
          const hasStats = r.statsPort !== null;
          if (!hasStats) {
            return <span className="font-mono text-[12px] text-[var(--np-text-muted)]">—</span>;
          }
          const total = (r.trafficUpBytes ?? 0) + (r.trafficDownBytes ?? 0);
          const upPct = summary.maxTraffic > 0 ? ((r.trafficUpBytes ?? 0) / summary.maxTraffic) * 100 : 0;
          const downPct = summary.maxTraffic > 0 ? ((r.trafficDownBytes ?? 0) / summary.maxTraffic) * 100 : 0;
          return (
            <div className="ml-auto flex w-[112px] flex-col items-end gap-0.5">
              <div className="flex flex-col items-end whitespace-nowrap font-mono text-[11px] leading-tight tabular-nums">
                <span className="text-[var(--chart-2)]">↑ {formatTraffic(r.trafficUpBytes, true)}</span>
                <span className="text-[var(--chart-1)]">↓ {formatTraffic(r.trafficDownBytes, true)}</span>
              </div>
              <div className="flex h-[4px] w-full overflow-hidden rounded-full bg-[var(--np-bg-surface-2)]" aria-hidden="true">
                {total > 0 && (
                  <>
                    <span style={{ width: `${upPct}%`, background: 'var(--chart-2)' }} />
                    <span style={{ width: `${downPct}%`, background: 'var(--chart-1)' }} />
                  </>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'connectivity',
        header: '连通性',
        meta: { width: 112 } satisfies DataTableColumnMeta,
        cell: ({ row }) => renderConnectivity(row.original),
      },
      {
        id: 'actions',
        header: '操作',
        meta: { width: 174, sticky: 'right', align: 'right' } satisfies DataTableColumnMeta,
        cell: ({ row }) => {
          const record = row.original;
          return (
            <Space size={4}>
              <Button
                size="small"
                icon={<Share2 className="size-3.5" strokeWidth={1.75} />}
                onClick={() => openShare(record)}
              >
                分享
              </Button>
              <Button
                size="small"
                icon={<Activity className="size-3.5" strokeWidth={1.75} />}
                loading={testingId === record.id}
                onClick={() => testNode(record.id)}
              >
                测试
              </Button>
              <Dropdown menu={{ items: buildMoreItems(record) }} trigger={['click']}>
                <Button size="small" aria-label="更多操作" icon={<EllipsisOutlined />} />
              </Dropdown>
            </Space>
          );
        },
      },
    ];

    if (isTablet) {
      const keep = new Set(['name', 'protocol', 'status', 'connectivity', 'actions']);
      return base.filter((c) => c.id && keep.has(c.id));
    }
    return base;
  }, [isTablet, testResults, testingId, batchTesting, togglingId, summary.maxTraffic]);

  const batchButtons = (
    <Space size={8}>
      <Button
        icon={<Pencil className="size-3.5" strokeWidth={1.75} />}
        aria-label="批量重命名"
        disabled={nodes.length === 0}
        onClick={() => setBatchRenameOpen(true)}
      >
        {!isMobile && '批量重命名'}
      </Button>
      <Button
        icon={<Activity className="size-3.5" strokeWidth={1.75} />}
        aria-label={batchTesting ? '停止接收测试结果' : '批量测试'}
        onClick={() => void nodeActions.startBatchTest()}
      >
        {!isMobile && (batchTesting && batchProgress
          ? `停止接收 ${batchProgress.done}/${batchProgress.total}`
          : '批量测试')}
      </Button>
    </Space>
  );

  const collapseItems = groups.map(({ server, nodes: serverNodes }) => ({
    key: server.id,
    label: (
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="inline-flex min-w-0 items-center gap-2">
          {server.countryCode && (
            <span
              className={`fi fi-${server.countryCode.toLowerCase()} fis size-[18px] shrink-0 rounded-full`}
              aria-hidden="true"
            />
          )}
          <span className="truncate text-[14px] font-semibold text-[var(--np-text-primary)]">
            {server.name}
          </span>
        </span>
        <StatusDotLabel tone={serverStatusTone(server.status)} label={server.status === 'ONLINE' ? '在线' : server.status === 'OFFLINE' ? '离线' : server.status === 'ERROR' ? '异常' : server.status === 'DELETING' ? '删除中' : '未知'} pulse={server.status === 'DELETING'} pill />
        {!isMobile && (
          <span className="shrink-0 font-mono text-[12px] text-[var(--np-text-muted)] tabular-nums">
            {[server.ip, server.region, `${serverNodes.length} 个节点`].filter(Boolean).join(' · ')}
          </span>
        )}
        {!isMobile && (server.tags.length > 0 || (server.autoTags ?? []).length > 0) && (
          <span onClick={(e) => e.stopPropagation()} className="shrink-0">
            <ServerTagList tags={server.tags} autoTags={server.autoTags ?? []} readonly />
          </span>
        )}
        <div className="ml-auto shrink-0" onClick={(e) => e.stopPropagation()}>
          <Button
            size="small"
            icon={<Plus className="size-3.5" strokeWidth={1.75} />}
            onClick={() => openPresetForServer(server.id)}
          >
            {!isMobile && '新增节点'}
          </Button>
        </div>
      </div>
    ),
    children: serverNodes.length === 0 ? (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          <span>
            暂无节点，
            <a onClick={() => openPresetForServer(server.id)}>点击新增</a>
          </span>
        }
        style={{ padding: '16px 0' }}
      />
    ) : isMobile ? (
      <div className="flex flex-col gap-2">
        {serverNodes.map((node) => (
          <article
            key={node.id}
            className="rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3"
          >
            <div className="mb-1.5 flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                <span className="truncate text-[13.5px] font-semibold text-[var(--np-text-primary)]">
                  {node.name}
                </span>
                <ChainPill node={node} />
              </div>
              <StatusTag status={node.status} enabled={node.enabled} />
            </div>

            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-[4px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--np-text-primary)]">
                {node.protocol}
              </span>
              {node.transport && (
                <span className="rounded-[4px] border border-[var(--np-border-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--np-text-secondary)]">
                  {node.transport}
                </span>
              )}
              {node.tls !== 'NONE' && (
                <span className="rounded-[4px] border border-[var(--np-border-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--np-status-online)]">
                  {node.tls}
                </span>
              )}
              <NodePort node={node} />
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--np-border-subtle)] pt-2">
              <div className="flex items-center gap-2">
                <Switch
                  size="small"
                  checked={node.enabled}
                  loading={togglingId === node.id}
                  onChange={() => toggleNode(node.id)}
                />
                {renderConnectivity(node)}
              </div>
              <Space size={4}>
                <Button size="small" aria-label="分享节点" icon={<Share2 className="size-3.5" strokeWidth={1.75} />} onClick={() => openShare(node)} />
                <Button
                  size="small"
                  aria-label="测试节点"
                  icon={<Activity className="size-3.5" strokeWidth={1.75} />}
                  loading={testingId === node.id}
                  onClick={() => testNode(node.id)}
                />
                <Dropdown menu={{ items: buildMoreItems(node) }} trigger={['click']}>
                  <Button size="small" aria-label="更多操作" icon={<EllipsisOutlined />} />
                </Dropdown>
              </Space>
            </div>
          </article>
        ))}
      </div>
    ) : (
      <DataTable
        data={serverNodes}
        columns={columns}
        getRowId={(r) => r.id}
        pageSize={serverNodes.length > 10 ? 10 : 0}
        ariaLabel={`${server.name} 节点列表`}
      />
    ),
  }));

  const collapseCss = `
.np-nodes-collapse .ant-collapse-item {
  border: 1px solid var(--np-border-default);
  border-radius: 8px !important;
  margin-bottom: 12px;
  overflow: hidden;
  background: var(--np-bg-surface-1);
  box-shadow: var(--np-shadow-card);
}
.np-nodes-collapse .ant-collapse-item:last-child {
  margin-bottom: 0;
}
.np-nodes-collapse .ant-collapse-header {
  padding: 12px 14px !important;
}
.np-nodes-collapse .ant-collapse-content-box {
  padding: 0 12px 12px !important;
}
`;

  const firstLoading = isLoading || serversLoading;

  return (
    <>
      <style>{collapseCss}</style>
      <PageHeader
        title="节点管理"
        addLabel="新增节点"
        onAdd={() => {
          setPresetServerId(undefined);
          setPresetModalOpen(true);
        }}
        extra={batchButtons}
      />

      {/* Compact status distribution strip */}
      {!firstLoading && nodes.length > 0 && (
        <div
          className="mb-4 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-4 py-3"
          style={{ boxShadow: 'var(--np-shadow-card)' }}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap items-center gap-4 text-[var(--np-text-secondary)]">
              <span className="font-medium text-[var(--np-text-primary)] tabular-nums">
                共 {nodes.length} 个节点 · {groups.length} 台服务器
              </span>
              {summary.chainCount > 0 && (
                <Tag style={{ margin: 0, fontSize: 11.5 }}>链式 {summary.chainCount}</Tag>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 tabular-nums text-[var(--np-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[var(--np-status-online)]" aria-hidden="true" />
                运行中 <strong className="font-medium text-[var(--np-text-primary)]">{summary.running}</strong>
              </span>
              {summary.stopped > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-[var(--np-status-idle)]" aria-hidden="true" />
                  已停止 <strong className="font-medium text-[var(--np-text-primary)]">{summary.stopped}</strong>
                </span>
              )}
              {summary.error > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-[var(--np-status-error)]" aria-hidden="true" />
                  异常 <strong className="font-medium text-[var(--np-text-primary)]">{summary.error}</strong>
                </span>
              )}
              {summary.pending > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-[var(--np-status-info)]" aria-hidden="true" />
                  待处理 <strong className="font-medium text-[var(--np-text-primary)]">{summary.pending}</strong>
                </span>
              )}
            </div>
          </div>
          <SplitBar
            height={5}
            total={nodes.length}
            ariaLabel="节点运行状态分布"
            segments={[
              { key: 'running', value: summary.running, color: 'var(--np-status-online)', label: '运行中' },
              { key: 'stopped', value: summary.stopped, color: 'var(--np-status-idle)', label: '已停止' },
              { key: 'error', value: summary.error, color: 'var(--np-status-error)', label: '异常' },
              { key: 'pending', value: summary.pending, color: 'var(--np-status-info)', label: '待处理' },
            ]}
          />
        </div>
      )}

      {firstLoading ? (
        <TableSkeleton rows={8} />
      ) : nodes.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]">
          <EmptyState
            title="暂无节点"
            description="创建你的第一个代理节点，或在对应服务器分组中批量添加"
            actionLabel="新增节点"
            onAction={() => {
              setPresetServerId(undefined);
              setPresetModalOpen(true);
            }}
          />
        </div>
      ) : (
        <Collapse
          className="np-nodes-collapse"
          activeKey={activeKeys}
          onChange={(keys) => {
            const activeSet = new Set(Array.isArray(keys) ? keys : [keys]);
            setCollapsedIds(groups.map((g) => g.server.id).filter((id) => !activeSet.has(id)));
          }}
          items={collapseItems}
          style={{ background: 'transparent', border: 'none' }}
        />
      )}

      <NodePresetModal
        open={presetModalOpen}
        onClose={() => {
          setPresetModalOpen(false);
          setPresetServerId(undefined);
        }}
        onSuccess={(node) => {
          setPresetModalOpen(false);
          setPresetServerId(undefined);
          qc.invalidateQueries({ queryKey: ['nodes'] });
          nodeActions.openDeploy(node);
        }}
        defaultServerId={presetServerId}
      />

      <BatchRenameModal
        open={batchRenameOpen}
        nodes={nodes}
        servers={servers ?? []}
        onClose={() => setBatchRenameOpen(false)}
      />

      {nodeActions.modals}
    </>
  );
}
