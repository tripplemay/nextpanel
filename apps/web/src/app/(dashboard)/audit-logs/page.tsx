'use client';

import { Fragment, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, ChevronRight as ChevronRightIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { auditApi, operationLogsApi } from '@/lib/api';
import type { AuditLog, OperationLogDetail } from '@/types/api';
import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';
import LogTerminal from '@/components/common/LogTerminal';
import { TableSkeleton } from '@/components/common/skeletons';
import { useIsMobile } from '@/hooks/useIsMobile';
import { Badge, Empty, Spinner, type BadgeProps } from '@/components/ui/display';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const SSH_LOG_ACTIONS = new Set(['CREATE', 'UPDATE', 'DELETE', 'DEPLOY']);

const ACTION_OPTIONS = [
  { value: '', label: '全部动作' },
  { value: 'CREATE', label: '创建' },
  { value: 'UPDATE', label: '更新' },
  { value: 'DELETE', label: '删除' },
  { value: 'LOGIN', label: '登录' },
  { value: 'LOGOUT', label: '退出' },
  { value: 'DEPLOY', label: '部署' },
  { value: 'ROLLBACK', label: '回滚' },
  { value: 'SSH_TEST', label: 'SSH 测试' },
  { value: 'CREDENTIAL_READ', label: '查看凭据' },
];

const ACTION_LABEL: Record<string, string> = {
  CREATE: '创建',
  UPDATE: '更新',
  DELETE: '删除',
  LOGIN: '登录',
  LOGOUT: '退出',
  DEPLOY: '部署',
  ROLLBACK: '回滚',
  SSH_TEST: 'SSH 测试',
  CREDENTIAL_READ: '查看凭据',
};

const ACTION_VARIANT: Record<string, BadgeProps['variant']> = {
  CREATE: 'success',
  UPDATE: 'accent',
  DELETE: 'error',
  LOGIN: 'info',
  LOGOUT: 'neutral',
  DEPLOY: 'accent',
  ROLLBACK: 'warning',
  SSH_TEST: 'info',
  CREDENTIAL_READ: 'warning',
};

const QUICK_FILTER_ACTIONS = ['', 'CREATE', 'UPDATE', 'DELETE', 'DEPLOY', 'CREDENTIAL_READ'];

function SshLogPane({ correlationId }: { correlationId: string }) {
  const { data, isLoading } = useQuery<OperationLogDetail | null>({
    queryKey: ['operation-log-correlation', correlationId],
    queryFn: () => operationLogsApi.getByCorrelationId(correlationId).then((r) => r.data),
    staleTime: 60_000,
  });

  if (isLoading) return <Spinner size="sm" label="加载 SSH 日志..." className="my-2" />;
  if (!data?.log) {
    return <span className="text-[12px] text-[var(--np-text-muted)]">暂无 SSH 日志</span>;
  }

  return (
    <LogTerminal
      lines={data.log.split('\n')}
      minHeight={80}
      maxHeight={360}
      style={{ fontSize: 12, padding: 12 }}
    />
  );
}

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

function ExpandedRowContent({ record }: { record: AuditLog }) {
  if (!hasDiff(record) && !hasSshLog(record)) {
    return <Empty description="暂无详情" className="py-3" />;
  }

  return (
    <div className="flex flex-col gap-3">
      {hasDiff(record) && (
        <div>
          <div className="mb-1.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
            变更详情
          </div>
          <pre className="m-0 max-h-[240px] overflow-y-auto rounded-[6px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] p-2.5 font-mono text-[12px] leading-relaxed text-[var(--np-text-primary)]">
            {JSON.stringify(record.diff, null, 2)}
          </pre>
        </div>
      )}
      {hasSshLog(record) && (
        <div>
          <div className="mb-1.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
            SSH 执行日志
          </div>
          <SshLogPane correlationId={record.correlationId!} />
        </div>
      )}
    </div>
  );
}

export default function AuditLogsPage() {
  const { isMobile } = useIsMobile();
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const pageSize = 20;

  const { data, isLoading, isError } = useQuery({
    queryKey: ['audit-logs', page, actionFilter],
    queryFn: () =>
      auditApi.list(page, pageSize, actionFilter || undefined).then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (isError) toast.error('加载审计日志失败');
  }, [isError]);

  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const colSpan = isMobile ? 5 : 7;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <>
      <PageHeader
        title="审计日志"
        extra={
          <div className="w-[160px]">
            <Select
              ariaLabel="筛选动作类型"
              value={actionFilter}
              placeholder="筛选动作类型"
              onValueChange={(v) => {
                setActionFilter(v ?? '');
                setPage(1);
              }}
              options={ACTION_OPTIONS}
            />
          </div>
        }
      />

      {/* 轻量快捷动作筛选胶囊（核心记录保持高密度可扫描表格） */}
      <div
        role="group"
        aria-label="快捷筛选动作"
        className="mb-3 flex flex-wrap items-center gap-1.5"
      >
        {QUICK_FILTER_ACTIONS.map((code) => {
          const active = actionFilter === code;
          return (
            <button
              key={code || 'all'}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setActionFilter(code);
                setPage(1);
              }}
              className={cn(
                'cursor-pointer rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors',
                active
                  ? 'border-[var(--np-accent)] bg-[var(--np-accent-subtle)] text-[var(--np-accent)]'
                  : 'border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)]',
              )}
            >
              {code ? (ACTION_LABEL[code] ?? code) : '全部'}
            </button>
          );
        })}
      </div>

      {isLoading && !data ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]">
          <EmptyState
            title="暂无审计日志"
            description={actionFilter ? '当前筛选条件下没有记录' : '还没有任何操作记录'}
            actionLabel={actionFilter ? '清除筛选' : undefined}
            onAction={
              actionFilter
                ? () => {
                    setActionFilter('');
                    setPage(1);
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <div className="w-full overflow-hidden rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]">
          <div className="w-full overflow-x-auto">
            <table
              aria-label="审计日志列表"
              className="w-full border-collapse text-left text-[12.5px] text-[var(--np-text-primary)]"
            >
              <thead>
                <tr className="border-b border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]">
                  <th className="w-9 px-2 py-2.5" aria-label="展开" />
                  <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                    操作人
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                    动作
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                    {isMobile ? '资源' : '资源类型'}
                  </th>
                  {!isMobile && (
                    <>
                      <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                        资源 ID
                      </th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                        IP
                      </th>
                    </>
                  )}
                  <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                    时间
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((record) => {
                  const expandable = hasDiff(record) || hasSshLog(record);
                  const expanded = expandedIds.has(record.id);
                  return (
                    <Fragment key={record.id}>
                      <tr className="border-b border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] last:border-b-0 transition-colors hover:bg-[var(--np-bg-surface-2)]">
                        <td className="px-2 py-1.5 text-center">
                          {expandable && (
                            <button
                              type="button"
                              aria-label={expanded ? '收起详情' : '展开详情'}
                              aria-expanded={expanded}
                              onClick={() => toggleExpand(record.id)}
                              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[5px] text-[var(--np-text-muted)] transition-colors hover:bg-[var(--np-bg-surface-3)] hover:text-[var(--np-text-primary)]"
                            >
                              {expanded ? (
                                <ChevronDown className="size-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronRightIcon className="size-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--np-text-primary)]">
                          {record.actor?.username ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5">
                          <Badge
                            variant={ACTION_VARIANT[record.action] ?? 'neutral'}
                            title={record.action}
                          >
                            {ACTION_LABEL[record.action] ?? record.action}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--np-text-secondary)]">
                          {record.resource}
                        </td>
                        {!isMobile && (
                          <>
                            <td className="whitespace-nowrap px-3 py-1.5">
                              {record.resourceId ? (
                                <code
                                  title={record.resourceId}
                                  className="inline-block max-w-[140px] truncate rounded-[4px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 align-middle font-mono text-[11px] text-[var(--np-text-secondary)]"
                                >
                                  {record.resourceId.length > 16
                                    ? `${record.resourceId.slice(0, 8)}…`
                                    : record.resourceId}
                                </code>
                              ) : (
                                <span className="text-[var(--np-text-muted)]">—</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[12px] text-[var(--np-text-secondary)] tabular-nums">
                              {record.ip ?? '—'}
                            </td>
                          </>
                        )}
                        <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[12px] text-[var(--np-text-secondary)] tabular-nums">
                          {new Date(record.timestamp).toLocaleString('zh-CN')}
                        </td>
                      </tr>
                      {expandable && expanded && (
                        <tr className="border-b border-[var(--np-border-subtle)] bg-[var(--np-bg-canvas)] last:border-b-0">
                          <td colSpan={colSpan} className="px-4 py-3">
                            <ExpandedRowContent record={record} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] px-3 py-2 text-[12px] text-[var(--np-text-secondary)] tabular-nums">
            <span>共 {total} 条</span>
            {pageCount > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="上一页"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] transition-colors hover:border-[var(--np-border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <span className="min-w-[54px] text-center font-mono text-[12px] text-[var(--np-text-primary)]">
                  {page} / {pageCount}
                </span>
                <button
                  type="button"
                  aria-label="下一页"
                  disabled={page >= pageCount}
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] transition-colors hover:border-[var(--np-border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
