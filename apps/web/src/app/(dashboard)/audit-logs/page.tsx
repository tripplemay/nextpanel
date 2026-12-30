'use client';

import { useEffect, useState } from 'react';
import { App, Table, Tag, Typography, Select, Space, Spin, Empty, theme } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { auditApi, operationLogsApi } from '@/lib/api';
import type { AuditLog, OperationLogDetail } from '@/types/api';
import type { ColumnType } from 'antd/es/table';
import PageHeader from '@/components/common/PageHeader';
import AppCard from '@/components/common/AppCard';
import { TableSkeleton } from '@/components/common/skeletons';
import EmptyState from '@/components/common/EmptyState';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useThemeTokens } from '@/theme/ThemeContext';

const { Text } = Typography;

// Actions that may have associated SSH terminal logs
const SSH_LOG_ACTIONS = new Set(['CREATE', 'UPDATE', 'DELETE', 'DEPLOY']);

const ACTION_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'CREATE', label: 'CREATE' },
  { value: 'UPDATE', label: 'UPDATE' },
  { value: 'DELETE', label: 'DELETE' },
  { value: 'LOGIN', label: 'LOGIN' },
  { value: 'LOGOUT', label: 'LOGOUT' },
  { value: 'DEPLOY', label: 'DEPLOY' },
  { value: 'ROLLBACK', label: 'ROLLBACK' },
  { value: 'SSH_TEST', label: 'SSH_TEST' },
  { value: 'CREDENTIAL_READ', label: '查看凭据' },
];

const ACTION_COLOR: Record<string, string> = {
  CREATE: 'green',
  UPDATE: 'blue',
  DELETE: 'red',
  LOGIN: 'cyan',
  LOGOUT: 'default',
  DEPLOY: 'purple',
  ROLLBACK: 'orange',
  SSH_TEST: 'geekblue',
  CREDENTIAL_READ: 'volcano',
};

// ── SSH log pane (lazy-loaded) ────────────────────────────────────────────────

function SshLogPane({ correlationId }: { correlationId: string }) {
  const tokens = useThemeTokens();
  const { data, isLoading } = useQuery<OperationLogDetail | null>({
    queryKey: ['operation-log-correlation', correlationId],
    queryFn: () => operationLogsApi.getByCorrelationId(correlationId).then((r) => r.data),
    staleTime: 60_000,
  });

  if (isLoading) return <Spin size="small" style={{ margin: '8px 0' }} />;
  if (!data?.log) {
    return <Text type="secondary" style={{ fontSize: 12 }}>暂无 SSH 日志</Text>;
  }

  const lines = data.log.split('\n');
  return (
    <div
      style={{
        background: tokens.logBg,
        color: tokens.logText,
        fontFamily: 'monospace',
        fontSize: 12,
        padding: 12,
        borderRadius: 4,
        maxHeight: 360,
        overflowY: 'auto',
        lineHeight: 1.7,
      }}
    >
      {lines.map((line, i) => {
        const isError = line.includes('error') || line.includes('Error') || line.includes('失败');
        const isSuccess =
          line.includes('成功') ||
          line.includes('completed') ||
          line.includes('OK') ||
          line.includes('已停止') ||
          line.includes('已删除');
        return (
          <div key={i} style={{ color: isError ? tokens.logError : isSuccess ? tokens.logSuccess : tokens.logText }}>
            {line}
          </div>
        );
      })}
    </div>
  );
}

// ── Shared helpers ────────────────────────────────────────────────────────────

function hasDiff(record: AuditLog): boolean {
  return (
    record.diff !== null &&
    record.diff !== undefined &&
    typeof record.diff === 'object' &&
    Object.keys(record.diff as object).length > 0
  );
}

function hasSshLog(record: AuditLog): boolean {
  return record.resource === 'node' && SSH_LOG_ACTIONS.has(record.action) && !!record.correlationId;
}

// ── Expanded row content ──────────────────────────────────────────────────────

function ExpandedRowContent({ record }: { record: AuditLog }) {
  const { token } = theme.useToken();

  if (!hasDiff(record) && !hasSshLog(record)) {
    return <Empty description="暂无详情" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ margin: '8px 0' }} />;
  }

  return (
    <Space direction="vertical" style={{ width: '100%' }} size={12}>
      {hasDiff(record) && (
        <div>
          <Text strong type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
            变更详情
          </Text>
          <pre
            style={{
              background: token.colorFillQuaternary,
              border: `1px solid ${token.colorBorderSecondary}`,
              borderRadius: 4,
              padding: 10,
              fontSize: 12,
              maxHeight: 240,
              overflowY: 'auto',
              margin: 0,
            }}
          >
            {JSON.stringify(record.diff, null, 2)}
          </pre>
        </div>
      )}
      {hasSshLog(record) && (
        <div>
          <Text strong type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
            SSH 执行日志
          </Text>
          <SshLogPane correlationId={record.correlationId!} />
        </div>
      )}
    </Space>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AuditLogsPage() {
  const { message } = App.useApp();
  const { isMobile } = useIsMobile();
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const pageSize = 20;

  const { data, isLoading, isError } = useQuery({
    queryKey: ['audit-logs', page, actionFilter],
    queryFn: () =>
      auditApi
        .list(page, pageSize, actionFilter || undefined)
        .then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (isError) void message.error('加载审计日志失败');
  }, [isError, message]);

  const columns: ColumnType<AuditLog>[] = (isMobile
    ? [
        { title: '操作人', width: 90, render: (_: unknown, r: AuditLog) => r.actor?.username ?? '—' },
        { title: '动作', dataIndex: 'action', width: 90, render: (a: string) => <Tag color={ACTION_COLOR[a] ?? 'default'} style={{ fontFamily: 'monospace' }}>{a}</Tag> },
        { title: '资源', dataIndex: 'resource', width: 90 },
        { title: '时间', dataIndex: 'timestamp', render: (v: string) => new Date(v).toLocaleString('zh-CN') },
      ]
    : [
    {
      title: '操作人',
      width: 120,
      render: (_: unknown, r: AuditLog) => r.actor?.username ?? '—',
    },
    {
      title: '动作',
      dataIndex: 'action',
      width: 110,
      render: (a: string) => (
        <Tag color={ACTION_COLOR[a] ?? 'default'} style={{ fontFamily: 'monospace' }}>
          {a}
        </Tag>
      ),
    },
    { title: '资源类型', dataIndex: 'resource', width: 110 },
    {
      title: '资源 ID',
      dataIndex: 'resourceId',
      width: 120,
      render: (v: string | null) =>
        v ? <Text code style={{ fontSize: 11 }}>{v.slice(0, 8)}</Text> : '—',
    },
    {
      title: 'IP',
      dataIndex: 'ip',
      width: 140,
      render: (v: string | null) => v ?? '—',
    },
    {
      title: '时间',
      dataIndex: 'timestamp',
      render: (v: string) => new Date(v).toLocaleString('zh-CN'),
    },
  ]) as ColumnType<AuditLog>[];

  const rowExpandable = (record: AuditLog) => hasDiff(record) || hasSshLog(record);

  return (
    <>
      <PageHeader
        title="审计日志"
        extra={
          <Select
            style={{ width: 160 }}
            placeholder="筛选动作类型"
            value={actionFilter}
            onChange={(v) => {
              setActionFilter(v);
              setPage(1);
            }}
            options={ACTION_OPTIONS}
          />
        }
      />
      <AppCard>
        {isLoading && !data ? (
          <TableSkeleton />
        ) : (
          <Table<AuditLog>
            rowKey="id"
            loading={isLoading}
            dataSource={data?.data}
            columns={columns}
            scroll={{ x: 'max-content' }}
            expandable={{
              expandedRowRender: (record) => <ExpandedRowContent record={record} />,
              rowExpandable,
            }}
            locale={{
              emptyText: (
                <EmptyState
                  title="暂无审计日志"
                  description={actionFilter ? '当前筛选条件下没有记录' : '还没有任何操作记录'}
                  actionLabel={actionFilter ? '清除筛选' : undefined}
                  onAction={actionFilter ? () => { setActionFilter(''); setPage(1); } : undefined}
                />
              ),
            }}
            pagination={{
              current: page,
              pageSize,
              total: data?.total,
              onChange: (p) => {
                setPage(p);
              },
              showTotal: (total) => `共 ${total} 条`,
            }}
            size="middle"
          />
        )}
      </AppCard>
    </>
  );
}
