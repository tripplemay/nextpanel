'use client';

import { StatusDotLabel, type StatusTone } from '@/components/ui/atoms';

const STATUS_TONE: Record<string, StatusTone> = {
  RUNNING: 'online',
  STOPPED: 'warn',
  ERROR: 'error',
  INACTIVE: 'idle',
  ONLINE: 'online',
  OFFLINE: 'error',
  DELETING: 'info',
  UNKNOWN: 'idle',
  PENDING: 'warn',
  COMPLETED: 'online',
  FAILED: 'error',
  DIRECT_ACCESS: 'idle',
  CDN_ACCESS: 'info',
  ACCESS_UNCONFIRMED: 'idle',
};

const STATUS_LABEL: Record<string, string> = {
  RUNNING: '运行中',
  STOPPED: '已停止',
  ERROR: '异常',
  INACTIVE: '未部署',
  ONLINE: '在线',
  OFFLINE: '离线',
  DELETING: '删除中',
  UNKNOWN: '未知',
  PENDING: '排队中',
  COMPLETED: '已完成',
  FAILED: '失败',
  DIRECT_ACCESS: '直连',
  CDN_ACCESS: 'CDN 保护',
  ACCESS_UNCONFIRMED: '接入方式待确认',
};

interface StatusTagProps {
  status: string;
  /** When false, overrides the status text with a disabled label */
  enabled?: boolean;
  disabledLabel?: string;
}

export default function StatusTag({
  status,
  enabled = true,
  disabledLabel = '已禁用',
}: StatusTagProps) {
  const tone: StatusTone = enabled ? (STATUS_TONE[status] ?? 'idle') : 'idle';
  const label = enabled ? (STATUS_LABEL[status] ?? status) : disabledLabel;
  // 脉冲动画仅用于进行中瞬态（删除中），常驻在线严禁闪烁
  const pulse = enabled && status === 'DELETING';
  return <StatusDotLabel tone={tone} label={label} pulse={pulse} pill />;
}
