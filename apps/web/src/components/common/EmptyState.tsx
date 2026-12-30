'use client';

import { Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** 统一空状态：单色矢量图标 + 标题 + 描述 + 引导操作按钮 */
export default function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <Inbox className="size-9 text-[var(--np-text-muted)]" strokeWidth={1.4} aria-hidden="true" />
      <div className="text-[14.5px] font-semibold text-[var(--np-text-primary)]">{title}</div>
      {description && (
        <p className="m-0 max-w-md text-[13px] text-[var(--np-text-secondary)]">{description}</p>
      )}
      {onAction && actionLabel && (
        <Button variant="primary" className="mt-2" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
