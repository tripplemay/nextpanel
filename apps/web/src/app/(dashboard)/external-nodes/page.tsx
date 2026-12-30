'use client';

import { useCallback, useMemo, useState } from 'react';
import { Activity, KeyRound, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ColumnDef } from '@tanstack/react-table';
import CredentialDialog from './CredentialDialog';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { externalNodesApi } from '@/lib/api';
import { formatTimeAgo } from '@/lib/format';
import PageHeader from '@/components/common/PageHeader';
import CopyButton from '@/components/common/CopyButton';
import EmptyState from '@/components/common/EmptyState';
import { TableSkeleton } from '@/components/common/skeletons';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tooltip } from '@/components/ui/overlays';
import { DataTable, type DataTableColumnMeta } from '@/components/ui/data-table';
import { LatencyBar, SplitBar, StatusDotLabel } from '@/components/ui/atoms';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { ExternalNode, ConnectivityResult } from '@/types/api';

export default function ExternalNodesPage() {
  const confirm = useConfirm();
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importProtocol, setImportProtocol] = useState<'HTTP' | 'SOCKS5'>('HTTP');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ConnectivityResult>>({});
  const [renameNode, setRenameNode] = useState<ExternalNode | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [credentialNode, setCredentialNode] = useState<ExternalNode | null>(null);
  const closeCredentials = useCallback(() => setCredentialNode(null), []);

  const { data = [], isLoading } = useQuery({
    queryKey: ['external-nodes'],
    queryFn: () => externalNodesApi.list().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  const importMutation = useMutation({
    mutationFn: (text: string) => externalNodesApi.import(text, importProtocol),
    onSuccess: (res) => {
      const { success, failed } = res.data;
      void qc.invalidateQueries({ queryKey: ['external-nodes'] });
      setImportOpen(false);
      setImportText('');
      setImportProtocol('HTTP');
      if (success > 0) {
        toast.success(`导入成功 ${success} 个节点${failed > 0 ? `，${failed} 个解析失败` : ''}`);
      } else {
        toast.warning(`未能解析出有效节点（${failed} 个失败）`);
      }
    },
    onError: () => toast.error('导入失败'),
  });

  const testMutation = useMutation({
    mutationFn: (id: string) => {
      setTestingId(id);
      return externalNodesApi.test(id).then((r) => r.data);
    },
    onSuccess: (res, id) => {
      setTestResults((prev) => ({ ...prev, [id]: res }));
      if (res.reachable) toast.success(res.message);
      else toast.error(res.message);
    },
    onError: () => toast.error('测试失败'),
    onSettled: () => setTestingId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => externalNodesApi.remove(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['external-nodes'] });
      toast.success('已删除');
    },
    onError: () => toast.error('删除失败'),
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => externalNodesApi.rename(id, name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['external-nodes'] });
      setRenameNode(null);
      setRenameValue('');
      toast.success('节点已重命名');
    },
    onError: () => toast.error('重命名失败'),
  });

  const summary = useMemo(() => {
    let reachable = 0;
    let failed = 0;
    let untested = 0;
    const protocols = new Map<string, number>();

    for (const r of data) {
      protocols.set(r.protocol, (protocols.get(r.protocol) ?? 0) + 1);
      const source = testResults[r.id] ?? (r.lastTestedAt ? { reachable: r.lastReachable } : null);
      if (!source) untested++;
      else if (source.reachable) reachable++;
      else failed++;
    }
    return {
      reachable,
      failed,
      untested,
      protocols: [...protocols.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [data, testResults]);

  function openRename(node: ExternalNode) {
    setRenameNode(node);
    setRenameValue(node.name);
  }

  function submitRename() {
    const name = renameValue.trim();
    if (renameNode && name) renameMutation.mutate({ id: renameNode.id, name });
  }

  const columns: ColumnDef<ExternalNode, unknown>[] = useMemo(() => {
    const cols: ColumnDef<ExternalNode, unknown>[] = [
      {
        id: 'name',
        header: '名称',
        meta: { minWidth: 180 } satisfies DataTableColumnMeta,
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate text-[13px] font-medium text-[var(--np-text-primary)]">
              {row.original.name}
            </span>
            <span className="shrink-0 rounded-full border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-px text-[11px] text-[var(--np-text-muted)]">
              外部
            </span>
          </div>
        ),
      },
      {
        id: 'protocol',
        header: '协议',
        meta: { width: 100 } satisfies DataTableColumnMeta,
        cell: ({ row }) => (
          <span className="rounded-[4px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--np-text-primary)]">
            {row.original.protocol}
          </span>
        ),
      },
    ];

    if (!isMobile) {
      cols.push({
        id: 'address',
        header: '地址',
        meta: { minWidth: 190 } satisfies DataTableColumnMeta,
        cell: ({ row }) => {
          const addr = `${row.original.address}:${row.original.port}`;
          return (
            <div className="inline-flex items-center gap-1.5">
              <span className="font-mono text-[12.5px] text-[var(--np-text-primary)] tabular-nums">
                {addr}
              </span>
              <CopyButton text={addr} size="sm" />
            </div>
          );
        },
      });
    }

    cols.push(
      {
        id: 'connectivity',
        header: '连通性',
        meta: { width: 160 } satisfies DataTableColumnMeta,
        cell: ({ row }) => {
          const r = row.original;
          if (testingId === r.id) {
            return <StatusDotLabel tone="info" label="测试中" pulse pill />;
          }
          const res = testResults[r.id];
          const source = res ?? (r.lastTestedAt ? { reachable: r.lastReachable, latency: r.lastLatency, testedAt: r.lastTestedAt } : null);
          if (!source) {
            return <StatusDotLabel tone="idle" label="未测试" className="text-[12px] text-[var(--np-text-muted)]" />;
          }
          return (
            <div className="flex flex-col items-start gap-0.5">
              {source.reachable ? (
                <LatencyBar ms={source.latency} maxMs={300} />
              ) : (
                <StatusDotLabel tone="error" label="失败" className="text-[12px]" />
              )}
              <span className="text-[11px] text-[var(--np-text-muted)] tabular-nums">
                {formatTimeAgo(source.testedAt ?? null, '')}
              </span>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: '操作',
        meta: { width: 185, sticky: 'right', align: 'right' } satisfies DataTableColumnMeta,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="inline-flex items-center gap-1">
              <Tooltip title="验证密码并查看凭据">
                <Button size="iconSm" aria-label="查看节点凭据" icon={<KeyRound className="size-3.5" strokeWidth={1.75} />} onClick={() => setCredentialNode(r)} />
              </Tooltip>
              <Tooltip title="重命名">
                <Button size="iconSm" aria-label="重命名节点" icon={<Pencil className="size-3.5" strokeWidth={1.75} />} onClick={() => openRename(r)} />
              </Tooltip>
              <Tooltip title="测试连通性">
                <Button
                  size="sm"
                  icon={<Activity className="size-3.5" strokeWidth={1.75} />}
                  loading={testingId === r.id}
                  onClick={() => testMutation.mutate(r.id)}
                >
                  测试
                </Button>
              </Tooltip>
              <Button
                size="iconSm"
                variant="dangerOutline"
                aria-label="删除节点"
                icon={<Trash2 className="size-3.5" strokeWidth={1.75} />}
                onClick={() => {
                  void confirm({
                    title: '确认删除该节点？',
                    confirmText: '删除',
                    cancelText: '取消',
                    danger: true,
                    onConfirm: () => deleteMutation.mutateAsync(r.id),
                  });
                }}
              />
            </div>
          );
        },
      },
    );

    return cols;
  }, [isMobile, testingId, testResults, confirm, deleteMutation, testMutation]);

  return (
    <>
      <PageHeader
        title="外部节点"
        addLabel="导入节点"
        onAdd={() => setImportOpen(true)}
      />

      {!isLoading && data.length > 0 && (
        <div
          className="mb-4 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-4 py-3"
          style={{ boxShadow: 'var(--np-shadow-card)' }}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[var(--np-text-primary)] tabular-nums">
                共 {data.length} 个外部节点
              </span>
              {summary.protocols.map(([proto, count]) => (
                <span
                  key={proto}
                  className="rounded-[4px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-px font-mono text-[11px] text-[var(--np-text-secondary)] tabular-nums"
                >
                  {proto} ×{count}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 tabular-nums text-[var(--np-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[var(--np-status-online)]" aria-hidden="true" />
                可达 <strong className="font-medium text-[var(--np-text-primary)]">{summary.reachable}</strong>
              </span>
              {summary.failed > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-[var(--np-status-error)]" aria-hidden="true" />
                  失败 <strong className="font-medium text-[var(--np-text-primary)]">{summary.failed}</strong>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[var(--np-status-idle)]" aria-hidden="true" />
                未测试 <strong className="font-medium text-[var(--np-text-primary)]">{summary.untested}</strong>
              </span>
            </div>
          </div>
          <SplitBar
            height={5}
            total={data.length}
            ariaLabel="外部节点连通性分布"
            segments={[
              { key: 'ok', value: summary.reachable, color: 'var(--np-status-online)', label: '可达' },
              { key: 'fail', value: summary.failed, color: 'var(--np-status-error)', label: '失败' },
              { key: 'idle', value: summary.untested, color: 'var(--np-status-idle)', label: '未测试' },
            ]}
          />
        </div>
      )}

      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : data.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]">
          <EmptyState
            title="暂无外部节点"
            description="导入订阅链接或节点 URI，将第三方节点纳入统一管理与连通性测试"
            actionLabel="导入节点"
            onAction={() => setImportOpen(true)}
          />
        </div>
      ) : (
        <DataTable
          data={data}
          columns={columns}
          getRowId={(r) => r.id}
          pageSize={10}
          ariaLabel="外部节点列表"
        />
      )}

      {credentialNode && <CredentialDialog key={credentialNode.id} node={credentialNode} onClose={closeCredentials} />}

      <Dialog
        open={importOpen}
        title="导入节点"
        width={560}
        onClose={() => { setImportOpen(false); setImportText(''); setImportProtocol('HTTP'); }}
        footer={
          <>
            <Button variant="outline" onClick={() => { setImportOpen(false); setImportText(''); setImportProtocol('HTTP'); }}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={importMutation.isPending}
              disabled={!importText.trim()}
              onClick={() => { if (importText.trim()) importMutation.mutate(importText.trim()); }}
            >
              导入
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          <p className="m-0 text-[13px] text-[var(--np-text-secondary)]">
            支持订阅链接、Base64 订阅内容、节点 URI，以及 MiyaIP 四段格式（主机:端口:账号:密码）。无 scheme 的 MiyaIP 条目按所选协议导入。
          </p>
          <Select
            ariaLabel="MiyaIP 无 scheme 协议"
            value={importProtocol}
            onValueChange={(val) => setImportProtocol((val ?? 'HTTP') as 'HTTP' | 'SOCKS5')}
            options={[
              { label: 'MiyaIP 无 scheme：HTTP', value: 'HTTP' },
              { label: 'MiyaIP 无 scheme：SOCKS5', value: 'SOCKS5' },
            ]}
          />
          <Textarea
            rows={8}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={`https://example.com/sub/token\n或\nvmess://...\nvless://...\nsocks://...`}
            className="font-mono text-[12px]"
          />
        </div>
      </Dialog>

      <Dialog
        open={!!renameNode}
        title="重命名节点"
        onClose={() => { setRenameNode(null); setRenameValue(''); }}
        footer={
          <>
            <Button variant="outline" disabled={renameMutation.isPending} onClick={() => { setRenameNode(null); setRenameValue(''); }}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={renameMutation.isPending}
              disabled={!renameValue.trim()}
              onClick={submitRename}
            >
              确定
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1">
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && renameValue.trim()) {
                e.preventDefault();
                submitRename();
              }
            }}
            placeholder="节点名称"
            maxLength={100}
            autoFocus
          />
          <span className="text-right font-mono text-[11.5px] text-[var(--np-text-muted)] tabular-nums">
            {renameValue.length} / 100
          </span>
        </div>
      </Dialog>
    </>
  );
}
