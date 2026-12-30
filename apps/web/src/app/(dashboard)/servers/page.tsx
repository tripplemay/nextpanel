'use client';

import { useMemo, useRef, useState, useEffect } from 'react';
import dayjs from '@/lib/dayjs';
import {
  App,
  Button,
  Table,
  Tag,
  Space,
  Tooltip,
  Popover,
  Dropdown,
  Input,
  Select,
  Segmented,
  Typography,
  Row,
  Col,
  Alert,
  theme,
} from 'antd';
import {
  AppstoreOutlined,
  BarsOutlined,
  CheckCircleOutlined,
  CloudDownloadOutlined,
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  MoreOutlined,
  SyncOutlined,
  UpCircleOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { serversApi, agentApi } from '@/lib/api';
import ServerFormModal from '@/components/servers/ServerFormModal';
import AgentInstallDrawer from '@/components/servers/AgentInstallDrawer';
import AutoSetupDrawer from '@/components/servers/AutoSetupDrawer';
import ServerCard from '@/components/servers/ServerCard';
import ServerTagList from '@/components/servers/ServerTagList';
import ResourceLifecyclePanel from '@/components/servers/ResourceLifecyclePanel';
import PageHeader from '@/components/common/PageHeader';
import StatusTag from '@/components/common/StatusTag';
import AppCard from '@/components/common/AppCard';
import EmptyState from '@/components/common/EmptyState';
import { TableSkeleton, CardGridSkeleton } from '@/components/common/skeletons';
import { statusColors, usageColor, pingColor, heartbeatColor } from '@/theme/semantic';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { Server } from '@/types/api';
import type { ColumnType } from 'antd/es/table';

const { Text } = Typography;

function formatRate(bytes: number | null | undefined): string {
  if (bytes == null) return '—';
  const n = Number(bytes);
  if (n < 1024) return `${n} B/s`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB/s`;
  return `${(n / 1024 / 1024).toFixed(1)} MB/s`;
}

function GfwDot({ gfwBlocked }: { gfwBlocked: boolean | null }) {
  const { token } = theme.useToken();
  const color =
    gfwBlocked === false ? statusColors.success : gfwBlocked === true ? statusColors.error : token.colorBorder;
  const label = gfwBlocked === false ? '未被封锁' : gfwBlocked === true ? '已被封锁' : 'GFW 未检测';
  return (
    <Tooltip title={label}>
      <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
    </Tooltip>
  );
}

export default function ServersPage() {
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const qc = useQueryClient();
  const router = useRouter();
  const { isMobile } = useIsMobile();
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Server | null>(null);
  const [installTarget, setInstallTarget] = useState<Server | null>(null);
  const [autoSetupTarget, setAutoSetupTarget] = useState<{ server: Server; templateIds: string[] } | null>(null);

  // 视图模式
  const [viewMode, setViewMode] = useState<'table' | 'card'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('servers_view_mode') as 'table' | 'card' | null;
      if (saved) return saved;
      // Default to card view on mobile
      return window.innerWidth < 768 ? 'card' : 'table';
    }
    return 'table';
  });

  const switchView = (mode: 'table' | 'card') => {
    setViewMode(mode);
    localStorage.setItem('servers_view_mode', mode);
  };

  // 批量选择
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [bulkTestingIds, setBulkTestingIds] = useState<Set<string>>(new Set());
  const [upgradingIds, setUpgradingIds] = useState<Set<string>>(new Set());

  // 筛选状态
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

  const updateTagsMutation = useMutation({
    mutationFn: ({ id, tags }: { id: string; tags: string[] }) => serversApi.update(id, { tags }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['servers'] }),
    onError: () => message.error('标签更新失败'),
  });

  const agentUpdateMutation = useMutation({
    mutationFn: (id: string) => agentApi.update(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['servers'] });
      message.success('更新指令已下发，Agent 将在下次心跳时开始更新');
    },
    onError: () => message.error('下发更新指令失败'),
    onSettled: (_data, _err, id) => {
      setUpgradingIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
    },
  });

  const agentUpdateBatchMutation = useMutation({
    mutationFn: (ids: string[]) => agentApi.updateBatch(ids),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['servers'] });
      message.success(`已向 ${res.data.count} 台服务器下发更新指令`);
    },
    onError: () => message.error('批量下发更新指令失败'),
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
    if (isError) void message.error('加载服务器失败');
  }, [isError, message]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => serversApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['servers'] });
      message.info('正在清理服务器，请稍候...');
    },
    onError: () => message.error('删除失败'),
  });

  const forceDeleteMutation = useMutation({
    mutationFn: (id: string) => serversApi.delete(id, true),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['servers'] });
      qc.invalidateQueries({ queryKey: ['resource-lifecycle'] });
      message.success('服务器已移出列表，远程清理任务将继续重试');
    },
    onError: () => message.error('强制删除失败'),
  });

  const [testingSshId, setTestingSshId] = useState<string | null>(null);
  const testSshMutation = useMutation({
    mutationFn: (id: string) => {
      setTestingSshId(id);
      return serversApi.testSsh(id);
    },
    onSuccess: (res) => {
      if (res.data.success) message.success('SSH 连接成功');
      else message.error(`SSH 连接失败: ${res.data.message}`);
    },
    onSettled: () => setTestingSshId(null),
  });

  const handleAddServer = () => {
    setEditTarget(null);
    setModalOpen(true);
  };

  const handleDelete = (record: Server) =>
    modal.confirm({
      title: '确认删除该服务器？',
      content: `将删除「${record.name}」及其所有节点，此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      onOk: () => deleteMutation.mutate(record.id),
    });

  const handleForceDelete = (record: Server) => {
    let failures: { nodeName: string; error: string }[] = record.deleteError
      ? [{ nodeName: '资源核对', error: record.deleteError }] : [];
    if (record.deleteError) {
      try {
        const parsed: unknown = JSON.parse(record.deleteError);
        if (Array.isArray(parsed) && parsed.every(f => f && typeof f.nodeName === 'string' && typeof f.error === 'string')) failures = parsed;
      } catch { /* New cleanup errors are plain text; older versions stored arrays. */ }
    }
    modal.confirm({
      title: '移出列表并保留清理任务？',
      content: (
        <div>
          <p>仍有资源尚未确认清理完成，远程服务可能仍在运行：</p>
          <ul style={{ paddingLeft: 16, margin: '8px 0' }}>
            {failures.map((f) => (
              <li key={f.nodeName} style={{ fontSize: 12, color: statusColors.error }}>
                <strong>{f.nodeName}</strong>：{f.error}
              </li>
            ))}
          </ul>
          <p>服务器将立即移出正常列表。清理任务及必要的加密连接信息会保留；入口、出口和 DNS 分别重试，完成后再最终删除。</p>
          <p>归属不明或配置已改变的服务不会自动停止，可在“部署资源核对”中查看原因。</p>
        </div>
      ),
      okText: '移出并继续清理',
      okType: 'danger',
      onOk: () => forceDeleteMutation.mutate(record.id),
    });
  };

  const handleEdit = (record: Server) => {
    setEditTarget(record);
    setModalOpen(true);
  };

  // 批量删除
  const handleBulkDelete = () => {
    modal.confirm({
      title: `确认删除 ${selectedRowKeys.length} 台服务器？`,
      content: '将异步清理节点并删除记录，此操作不可撤销。',
      okText: '删除',
      okType: 'danger',
      onOk: async () => {
        await Promise.allSettled(selectedRowKeys.map((id) => serversApi.delete(id)));
        qc.invalidateQueries({ queryKey: ['servers'] });
        setSelectedRowKeys([]);
        message.info('正在清理服务器，请稍候...');
      },
    });
  };

  // 批量测试 SSH
  const handleBulkTestSsh = async () => {
    const ids = [...selectedRowKeys];
    setBulkTestingIds(new Set(ids));
    const results = await Promise.allSettled(ids.map((id) => serversApi.testSsh(id)));
    setBulkTestingIds(new Set());
    const succeeded = results.filter(
      (r) => r.status === 'fulfilled' && r.value.data.success,
    ).length;
    message.info(`SSH 测试完成：${succeeded} 台成功，${ids.length - succeeded} 台失败`);
  };

  // 动态聚合可选标签和区域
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
    data?.forEach((s) => { if (s.region) set.add(s.region); });
    return [...set].sort();
  }, [data]);

  // 前端过滤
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

  const handleBulkAgentUpdate = () => {
    modal.confirm({
      title: `确认升级 ${upgradableIds.length} 台服务器的 Agent？`,
      content: `将从 当前版本 升级到 v${latestAgent?.version}，升级在后台完成，无需 SSH 窗口。`,
      okText: '确认升级',
      onOk: () => agentUpdateBatchMutation.mutate(upgradableIds),
    });
  };

  const columns: ColumnType<Server>[] = [
    {
      title: '名称',
      dataIndex: 'name',
      width: 180,
      render: (name, record) => (
        <Space direction="vertical" size={0} style={{ maxWidth: '100%' }}>
          <Space size={6} style={{ flexWrap: 'nowrap', overflow: 'hidden' }}>
            {record.countryCode && (
              <span
                className={`fi fi-${record.countryCode.toLowerCase()} fis`}
                style={{ width: 18, height: 18, borderRadius: '50%', flexShrink: 0 }}
              />
            )}
            <Tooltip title={name}>
              <a onClick={() => router.push(`/servers/${record.id}`)} style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                {name}
              </a>
            </Tooltip>
            {record.notes && (
              <Tooltip title={record.notes}>
                <FileTextOutlined style={{ color: token.colorTextTertiary, fontSize: 12, flexShrink: 0 }} />
              </Tooltip>
            )}
          </Space>
          <Space size={4}>
            <small style={{ color: token.colorTextTertiary }}>{record.ip}</small>
            <GfwDot gfwBlocked={record.ipCheck?.gfwBlocked ?? null} />
          </Space>
        </Space>
      ),
    },
    { title: '区域', dataIndex: 'region', width: 100, ellipsis: true },
    {
      title: '状态',
      dataIndex: 'status',
      render: (status: string, record) => (
        <Space direction="vertical" size={2}>
          <Space size={4}>
            <StatusTag status={status} />
            {record.credentialsDestroyed && <Tag color="red">凭证已销毁</Tag>}
          </Space>
          <Text style={{ fontSize: 11, color: heartbeatColor(record.lastSeenAt) }}>
            {record.lastSeenAt ? dayjs(record.lastSeenAt).fromNow() : '从未连接'}
          </Text>
        </Space>
      ),
    },
    {
      title: '资源',
      width: 120,
      render: (_: unknown, record) =>
        record.cpuUsage != null ? (
          <Space direction="vertical" size={2}>
            {(['cpuUsage', 'memUsage', 'diskUsage'] as const).map((key) => {
              const labels: Record<string, string> = { cpuUsage: 'CPU', memUsage: '内存', diskUsage: '磁盘' };
              const val = record[key];
              return (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 11, color: token.colorTextTertiary, width: 24, flexShrink: 0 }}>{labels[key]}</Text>
                  <Text style={{ fontSize: 12, fontWeight: 500, color: usageColor(val) }}>
                    {val != null ? `${Math.round(val)}%` : '—'}
                  </Text>
                </div>
              );
            })}
          </Space>
        ) : (
          <span style={{ color: token.colorTextQuaternary }}>—</span>
        ),
    },
    {
      title: '网络',
      render: (_: unknown, record) => (
        <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
          <span style={{ color: statusColors.success }}>↑ {formatRate(record.networkOut)}</span>
          <span style={{ color: token.colorPrimary }}>↓ {formatRate(record.networkIn)}</span>
        </Space>
      ),
    },
    {
      title: '延迟',
      render: (_: unknown, record) => {
        const ms = record.pingMs;
        if (ms == null) return <span style={{ color: token.colorTextQuaternary }}>—</span>;
        return <span style={{ color: pingColor(ms), fontWeight: 500 }}>{ms} ms</span>;
      },
    },
    {
      title: '标签',
      render: (_: unknown, record: Server) => (
        <ServerTagList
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
      ),
    },
    {
      title: 'Agent',
      width: 120,
      render: (_: unknown, record) => {
        if (!record.agentVersion) return <span style={{ color: token.colorTextQuaternary }}>—</span>;

        const isOutdated = latestAgent?.version && record.agentVersion !== latestAgent.version;
        const isPending = record.pendingAgentUpdate;

        if (isPending) {
          return (
            <Space size={4}>
              <SyncOutlined spin style={{ color: token.colorPrimary, fontSize: 12 }} />
              <span style={{ fontSize: 12, color: token.colorPrimary }}>更新中...</span>
            </Space>
          );
        }

        return (
          <Space size={4}>
            <span style={{ fontSize: 12, color: isOutdated ? statusColors.warning : token.colorTextTertiary }}>
              v{record.agentVersion}
            </span>
            {isOutdated && latestAgent && (
              <Tooltip title={`升级到 v${latestAgent.version}`}>
                <Button
                  type="link"
                  size="small"
                  icon={<UpCircleOutlined />}
                  style={{ padding: 0, height: 'auto', fontSize: 12 }}
                  loading={upgradingIds.has(record.id)}
                  onClick={() => {
                    setUpgradingIds((prev) => new Set([...prev, record.id]));
                    agentUpdateMutation.mutate(record.id);
                  }}
                />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
    {
      title: '操作',
      render: (_: unknown, record) => {
        if (record.status === 'DELETING') {
          return <Space><Text type="secondary" style={{ fontSize: 12 }}>清理任务处理中</Text><Button size="small" onClick={() => handleForceDelete(record)}>移出列表</Button></Space>;
        }
        if (record.status === 'ERROR' && record.deleteError) {
          return (
            <Space>
              <Button size="small" danger onClick={() => handleDelete(record)}>重试删除</Button>
              <Button size="small" onClick={() => handleForceDelete(record)}>强制删除</Button>
            </Space>
          );
        }
        return (
          <Space>
            <Button size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
              编辑
            </Button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  {
                    key: 'ssh',
                    icon: <CheckCircleOutlined />,
                    label: testingSshId === record.id ? '测试中...' : '测试 SSH',
                    disabled: testingSshId === record.id,
                    onClick: () => testSshMutation.mutate(record.id),
                  },
                  {
                    key: 'install',
                    icon: <CloudDownloadOutlined />,
                    label: '安装 / 更新 Agent',
                    onClick: () => setInstallTarget(record),
                  },
                  { type: 'divider' },
                  {
                    key: 'delete',
                    icon: <DeleteOutlined />,
                    label: '删除',
                    danger: true,
                    onClick: () => handleDelete(record),
                  },
                ],
              }}
            >
              <Button size="small" icon={<MoreOutlined />} />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="服务器管理"
        addLabel="新增服务器"
        onAdd={handleAddServer}
      />
      <ResourceLifecyclePanel servers={data ?? []} />

      {/* 首次加载骨架屏；30s 轮询为后台静默刷新，不再闪烁骨架 */}
      {isLoading ? (
        viewMode === 'card' ? <CardGridSkeleton /> : <TableSkeleton />
      ) : (
        <AppCard>
          {/* 筛选工具条：搜索 + 筛选器一组，视图切换靠右；移动端自动换行 */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Input.Search
              placeholder="搜索名称或 IP"
              allowClear
              style={{ width: isMobile ? '100%' : 200 }}
              onChange={(e) => {
                const value = e.target.value;
                if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
                searchTimerRef.current = setTimeout(() => setSearchText(value), 300);
              }}
            />
            <Select
              placeholder="状态"
              allowClear
              style={{ width: isMobile ? 'calc(50% - 4px)' : 120 }}
              onChange={(v) => setStatusFilter(v)}
              options={[
                { value: 'ONLINE', label: '在线' },
                { value: 'OFFLINE', label: '离线' },
                { value: 'UNKNOWN', label: '未知' },
                { value: 'ERROR', label: '异常' },
              ]}
            />
            <Select
              mode="multiple"
              placeholder="标签筛选"
              allowClear
              style={{ width: isMobile ? '100%' : 150, minWidth: isMobile ? undefined : 150 }}
              onChange={(v) => setTagsFilter(v)}
              options={allTags.map((t) => ({ value: t, label: t }))}
            />
            <Select
              placeholder="区域"
              allowClear
              style={{ width: isMobile ? 'calc(50% - 4px)' : 120 }}
              onChange={(v) => setRegionFilter(v)}
              options={allRegions.map((r) => ({ value: r, label: r }))}
            />
            <Segmented
              value={viewMode}
              onChange={(v) => switchView(v as 'table' | 'card')}
              style={{ marginLeft: isMobile ? 0 : 'auto' }}
              options={[
                {
                  value: 'table',
                  icon: (
                    <Tooltip title="表格视图">
                      <BarsOutlined />
                    </Tooltip>
                  ),
                },
                {
                  value: 'card',
                  icon: (
                    <Tooltip title="卡片视图">
                      <AppstoreOutlined />
                    </Tooltip>
                  ),
                },
              ]}
            />
          </div>

          {/* 批量操作栏 */}
          {selectedRowKeys.length > 0 && (
            <Alert
              style={{ marginBottom: 16 }}
              message={
                <Space wrap size={[8, 8]}>
                  <span>已选 {selectedRowKeys.length} 台服务器</span>
                  <Button
                    size="small"
                    icon={<CheckCircleOutlined />}
                    loading={bulkTestingIds.size > 0}
                    onClick={handleBulkTestSsh}
                  >
                    批量测试 SSH
                  </Button>
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={handleBulkDelete}
                  >
                    批量删除
                  </Button>
                  <Button size="small" onClick={() => setSelectedRowKeys([])}>取消选择</Button>
                </Space>
              }
              type="info"
              showIcon={false}
            />
          )}

          {/* Agent 可升级提示 */}
          {upgradableIds.length > 0 && (
            <Alert
              style={{ marginBottom: 16 }}
              message={
                <Space wrap size={[8, 8]}>
                  <span>
                    <UpCircleOutlined style={{ color: statusColors.warning }} /> {upgradableIds.length} 台服务器的 Agent 可升级到 v{latestAgent?.version}
                  </span>
                  <Popover
                    title={`v${latestAgent?.version} 更新内容`}
                    content={
                      <div style={{ maxWidth: 360, whiteSpace: 'pre-wrap', fontSize: 12 }}>
                        {latestAgent?.releaseNotes || '暂无更新说明'}
                      </div>
                    }
                    trigger="click"
                  >
                    <Button size="small" icon={<InfoCircleOutlined />}>查看更新内容</Button>
                  </Popover>
                  <Button
                    size="small"
                    icon={<SyncOutlined />}
                    loading={agentUpdateBatchMutation.isPending}
                    onClick={handleBulkAgentUpdate}
                  >
                    一键升级全部
                  </Button>
                </Space>
              }
              type="warning"
              showIcon={false}
            />
          )}

          {/* 内容区：错误 / 空状态 / 表格 / 卡片 */}
          {isError ? (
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
          ) : viewMode === 'table' ? (
            <Table
              rowKey="id"
              size="middle"
              dataSource={filteredData}
              columns={columns}
              scroll={{ x: 'max-content' }}
              rowSelection={{
                selectedRowKeys,
                onChange: (keys) => setSelectedRowKeys(keys as string[]),
              }}
              pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 条` }}
            />
          ) : (
            <Row gutter={[16, 16]}>
              {filteredData.map((server) => (
                <Col key={server.id} xs={24} sm={12} lg={8} xl={6}>
                  <ServerCard
                    server={server}
                    testingSsh={testingSshId === server.id || bulkTestingIds.has(server.id)}
                    onEdit={handleEdit}
                    onInstall={setInstallTarget}
                    onDelete={handleDelete}
                    onForceDelete={handleForceDelete}
                    onTestSsh={(s) => testSshMutation.mutate(s.id)}
                  />
                </Col>
              ))}
            </Row>
          )}
        </AppCard>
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
          onClose={() => { setAutoSetupTarget(null); qc.invalidateQueries({ queryKey: ['servers'] }); }}
        />
      )}
    </>
  );
}
