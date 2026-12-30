import dayjs from '@/lib/dayjs';

/** 速率（B/s）→ 可读文本（KB/s 或 MB/s） */
export function formatRate(bytes: number | string | null | undefined): string {
  if (bytes == null || bytes === '') return '—';
  const n = typeof bytes === 'string' ? Number(bytes) : bytes;
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return `${Math.round(n)} B/s`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB/s`;
  return `${(n / 1024 / 1024).toFixed(1)} MB/s`;
}

/** 字节数（兼容 BigInt 字符串）→ 可读容量文本 */
export function formatBytes(bytes: number | string | null | undefined): string {
  if (bytes == null || bytes === '') return '—';
  const n = typeof bytes === 'string' ? Number(bytes) : bytes;
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n < 1024 ** 4) return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
  return `${(n / 1024 ** 4).toFixed(2)} TB`;
}

/** ISO 时间戳 → 相对中文时间 */
export function formatTimeAgo(iso: string | null | undefined, fallback = '从未'): string {
  if (!iso) return fallback;
  return dayjs(iso).fromNow();
}
