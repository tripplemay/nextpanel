import dayjs from '@/lib/dayjs';

/**
 * 语义状态色 —— 绑定 globals.css `--np-status-*` CSS 变量，
 * 亮/暗双主题自动切换并均满足 WCAG 2.2 AA（>= 4.64:1）。
 */
export const statusColors = {
  success: 'var(--np-status-online)',
  warning: 'var(--np-status-warn)',
  error: 'var(--np-status-error)',
  info: 'var(--np-status-info)',
  neutral: 'var(--np-status-idle)',
} as const;

/**
 * 白字实底按钮专用语义色（亮/暗双主题下与 `#ffffff` 均 >= 5.18:1，
 * 避免暗色主题下 `--np-status-online` 变亮导致白字对比度跌至 2.41:1）。
 */
export const solidStatusColors = {
  success: '#027e47',
} as const;

/** CPU/内存/磁盘使用率 → 颜色 */
export function usageColor(pct: number | null | undefined): string {
  if (pct == null) return statusColors.info;
  if (pct < 70) return statusColors.success;
  if (pct < 90) return statusColors.warning;
  return statusColors.error;
}

/** ping 延迟（ms）→ 颜色 */
export function pingColor(ms: number | null | undefined): string {
  if (ms == null) return statusColors.neutral;
  if (ms <= 50) return statusColors.success;
  if (ms <= 150) return statusColors.warning;
  return statusColors.error;
}

/** 最后心跳时间 → 颜色 */
export function heartbeatColor(lastSeenAt: string | null | undefined): string {
  if (!lastSeenAt) return statusColors.neutral;
  const diffMin = dayjs().diff(dayjs(lastSeenAt), 'minute');
  if (diffMin <= 5) return statusColors.success;
  if (diffMin <= 30) return statusColors.warning;
  return statusColors.error;
}
