'use client';

import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { operationLogsApi } from '@/lib/api';
import LogTerminal from '@/components/common/LogTerminal';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Accordion } from '@/components/ui/disclosure';
import { Badge, Empty, Spinner } from '@/components/ui/display';
import type { Node, OperationLogEntry } from '@/types/api';

interface Props {
  node: Node | null;
  onClose: () => void;
}

function formatDuration(ms: number | null): string {
  if (ms === null) return '-';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function LogText({ logId }: { logId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['operation-log', logId],
    queryFn: () => operationLogsApi.getLog(logId).then((r) => r.data),
  });

  if (isLoading) return <Spinner size="sm" />;
  if (!data?.log) {
    return <span className="text-[12.5px] text-[var(--np-text-muted)]">暂无日志内容</span>;
  }

  return (
    <LogTerminal
      lines={data.log.split('\n')}
      minHeight={0}
      maxHeight={400}
      style={{ fontSize: 12, padding: 12, borderRadius: 4 }}
    />
  );
}

export default function DeployLogModal({ node, onClose }: Props) {
  const { data: entries, isLoading } = useQuery({
    queryKey: ['operation-logs', 'node', node?.id],
    queryFn: () => operationLogsApi.listByResource('node', node!.id).then((r) => r.data),
    enabled: !!node,
  });

  const items = (entries ?? []).map((entry: OperationLogEntry) => {
    const opLabel =
      entry.operation === 'DEPLOY'
        ? '部署'
        : entry.operation === 'UNDEPLOY'
          ? '删除'
          : entry.operation;
    const opVariant =
      entry.operation === 'DEPLOY'
        ? 'info'
        : entry.operation === 'UNDEPLOY'
          ? 'warning'
          : 'neutral';
    const time = new Date(entry.createdAt).toLocaleString('zh-CN');

    return {
      key: entry.id,
      label: (
        <div className="flex flex-wrap items-center gap-2">
          {entry.success ? (
            <CheckCircle2
              className="size-3.5 shrink-0 text-[var(--np-status-online)]"
              aria-hidden="true"
            />
          ) : (
            <XCircle
              className="size-3.5 shrink-0 text-[var(--np-status-error)]"
              aria-hidden="true"
            />
          )}
          <Badge variant={opVariant}>{opLabel}</Badge>
          <span className="text-[13px] text-[var(--np-text-primary)] tabular-nums">{time}</span>
          <span className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--np-text-muted)] tabular-nums">
            <Clock className="size-3" aria-hidden="true" />
            {formatDuration(entry.durationMs)}
          </span>
          {!entry.success && <Badge variant="error">失败</Badge>}
        </div>
      ),
      children: <LogText logId={entry.id} />,
    };
  });

  return (
    <Dialog
      open={!!node}
      title={`操作日志 — ${node?.name ?? ''}`}
      onClose={onClose}
      width={760}
      footer={<Button onClick={onClose}>关闭</Button>}
    >
      {isLoading && (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      )}

      {!isLoading && items.length === 0 && <Empty description="暂无操作日志" />}

      {!isLoading && items.length > 0 && <Accordion items={items} multiple />}
    </Dialog>
  );
}
