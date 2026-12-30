'use client';

import { Button, Dropdown, Tooltip } from 'antd';
import {
  CheckCircle2,
  CloudDownload,
  FileText,
  MoreHorizontal,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import StatusTag from '@/components/common/StatusTag';
import { LatencyBar, ProgressRing } from '@/components/ui/atoms';
import { formatTimeAgo } from '@/lib/format';
import { heartbeatColor, statusColors } from '@/theme/semantic';
import { cn } from '@/lib/utils';
import type { Server } from '@/types/api';

function GfwIcon({ gfwBlocked }: { gfwBlocked: boolean | null | undefined }) {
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

interface Props {
  server: Server;
  testingSsh: boolean;
  onEdit: (server: Server) => void;
  onInstall: (server: Server) => void;
  onDelete: (server: Server) => void;
  onForceDelete: (server: Server) => void;
  onTestSsh: (server: Server) => void;
}

/** 等高遥测服务器卡片：3×44px 圆环仪表 + 延迟条 + 最多 2 枚标签（+N） */
export default function ServerCard({
  server,
  testingSsh,
  onEdit,
  onInstall,
  onDelete,
  onForceDelete,
  onTestSsh,
}: Props) {
  const router = useRouter();
  const isDeleting = server.status === 'DELETING';
  const hasDeleteError = server.status === 'ERROR' && !!server.deleteError;
  const allTags = [...server.tags, ...(server.autoTags ?? [])];
  const visibleTags = allTags.slice(0, 2);
  const extraTagCount = allTags.length - visibleTags.length;

  const gauges = [
    { key: 'cpu', label: 'CPU', value: server.cpuUsage },
    { key: 'mem', label: '内存', value: server.memUsage },
    { key: 'disk', label: '磁盘', value: server.diskUsage },
  ];

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={() => router.push(`/servers/${server.id}`)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          router.push(`/servers/${server.id}`);
        }
      }}
      style={{ boxShadow: 'var(--np-shadow-card)' }}
      className={cn(
        'flex h-full cursor-pointer flex-col rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-4 transition-colors hover:border-[var(--np-border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
        isDeleting && 'opacity-65',
      )}
    >
      {/* 标题行（移动端纵向堆叠，零名称/IP 碰撞） */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 items-center gap-1.5">
            {server.countryCode && (
              <span
                className={`fi fi-${server.countryCode.toLowerCase()} fis h-4 w-4 shrink-0 rounded-full`}
                aria-hidden="true"
              />
            )}
            <Tooltip title={server.name}>
              <span className="min-w-0 truncate text-[14px] font-semibold text-[var(--np-text-primary)]">
                {server.name}
              </span>
            </Tooltip>
            {server.notes && (
              <Tooltip title={server.notes}>
                <FileText
                  size={12}
                  className="shrink-0 text-[var(--np-text-muted)]"
                  aria-label="有备注"
                />
              </Tooltip>
            )}
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-mono text-[12px] tabular-nums text-[var(--np-text-secondary)]">
              {server.ip}
            </span>
            <GfwIcon gfwBlocked={server.ipCheck?.gfwBlocked} />
          </div>
          {(server.region || server.provider) && (
            <span className="truncate text-[11.5px] text-[var(--np-text-muted)]">
              {[server.region, server.provider].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>

        {!isDeleting && !hasDeleteError && (
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'edit',
                  icon: <Pencil size={13} />,
                  label: '编辑',
                  onClick: (info) => {
                    info.domEvent.stopPropagation();
                    onEdit(server);
                  },
                },
                {
                  key: 'ssh',
                  icon: <CheckCircle2 size={13} />,
                  label: testingSsh ? '测试中...' : '测试 SSH',
                  disabled: testingSsh,
                  onClick: (info) => {
                    info.domEvent.stopPropagation();
                    onTestSsh(server);
                  },
                },
                {
                  key: 'install',
                  icon: <CloudDownload size={13} />,
                  label: '安装 / 更新 Agent',
                  onClick: (info) => {
                    info.domEvent.stopPropagation();
                    onInstall(server);
                  },
                },
                { type: 'divider' },
                {
                  key: 'delete',
                  icon: <Trash2 size={13} />,
                  label: '删除',
                  danger: true,
                  onClick: (info) => {
                    info.domEvent.stopPropagation();
                    onDelete(server);
                  },
                },
              ],
            }}
          >
            <Button
              size="small"
              type="text"
              aria-label={`操作 ${server.name}`}
              icon={<MoreHorizontal size={15} />}
              style={{ flexShrink: 0 }}
              onClick={(e) => e.stopPropagation()}
            />
          </Dropdown>
        )}
      </div>

      {/* 状态 + 心跳 */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusTag status={server.status} />
          {server.credentialsDestroyed && (
            <span className="rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-heat-timeout)] px-2 py-0.5 text-[11.5px] text-[var(--np-text-primary)]">
              凭证已销毁
            </span>
          )}
        </div>
        <span
          className="text-[11.5px] tabular-nums"
          style={{ color: heartbeatColor(server.lastSeenAt) }}
        >
          {formatTimeAgo(server.lastSeenAt, '从未连接')}
        </span>
      </div>

      {/* 3× 44px 圆环仪表 */}
      <div className="mb-3 grid grid-cols-3 gap-2 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2 py-2.5">
        {gauges.map((g) => (
          <div key={g.key} className="flex flex-col items-center gap-1">
            <div className="relative flex h-11 w-11 items-center justify-center">
              <ProgressRing value={g.value} size={44} strokeWidth={3.5} label={g.label} />
              <span className="pointer-events-none absolute font-mono text-[11.5px] font-medium tabular-nums text-[var(--np-text-primary)]">
                {g.value != null ? `${Math.round(g.value)}` : '—'}
              </span>
            </div>
            <span className="text-[11.5px] text-[var(--np-text-muted)]">{g.label}</span>
          </div>
        ))}
      </div>

      {/* 延迟信号条 */}
      <div className="mb-2 flex items-center justify-between gap-2 text-[11.5px] text-[var(--np-text-muted)]">
        <span>延迟</span>
        <LatencyBar ms={server.pingMs} maxMs={250} />
      </div>

      {/* 标签（最多 2 枚 +N） */}
      {visibleTags.length > 0 && (
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-2">
          {visibleTags.map((tag) => (
            <span
              key={tag}
              className="max-w-[110px] truncate rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11.5px] text-[var(--np-text-secondary)]"
            >
              {tag}
            </span>
          ))}
          {extraTagCount > 0 && (
            <Tooltip title={allTags.slice(2).join('、')}>
              <span className="rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11.5px] text-[var(--np-text-muted)]">
                +{extraTagCount}
              </span>
            </Tooltip>
          )}
        </div>
      )}

      {/* 删除中 / 删除失败操作区 */}
      {isDeleting && (
        <div className="mt-auto pt-3">
          <Button
            size="small"
            onClick={(event) => {
              event.stopPropagation();
              onForceDelete(server);
            }}
          >
            移出列表
          </Button>
        </div>
      )}
      {hasDeleteError && (
        <div
          className="mt-auto border-t border-[var(--np-border-subtle)] pt-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-1.5 text-[11.5px]" style={{ color: statusColors.error }}>
            节点清理失败，请重试或强制删除
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="small" danger onClick={() => onDelete(server)}>
              重试删除
            </Button>
            <Button size="small" onClick={() => onForceDelete(server)}>
              强制删除
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
