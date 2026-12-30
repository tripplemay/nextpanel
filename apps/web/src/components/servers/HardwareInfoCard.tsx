'use client';

import { Alert } from '@/components/ui/display';
import { Cpu, MemoryStick, HardDrive } from 'lucide-react';
import Link from 'next/link';
import dayjs from '@/lib/dayjs';
import AppCard from '@/components/common/AppCard';
import { StatusDotLabel, type StatusTone } from '@/components/ui/atoms';
import { usageColor } from '@/theme/semantic';
import type { Server, SystemInfoField } from '@/types/api';

const STALE_MS = 2 * 60 * 60 * 1000;

function supportsInventory(version: string | null): boolean | null {
  const match = version?.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return Number(match[1]) > 1 || (Number(match[1]) === 1 && Number(match[2]) >= 9);
}

function formatCapacity(value: string | number): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '未获取';
  const unit = value >= 1024 ** 4 ? 'TiB' : value >= 1024 ** 3 ? 'GiB' : 'MiB';
  const divisor = unit === 'TiB' ? 1024 ** 4 : unit === 'GiB' ? 1024 ** 3 : 1024 ** 2;
  return `${(value / divisor).toFixed(2)} ${unit}`;
}

function MetaChip({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2">
      <span className="text-[11.5px] text-[var(--np-text-muted)]">{label}</span>
      <div className="min-w-0 break-words text-[12.5px] text-[var(--np-text-primary)] [overflow-wrap:anywhere]">
        {value}
      </div>
    </div>
  );
}

function EstimateBar({ percent }: { percent: number | null | undefined }) {
  if (percent == null || !Number.isFinite(percent)) return null;
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="mt-2">
      <div className="mb-1 flex items-center justify-between text-[11.5px] text-[var(--np-text-muted)]">
        <span>实时占比估算</span>
        <span className="font-mono tabular-nums text-[var(--np-text-secondary)]">
          {Math.round(clamped)}%
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--np-bg-surface-1)]">
        <div
          className="h-full rounded-full transition-[width] duration-200"
          style={{ width: `${clamped}%`, background: usageColor(clamped) }}
        />
      </div>
    </div>
  );
}

export default function HardwareInfoCard({
  server,
  refreshError = false,
}: {
  server: Server;
  refreshError?: boolean;
}) {
  const info = server.systemInfo;
  const supported = supportsInventory(server.agentVersion);
  const freshHeartbeat = !!server.lastSeenAt && Date.now() - Date.parse(server.lastSeenAt) <= 120_000;
  const offline = server.status !== 'ONLINE' || !freshHeartbeat;
  const stale =
    !!info &&
    (!Number.isFinite(Date.parse(info.collectedAt)) || Date.now() - Date.parse(info.collectedAt) > STALE_MS);
  const fields = info?.schemaVersion === 1 ? info.fields : {};
  const missingFields = info?.schemaVersion === 1 ? info.missingFields : [];
  const partial = missingFields.length > 0;

  const renderField = (key: SystemInfoField, capacity = false, mono = false) => {
    const entry = fields[key];
    if (!entry) {
      return (
        <span className="text-[var(--np-text-muted)]">
          {key.startsWith('virtualization') ? '未知' : '未获取'}
        </span>
      );
    }
    const old = missingFields.includes(key);
    const value = capacity ? formatCapacity(entry.value) : String(entry.value);
    return (
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <span className={mono ? 'font-mono tabular-nums' : undefined}>{value}</span>
        {old && (
          <div className="mt-0.5 font-sans text-[11.5px] font-normal text-[var(--np-status-warn)]">
            本次未获取；上次成功 {dayjs(entry.collectedAt).format('YYYY-MM-DD HH:mm')}
          </div>
        )}
      </div>
    );
  };

  const archStale = missingFields.includes('architecture');
  const rootFsStale = missingFields.includes('rootFsType');
  const virtualGuest =
    fields.virtualizationRole?.value === 'guest' &&
    ['kvm', 'qemu', 'xen', 'vmware', 'microsoft', 'virtualbox', 'parallels'].includes(
      String(fields.virtualizationSystem?.value),
    ) &&
    !missingFields.some((key) => ['virtualizationRole', 'virtualizationSystem'].includes(key));

  const statusTone: StatusTone = offline || stale || partial ? 'warn' : 'online';
  const statusLabel = offline
    ? '离线 / 心跳未确认'
    : stale
      ? '配置信息已过期'
      : partial
        ? '部分信息未获取'
        : '采集正常';

  return (
    <AppCard title="硬件与系统" size="small">
      <div className="flex w-full min-w-0 flex-col gap-4">
        {refreshError && <Alert variant="warning" showIcon title="详情刷新失败，当前显示缓存数据" />}
        {!info ? (
          <Alert
            variant="info"
            showIcon
            title={
              supported === false
                ? '当前 Agent 尚不支持硬件信息'
                : supported === true
                  ? '等待首次采集'
                  : '等待 Agent 上报硬件信息'
            }
            description={
              <>
                {supported === false
                  ? '需要支持硬件采集的 Agent 1.9.0 或更高版本。'
                  : '配置由 Agent 自动采集，不依赖 SSH 凭证。'}{' '}
                <Link href="/servers" className="text-[var(--np-accent)] hover:underline">
                  前往服务器列表管理 Agent
                </Link>
              </>
            }
          />
        ) : info.schemaVersion !== 1 ? (
          <Alert variant="warning" showIcon title="当前面板不支持此硬件信息格式，请升级面板" />
        ) : (
          <>
            {/* 采集状态行 */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px]">
              <StatusDotLabel tone={statusTone} label={statusLabel} pill />
              <span
                className="tabular-nums text-[var(--np-text-secondary)]"
                title={dayjs(info.collectedAt).format('YYYY-MM-DD HH:mm:ss')}
              >
                最近采集：{dayjs(info.collectedAt).fromNow()}
              </span>
              <span className="font-mono tabular-nums text-[var(--np-text-muted)]">
                接收：{dayjs(info.receivedAt).format('MM-DD HH:mm')}
              </span>
            </div>

            {(offline || stale || partial) && (
              <Alert
                variant="warning"
                showIcon
                title={
                  offline
                    ? '显示最后一次采集结果，不代表当前配置已确认'
                    : stale
                      ? '超过 2 小时未收到新配置，心跳在线不代表配置最新'
                      : '未获取的字段显示为空；保留的旧值单独标注原采集时间'
                }
              />
            )}

            {/* CPU / 内存 / 根文件系统 3 列规格瓦片 */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {/* CPU */}
              <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                    <Cpu size={14} className="text-[var(--chart-1)]" aria-hidden="true" />
                    CPU
                  </div>
                  {fields.architecture && !archStale && (
                    <span className="rounded border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-1.5 py-0.5 font-mono text-[11.5px] text-[var(--np-text-secondary)]">
                      {String(fields.architecture.value)}
                    </span>
                  )}
                </div>
                <div className="min-w-0 text-[13px] font-medium text-[var(--np-text-primary)] [overflow-wrap:anywhere]">
                  {renderField('cpuModel')}
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--np-border-subtle)] pt-2 text-[12px]">
                  <span className="text-[var(--np-text-muted)]">
                    {virtualGuest ? 'vCPU 数' : '逻辑 CPU 数'}
                  </span>
                  <div className="font-mono font-medium tabular-nums text-[var(--np-text-primary)]">
                    {renderField('cpuLogicalCores', false, true)}
                  </div>
                </div>
                {(!fields.architecture || archStale) && (
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px]">
                    <span className="shrink-0 text-[var(--np-text-muted)]">架构</span>
                    <div className="min-w-0 text-right">{renderField('architecture', false, true)}</div>
                  </div>
                )}
              </div>

              {/* 内存 */}
              <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] p-3.5">
                <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                  <MemoryStick size={14} className="text-[var(--chart-2)]" aria-hidden="true" />
                  内存
                </div>
                <div className="text-[12px] text-[var(--np-text-muted)]">系统可见总量</div>
                <div className="font-mono text-[20px] font-semibold leading-tight tabular-nums text-[var(--np-text-primary)]">
                  {renderField('memoryTotalBytes', true, true)}
                </div>
                <div className="mt-auto">
                  <EstimateBar percent={server.memUsage} />
                </div>
              </div>

              {/* 根文件系统 / */}
              <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                    <HardDrive size={14} className="text-[var(--chart-3)]" aria-hidden="true" />
                    根文件系统 /
                  </div>
                  {fields.rootFsType && !rootFsStale && (
                    <span className="rounded border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-1.5 py-0.5 font-mono text-[11.5px] text-[var(--np-text-secondary)]">
                      {String(fields.rootFsType.value)}
                    </span>
                  )}
                </div>
                <div className="text-[12px] text-[var(--np-text-muted)]">容量</div>
                <div className="font-mono text-[20px] font-semibold leading-tight tabular-nums text-[var(--np-text-primary)]">
                  {renderField('rootTotalBytes', true, true)}
                </div>
                {(!fields.rootFsType || rootFsStale) && (
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px]">
                    <span className="shrink-0 text-[var(--np-text-muted)]">文件系统</span>
                    <div className="min-w-0 text-right">{renderField('rootFsType', false, true)}</div>
                  </div>
                )}
                <div className="mt-auto">
                  <EstimateBar percent={server.diskUsage} />
                </div>
              </div>
            </div>

            {/* 系统环境元数据 */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              <MetaChip label="发行版" value={renderField('osName')} />
              <MetaChip label="系统版本" value={renderField('osVersion', false, true)} />
              <MetaChip label="内核" value={renderField('kernelVersion', false, true)} />
              <MetaChip label="虚拟化" value={renderField('virtualizationSystem')} />
              <MetaChip label="虚拟化角色" value={renderField('virtualizationRole')} />
            </div>

            <div className="text-[12px] leading-relaxed text-[var(--np-text-muted)]">
              来源：服务器 Agent <span className="font-mono">{info.agentVersion}</span>
              ；启动时及每小时采集。仅代表操作系统可见资源，容器内不代表配额；根文件系统容量不等于整机磁盘总量。
            </div>
          </>
        )}
      </div>
    </AppCard>
  );
}
