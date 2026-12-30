'use client';

import { use, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from '@/lib/dayjs';
import {
  App,
  Row,
  Col,
  Button,
  Descriptions,
  Tag,
  Table,
  Typography,
  Space,
  Tooltip as AntTooltip,
  Alert,
  Modal,
  Form,
  Select,
  Input,
  Skeleton,
} from 'antd';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
} from 'lucide-react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { serversApi, metricsApi, nodesApi, operationLogsApi } from '@/lib/api';
import { useIsMobile } from '@/hooks/useIsMobile';
import StatusTag from '@/components/common/StatusTag';
import AppCard from '@/components/common/AppCard';
import EmptyState from '@/components/common/EmptyState';
import { DetailSkeleton } from '@/components/common/skeletons';
import IpCheckCard from '@/components/servers/IpCheckCard';
import ServerTagList from '@/components/servers/ServerTagList';
import HardwareInfoCard from '@/components/servers/HardwareInfoCard';
import { KpiNumber, ProgressRing, StatusDotLabel } from '@/components/ui/atoms';
import { statusColors, pingColor, heartbeatColor } from '@/theme/semantic';
import type { Node, Metric, OperationLogEntry } from '@/types/api';
import type { ColumnType } from 'antd/es/table';

// recharts 体积较大，图表按需加载（仅本页使用，不进入其他页面首屏包）
const MetricsChart = dynamic(() => import('@/components/servers/MetricsChart'), {
  ssr: false,
  loading: () => <Skeleton active paragraph={{ rows: 4 }} />,
});

const { Title, Text } = Typography;

type MetricRange = 'latest' | '1h' | '6h' | '24h' | '7d' | '14d';

function GfwPill({ gfwBlocked }: { gfwBlocked: boolean | null | undefined }) {
  if (gfwBlocked === false) {
    return (
      <AntTooltip title="未被封锁">
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2 py-0.5 text-[11.5px] text-[var(--np-text-secondary)]">
          <ShieldCheck size={12} style={{ color: statusColors.success }} aria-hidden="true" />
          未被封锁
        </span>
      </AntTooltip>
    );
  }
  if (gfwBlocked === true) {
    return (
      <AntTooltip title="已被封锁">
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-heat-timeout)] px-2 py-0.5 text-[11.5px] text-[var(--np-text-primary)]">
          <ShieldAlert size={12} style={{ color: statusColors.error }} aria-hidden="true" />
          已被封锁
        </span>
      </AntTooltip>
    );
  }
  return (
    <AntTooltip title="GFW 未检测">
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2 py-0.5 text-[11.5px] text-[var(--np-text-muted)]">
        <ShieldQuestion size={12} aria-hidden="true" />
        GFW 未检测
      </span>
    </AntTooltip>
  );
}

function formatRate(bytes: number): string {
  if (bytes < 1024) return `${bytes} B/s`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB/s`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB/s`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** 极简内联 SVG 走势微图（<1 KB，零 Recharts 开销） */
function MiniSparkline({
  series,
  maxOverride,
  ariaLabel,
}: {
  series: { key: string; values: number[]; color: string }[];
  maxOverride?: number;
  ariaLabel: string;
}) {
  const width = 120;
  const height = 28;
  const pad = 2;
  const hasPoints = series.some((s) => s.values.length >= 2);
  if (!hasPoints) {
    return (
      <div
        className="flex h-7 items-center text-[11.5px] text-[var(--np-text-muted)]"
        aria-label={`${ariaLabel}：暂无趋势`}
      >
        <span className="block h-px w-full bg-[var(--np-border-subtle)]" />
      </div>
    );
  }

  const allVals = series.flatMap((s) => s.values);
  const max = maxOverride ?? Math.max(1, ...allVals);
  const min = maxOverride != null ? 0 : Math.min(0, ...allVals);
  const span = Math.max(1e-6, max - min);

  const toPath = (values: number[]) =>
    values
      .map((v, i) => {
        const x = values.length === 1 ? width / 2 : (i / (values.length - 1)) * width;
        const y = height - pad - ((Math.max(min, Math.min(max, v)) - min) / span) * (height - pad * 2);
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-7 w-full overflow-visible"
      preserveAspectRatio="none"
      role="img"
      aria-label={ariaLabel}
    >
      {series.map((s) => {
        if (s.values.length < 2) return null;
        const line = toPath(s.values);
        const area = `${line} L${width},${height} L0,${height} Z`;
        return (
          <g key={s.key}>
            {series.length === 1 && <path d={area} fill={s.color} fillOpacity={0.12} />}
            <path
              d={line}
              fill="none"
              stroke={s.color}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </svg>
  );
}

export default function ServerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { message, modal } = App.useApp();
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreForm] = Form.useForm();

  const updateTagsMutation = useMutation({
    mutationFn: (tags: string[]) => serversApi.update(id, { tags }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['server', id] }),
  });

  const destroyCredentialsMutation = useMutation({
    mutationFn: () => serversApi.destroyCredentials(id),
    onSuccess: () => {
      message.success('SSH 凭证已销毁');
      qc.invalidateQueries({ queryKey: ['server', id] });
    },
    onError: () => message.error('销毁凭证失败'),
  });

  const restoreCredentialsMutation = useMutation({
    mutationFn: (data: { sshAuth: string; sshAuthType: 'PASSWORD' | 'KEY' }) =>
      serversApi.restoreCredentials(id, data),
    onSuccess: () => {
      message.success('SSH 凭证已恢复');
      qc.invalidateQueries({ queryKey: ['server', id] });
      setRestoreModalOpen(false);
      restoreForm.resetFields();
    },
    onError: () => message.error('恢复凭证失败'),
  });

  const handleDestroyCredentials = useCallback(() => {
    modal.confirm({
      title: '确认销毁 SSH 凭证？',
      icon: <AlertCircle size={18} style={{ color: statusColors.error }} />,
      content: '销毁后将无法通过面板进行部署、删除等需要 SSH 连接的管理操作。此操作可通过"恢复凭证"撤销。',
      okText: '确认销毁',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => destroyCredentialsMutation.mutateAsync(),
    });
  }, [modal, destroyCredentialsMutation]);

  const { data: server, isLoading: serverLoading, isError: serverError } = useQuery({
    queryKey: ['server', id],
    queryFn: () => serversApi.get(id).then((r) => r.data),
    refetchInterval: 30_000,
  });

  const [metricRange, setMetricRange] = useState<MetricRange>('latest');
  const { data: latestMetrics = [], isLoading: metricsLoading, isError: metricsError } = useQuery({
    queryKey: ['metrics', id, metricRange],
    queryFn: () =>
      metricsApi
        .server(id, metricRange === 'latest' ? 60 : 120, metricRange === 'latest' ? undefined : metricRange)
        .then((r) => r.data as Metric[]),
    refetchInterval: 30_000,
    enabled: !!id,
  });

  const { data: nodes = [], isLoading: nodesLoading } = useQuery({
    queryKey: ['nodes', id],
    queryFn: () => nodesApi.list(id).then((r) => r.data as Node[]),
    refetchInterval: 30_000,
    enabled: !!id,
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery({
    queryKey: ['operation-logs', 'server', id],
    queryFn: () => operationLogsApi.listByResource('server', id).then((r) => r.data),
    enabled: !!id,
  });

  const chronological = useMemo(() => [...latestMetrics].reverse(), [latestMetrics]);

  // Query keys isolate servers/ranges; replace snapshots so empty responses clear stale data.
  const chartData = useMemo(
    () =>
      chronological.map((m) => ({
        time: dayjs(m.timestamp).format(metricRange === '7d' || metricRange === '14d' ? 'MM-DD HH:mm' : 'HH:mm'),
        CPU: parseFloat(m.cpu.toFixed(1)),
        内存: parseFloat(m.mem.toFixed(1)),
        磁盘: parseFloat(m.disk.toFixed(1)),
        上传: parseFloat((m.networkOut / 1024).toFixed(1)),
        下载: parseFloat((m.networkIn / 1024).toFixed(1)),
      })),
    [chronological, metricRange],
  );

  const spark = useMemo(() => {
    const slice = chronological.slice(-60);
    return {
      cpu: slice.map((m) => m.cpu),
      mem: slice.map((m) => m.mem),
      disk: slice.map((m) => m.disk),
      netOut: slice.map((m) => m.networkOut / 1024),
      netIn: slice.map((m) => m.networkIn / 1024),
    };
  }, [chronological]);

  const timeRange =
    chartData.length >= 2
      ? `${chartData[0].time} – ${chartData[chartData.length - 1].time}`
      : null;

  const allNodeColumns: ColumnType<Node>[] = [
    { title: '名称', dataIndex: 'name' },
    { title: '协议', dataIndex: 'protocol' },
    { title: '实现', dataIndex: 'implementation', render: (v) => v ?? '—' },
    {
      title: '端口',
      dataIndex: 'listenPort',
      align: 'right',
      render: (v: number) => <span className="font-mono tabular-nums">{v}</span>,
    },
    {
      title: '来源',
      dataIndex: 'source',
      render: (v: string) => (
        <Tag color={v === 'AUTO' ? 'blue' : 'default'}>{v === 'AUTO' ? '自动' : '手动'}</Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      render: (v: string) => <StatusTag status={v} />,
    },
    {
      title: '上传',
      dataIndex: 'trafficUpBytes',
      align: 'right',
      render: (v: number) => <span className="font-mono tabular-nums">{formatBytes(v)}</span>,
    },
    {
      title: '下载',
      dataIndex: 'trafficDownBytes',
      align: 'right',
      render: (v: number) => <span className="font-mono tabular-nums">{formatBytes(v)}</span>,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      render: (v: string) => (
        <span className="font-mono text-[12px] tabular-nums text-[var(--np-text-secondary)]">
          {dayjs(v).format('YYYY-MM-DD HH:mm')}
        </span>
      ),
    },
  ];
  const NODE_MOBILE_KEEP = new Set(['名称', '端口', '状态']);
  const nodeColumns = isMobile
    ? allNodeColumns.filter((c) => NODE_MOBILE_KEEP.has(c.title as string))
    : allNodeColumns;

  const allLogColumns: ColumnType<OperationLogEntry>[] = [
    { title: '操作', dataIndex: 'operation', width: 120 },
    {
      title: '结果',
      dataIndex: 'success',
      width: 90,
      render: (v: boolean) => <StatusDotLabel tone={v ? 'online' : 'error'} label={v ? '成功' : '失败'} />,
    },
    {
      title: '耗时',
      dataIndex: 'durationMs',
      width: 90,
      align: 'right',
      render: (v: number | null) => (
        <span className="font-mono tabular-nums">{v != null ? `${v} ms` : '—'}</span>
      ),
    },
    {
      title: '时间',
      dataIndex: 'createdAt',
      render: (v: string) => (
        <span className="font-mono text-[12px] tabular-nums text-[var(--np-text-secondary)]">
          {dayjs(v).format('YYYY-MM-DD HH:mm:ss')}
        </span>
      ),
    },
  ];
  const LOG_MOBILE_KEEP = new Set(['操作', '结果', '时间']);
  const logColumns = isMobile
    ? allLogColumns.filter((c) => LOG_MOBILE_KEEP.has(c.title as string))
    : allLogColumns;

  if (serverLoading) {
    return <DetailSkeleton />;
  }

  if (!server) {
    return (
      <EmptyState
        title="服务器不存在"
        description="该服务器可能已被删除"
        actionLabel="返回服务器列表"
        onAction={() => router.push('/servers')}
      />
    );
  }

  const kpiCards = [
    { label: 'CPU 使用率', value: server.cpuUsage, spark: spark.cpu, color: 'var(--chart-1)' },
    { label: '内存使用率', value: server.memUsage, spark: spark.mem, color: 'var(--chart-2)' },
    { label: '根分区使用率', value: server.diskUsage, spark: spark.disk, color: 'var(--chart-3)' },
  ];

  return (
    <div className="flex w-full flex-col gap-4">
      {/* 页头 */}
      <AppCard size="small">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                icon={<ArrowLeft size={15} />}
                onClick={() => router.push('/servers')}
                aria-label="返回服务器列表"
              >
                {!isMobile && '返回'}
              </Button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {server.countryCode && (
                    <span
                      className={`fi fi-${server.countryCode.toLowerCase()} fis shrink-0 rounded-full`}
                      style={{ width: 18, height: 18 }}
                      aria-hidden="true"
                    />
                  )}
                  <Title level={4} style={{ margin: 0 }} ellipsis>
                    {server.name}
                  </Title>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[12px] tabular-nums text-[var(--np-text-secondary)]">
                    {server.ip}
                  </span>
                  <GfwPill gfwBlocked={server.ipCheck?.gfwBlocked} />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusTag status={server.status} />
              {server.pingMs != null && (
                <span
                  className="font-mono text-[12px] tabular-nums"
                  style={{ color: pingColor(server.pingMs) }}
                >
                  {server.pingMs} ms
                </span>
              )}
              {server.agentVersion && (
                <span className="inline-flex items-center rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2 py-0.5 font-mono text-[11.5px] tabular-nums text-[var(--np-text-secondary)]">
                  Agent {server.agentVersion}
                </span>
              )}
              {server.lastSeenAt && (
                <span
                  className="text-[12px] tabular-nums"
                  style={{ color: heartbeatColor(server.lastSeenAt) }}
                >
                  最后心跳 {dayjs(server.lastSeenAt).fromNow()}
                </span>
              )}
            </div>
          </div>
        </div>
      </AppCard>

      {/* 对称 KPI Bento 行：进度环 + KpiNumber + 60 点内联 Sparkline */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((item) => (
          <div
            key={item.label}
            className="flex h-full flex-col justify-between gap-2.5 rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-4"
            style={{ boxShadow: 'var(--np-shadow-card)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[12px] text-[var(--np-text-secondary)]">{item.label}</div>
                <div className="mt-1 text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] tabular-nums text-[var(--np-text-primary)]">
                  {item.value != null ? (
                    <KpiNumber value={Math.round(item.value)} suffix="%" />
                  ) : (
                    '—'
                  )}
                </div>
              </div>
              <ProgressRing value={item.value} size={36} strokeWidth={3} label={item.label} />
            </div>
            <MiniSparkline
              series={[{ key: item.label, values: item.spark, color: item.color }]}
              maxOverride={100}
              ariaLabel={`${item.label}趋势`}
            />
          </div>
        ))}
        <div
          className="flex h-full flex-col justify-between gap-2.5 rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-4"
          style={{ boxShadow: 'var(--np-shadow-card)' }}
        >
          <div>
            <div className="text-[12px] text-[var(--np-text-secondary)]">网速</div>
            <div className="mt-1 flex flex-col gap-0.5 font-mono text-[13px] font-medium leading-[1.35] tabular-nums">
              <div className="flex items-center gap-1.5 text-[var(--np-text-primary)]">
                <ArrowUp size={13} style={{ color: 'var(--chart-2)' }} aria-label="上传" />
                <span>{server.networkOut != null ? formatRate(server.networkOut) : '—'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[var(--np-text-primary)]">
                <ArrowDown size={13} style={{ color: 'var(--chart-1)' }} aria-label="下载" />
                <span>{server.networkIn != null ? formatRate(server.networkIn) : '—'}</span>
              </div>
            </div>
          </div>
          <MiniSparkline
            series={[
              { key: 'out', values: spark.netOut, color: 'var(--chart-2)' },
              { key: 'in', values: spark.netIn, color: 'var(--chart-1)' },
            ]}
            ariaLabel="网络吞吐趋势"
          />
        </div>
      </div>

      {/* 基础信息 + SSH 配置 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} md={12}>
          <AppCard title="基础信息" size="small" style={{ height: '100%' }}>
            <Descriptions column={1} size="small">
              <Descriptions.Item label="IP 地址">
                <span className="font-mono tabular-nums">{server.ip}</span>
              </Descriptions.Item>
              <Descriptions.Item label="区域">{server.region || '—'}</Descriptions.Item>
              <Descriptions.Item label="提供商">{server.provider || '—'}</Descriptions.Item>
              <Descriptions.Item label="标签">
                {server.tags.length > 0 || (server.autoTags ?? []).length > 0 ? (
                  <ServerTagList
                    tags={server.tags}
                    autoTags={server.autoTags ?? []}
                    onRename={(oldName, newName) => {
                      const newTags = server.tags.map((t) => (t === oldName ? newName : t));
                      updateTagsMutation.mutate(newTags);
                    }}
                    onDelete={(name) => {
                      updateTagsMutation.mutate(server.tags.filter((t) => t !== name));
                    }}
                  />
                ) : (
                  '—'
                )}
              </Descriptions.Item>
              {server.notes && <Descriptions.Item label="备注">{server.notes}</Descriptions.Item>}
              <Descriptions.Item label="创建时间">
                <span className="font-mono tabular-nums">
                  {dayjs(server.createdAt).format('YYYY-MM-DD HH:mm')}
                </span>
              </Descriptions.Item>
            </Descriptions>
          </AppCard>
        </Col>
        <Col xs={24} md={12}>
          <AppCard title="SSH 配置" size="small" style={{ height: '100%' }}>
            {server.credentialsDestroyed && (
              <Alert
                type="warning"
                showIcon
                message="SSH 凭证已销毁，部署、删除等管理操作不可用"
                style={{ marginBottom: 12 }}
              />
            )}
            <Descriptions column={1} size="small">
              <Descriptions.Item label="SSH 端口">
                <span className="font-mono tabular-nums">{server.sshPort}</span>
              </Descriptions.Item>
              <Descriptions.Item label="SSH 用户">
                <span className="font-mono">{server.sshUser}</span>
              </Descriptions.Item>
              <Descriptions.Item label="认证方式">
                <Tag>{server.sshAuthType === 'KEY' ? '私钥' : '密码'}</Tag>
              </Descriptions.Item>
            </Descriptions>
            <div className="mt-3">
              {server.credentialsDestroyed ? (
                <Button type="primary" onClick={() => setRestoreModalOpen(true)}>
                  恢复凭证
                </Button>
              ) : (
                <Button
                  danger
                  loading={destroyCredentialsMutation.isPending}
                  onClick={handleDestroyCredentials}
                >
                  销毁凭证
                </Button>
              )}
            </div>
          </AppCard>
          <Modal
            title="恢复 SSH 凭证"
            open={restoreModalOpen}
            onCancel={() => {
              setRestoreModalOpen(false);
              restoreForm.resetFields();
            }}
            onOk={() => restoreForm.submit()}
            confirmLoading={restoreCredentialsMutation.isPending}
            okText="确认恢复"
            cancelText="取消"
          >
            <Form
              form={restoreForm}
              layout="vertical"
              initialValues={{ sshAuthType: 'PASSWORD' }}
              onFinish={(values) => restoreCredentialsMutation.mutate(values)}
            >
              <Form.Item
                name="sshAuthType"
                label="认证方式"
                rules={[{ required: true, message: '请选择认证方式' }]}
              >
                <Select
                  options={[
                    { value: 'PASSWORD', label: '密码' },
                    { value: 'KEY', label: '私钥' },
                  ]}
                />
              </Form.Item>
              <Form.Item noStyle shouldUpdate={(prev, cur) => prev.sshAuthType !== cur.sshAuthType}>
                {({ getFieldValue }) => (
                  <Form.Item
                    name="sshAuth"
                    label={getFieldValue('sshAuthType') === 'KEY' ? 'SSH 私钥' : 'SSH 密码'}
                    rules={[{ required: true, message: '请输入凭证内容' }]}
                  >
                    <Input.TextArea
                      rows={getFieldValue('sshAuthType') === 'KEY' ? 6 : 2}
                      placeholder={
                        getFieldValue('sshAuthType') === 'KEY'
                          ? '请粘贴 SSH 私钥内容（-----BEGIN ... KEY-----）'
                          : '请输入 SSH 密码'
                      }
                    />
                  </Form.Item>
                )}
              </Form.Item>
            </Form>
          </Modal>
        </Col>
      </Row>

      <HardwareInfoCard server={server} refreshError={serverError} />

      {/* 资源趋势图 */}
      <AppCard
        title={`资源使用趋势${timeRange ? `（${timeRange}）` : ''}`}
        size="small"
        extra={
          <Select
            aria-label="指标时间范围"
            value={metricRange}
            onChange={setMetricRange}
            style={{ minWidth: 120 }}
            options={[
              { value: 'latest', label: '最近 60 点' },
              { value: '1h', label: '最近 1 小时' },
              { value: '6h', label: '最近 6 小时' },
              { value: '24h', label: '最近 24 小时' },
              { value: '7d', label: '最近 7 天' },
              { value: '14d', label: '最近 14 天' },
            ]}
          />
        }
      >
        {metricRange !== 'latest' && (
          <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
            按时间桶展示已收到样本的平均值；缺失时段不补零。
          </Text>
        )}
        {metricsError ? (
          <Alert type="error" message="监控数据加载失败" />
        ) : metricsLoading ? (
          <Skeleton active />
        ) : chartData.length === 0 ? (
          <EmptyState title="暂无监控数据" />
        ) : (
          <MetricsChart data={chartData} timeRange={timeRange} />
        )}
      </AppCard>

      {/* IP 质量检测 */}
      <IpCheckCard serverId={id} />

      {/* 节点列表 */}
      <AppCard
        title={`节点列表（${nodes.length}）`}
        size="small"
        extra={
          <Button size="small" onClick={() => router.push('/nodes')}>
            前往节点管理
          </Button>
        }
      >
        <Table
          rowKey="id"
          size="middle"
          loading={nodesLoading}
          dataSource={nodes}
          columns={nodeColumns}
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 条` }}
        />
      </AppCard>

      {/* 操作日志 */}
      <AppCard title={`操作日志（${logs.length}）`} size="small">
        <Table
          rowKey="id"
          size="middle"
          loading={logsLoading}
          dataSource={logs}
          columns={logColumns}
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 条` }}
        />
      </AppCard>
    </div>
  );
}
