'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { ColumnDef } from '@tanstack/react-table';
import { api } from '@/lib/api';
import { StatusDotLabel } from '@/components/ui/atoms';
import { Button } from '@/components/ui/button';
import { DataTable, type DataTableColumnMeta } from '@/components/ui/data-table';
import { Accordion } from '@/components/ui/disclosure';
import { Alert, Badge, Empty } from '@/components/ui/display';
import { Select } from '@/components/ui/select';

interface CleanupTask {
  id: string;
  serverId: string;
  serverName: string;
  nodeName: string;
  role: string;
  state: string;
  attempts: number;
  lastError: string | null;
}
interface Finding {
  id: string;
  serverId: string;
  serviceName: string;
  detail: string;
  lastSeenAt: string;
}
interface Inventory {
  tasks: CleanupTask[];
  findings: Finding[];
  retirements: { id: string; name: string; deleteError: string | null }[];
}

export default function ResourceLifecyclePanel({
  servers,
}: {
  servers: { id: string; name: string }[];
}) {
  const [serverId, setServerId] = useState<string>();
  const qc = useQueryClient();
  const inventory = useQuery({
    queryKey: ['resource-lifecycle'],
    queryFn: async () => (await api.get<Inventory>('/resources')).data,
    refetchInterval: 15000,
  });
  const scan = useMutation({
    mutationFn: (id: string) => api.post(`/resources/servers/${id}/scan`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['resource-lifecycle'] });
      toast.success('资源核对完成；不会自动停止归属不明的服务');
    },
    onError: () => toast.error('资源核对失败，请检查 SSH 连通性或主机身份'),
  });
  const retry = useMutation({
    mutationFn: (id: string) => api.post(`/resources/cleanup/${id}/retry`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['resource-lifecycle'] });
      toast.success('已重新排队，仍会执行身份和归属校验');
    },
    onError: () => toast.error('无法重试该清理任务'),
  });

  const tasks = inventory.data?.tasks ?? [];
  const findings = inventory.data?.findings ?? [];
  const retirements = inventory.data?.retirements ?? [];
  const totalIssues = tasks.length + findings.length + retirements.length;
  const scanServers = [
    ...new Map(
      [
        ...findings.map((f) => ({ id: f.serverId, name: f.serverId })),
        ...tasks.map((t) => ({ id: t.serverId, name: t.serverName })),
        ...retirements,
        ...servers,
      ].map((s) => [s.id, s]),
    ).values(),
  ];

  const taskColumns: ColumnDef<CleanupTask, unknown>[] = [
    {
      id: 'name',
      header: '服务器 / 节点',
      cell: ({ row }) => {
        const t = row.original;
        return (
          <div>
            <Link
              href={`/servers/${t.serverId}`}
              className="font-medium text-[var(--np-accent)] hover:underline"
            >
              {t.serverName}
            </Link>
            <div className="text-[12px] text-[var(--np-text-muted)]">
              {t.nodeName} · {t.role}
            </div>
          </div>
        );
      },
    },
    {
      id: 'state',
      header: '状态',
      cell: ({ row }) => {
        const s = row.original.state;
        const map: Record<string, { tone: 'warn' | 'info' | 'error' | 'idle'; label: string }> = {
          PENDING: { tone: 'warn', label: '等待重试' },
          RUNNING: { tone: 'info', label: '清理中' },
          BLOCKED: { tone: 'error', label: '需人工核对' },
        };
        const cfg = map[s];
        return cfg ? (
          <StatusDotLabel tone={cfg.tone} label={cfg.label} pulse={s === 'RUNNING'} pill />
        ) : (
          <Badge>{s}</Badge>
        );
      },
    },
    {
      id: 'lastError',
      header: '原因',
      cell: ({ row }) => (
        <span className="[overflow-wrap:anywhere] text-[var(--np-text-secondary)]">
          {row.original.lastError ?? '等待执行'}
        </span>
      ),
    },
    {
      id: 'action',
      header: '操作',
      meta: { align: 'right', sticky: 'right' } satisfies DataTableColumnMeta,
      cell: ({ row }) => (
        <Button
          size="sm"
          disabled={row.original.state === 'RUNNING' || retry.isPending}
          onClick={() => retry.mutate(row.original.id)}
        >
          重试
        </Button>
      ),
    },
  ];

  const findingColumns: ColumnDef<Finding, unknown>[] = [
    {
      id: 'serverId',
      header: '服务器',
      cell: ({ row }) => {
        const id = row.original.serverId;
        return (
          <Link
            href={`/servers/${id}`}
            className="font-medium text-[var(--np-accent)] hover:underline"
          >
            {scanServers.find((s) => s.id === id)?.name ?? id}
          </Link>
        );
      },
    },
    {
      id: 'serviceName',
      header: '待核对服务',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] [overflow-wrap:anywhere]">
          {row.original.serviceName}
        </span>
      ),
    },
    {
      id: 'policy',
      header: '处理方式',
      cell: () => '面板无对应节点，需确认归属；未自动停止',
    },
  ];

  return (
    <Accordion
      className="mb-4"
      items={[
        {
          key: 'resources',
          label: (
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-medium text-[var(--np-text-primary)]">部署资源核对</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2 py-0.5 text-[11.5px] tabular-nums text-[var(--np-text-secondary)]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    background:
                      totalIssues > 0 ? 'var(--np-status-warn)' : 'var(--np-status-online)',
                  }}
                />
                待清理 {tasks.length} / 待核对 {findings.length} / 待退役 {retirements.length}
              </span>
              {totalIssues === 0 && !inventory.isError && (
                <span className="text-[11.5px] text-[var(--np-text-muted)]">无待处理项</span>
              )}
            </div>
          ),
          children: (
            <div className="flex flex-col gap-3">
              <Alert
                variant="info"
                title="移出面板不等于远程清理完成"
                description="已授权删除的资源会持久化重试。归属不明的历史服务只报告、不自动停止；重试不会跳过安全校验。"
              />
              {inventory.isError && <Alert variant="error" title="无法读取资源状态" />}
              {retirements.map((s) => (
                <Alert
                  key={s.id}
                  variant={s.deleteError ? 'warning' : 'info'}
                  description={
                    <>
                      <Link
                        href={`/servers/${s.id}`}
                        className="font-medium text-[var(--np-accent)] hover:underline"
                      >
                        {s.name}
                      </Link>
                      ：{s.deleteError ?? '等待清理及最终只读核对；凭证暂时保留'}
                    </>
                  }
                />
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-[240px] max-w-full">
                  <Select
                    ariaLabel="待核对服务器"
                    placeholder="选择服务器"
                    value={serverId}
                    onValueChange={setServerId}
                    options={scanServers.map((s) => ({ value: s.id, label: s.name }))}
                  />
                </div>
                <Button
                  disabled={!serverId}
                  loading={scan.isPending}
                  onClick={() => serverId && scan.mutate(serverId)}
                >
                  只读核对
                </Button>
              </div>
              <DataTable<CleanupTask>
                data={tasks}
                columns={taskColumns}
                getRowId={(t) => t.id}
                pageSize={5}
                compact
                emptyState={<Empty description="暂无待清理任务" />}
              />
              {findings.length > 0 ? (
                <DataTable<Finding>
                  data={findings}
                  columns={findingColumns}
                  getRowId={(f) => f.id}
                  pageSize={5}
                  compact
                  stickyRightCol={false}
                />
              ) : (
                <Empty description="暂未发现归属不明的服务（不代表尚未扫描的服务器已验收）" />
              )}
            </div>
          ),
        },
      ]}
    />
  );
}
