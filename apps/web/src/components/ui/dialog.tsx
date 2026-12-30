'use client';

import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface DialogProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  /** Desktop max width in px (default 520) */
  width?: number;
  closable?: boolean;
  maskClosable?: boolean;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

function shouldPreventDismiss(
  next: boolean,
  eventDetails: { reason: string; event: Event; cancel: () => void },
  maskClosable: boolean,
): boolean {
  if (next) return false;
  if (!maskClosable && eventDetails.reason === 'outside-press') {
    eventDetails.cancel();
    return true;
  }
  if (
    eventDetails.reason === 'escape-key' &&
    (eventDetails.event.defaultPrevented ||
      (typeof document !== 'undefined' &&
        document.querySelector('[role="listbox"]') !== null))
  ) {
    eventDetails.cancel();
    return true;
  }
  return false;
}

/** 居中模态弹窗（Base UI Dialog，自带 accessible Title、Esc/Backdrop 关闭与动画） */
export function Dialog({
  open,
  onOpenChange,
  onClose,
  title,
  description,
  footer,
  width = 520,
  closable = true,
  maskClosable = true,
  className,
  bodyClassName,
  children,
}: DialogProps) {
  const handleChange = (
    next: boolean,
    eventDetails: { reason: string; event: Event; cancel: () => void },
  ) => {
    if (shouldPreventDismiss(next, eventDetails, maskClosable)) return;
    onOpenChange?.(next);
    if (!next) onClose?.();
  };

  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={handleChange}
      disablePointerDismissal={!maskClosable}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-[1000] bg-black/40 transition-opacity duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 dark:bg-black/65" />
        <BaseDialog.Popup
          style={{ maxWidth: `min(${width}px, calc(100vw - 24px))`, boxShadow: 'var(--np-shadow-overlay)' }}
          className={cn(
            'fixed top-1/2 left-1/2 z-[1001] flex max-h-[90vh] w-full -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[12px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] text-[var(--np-text-primary)] outline-none transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.16,1,0.3,1)] data-[ending-style]:scale-[0.96] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.96] data-[starting-style]:opacity-0',
            className,
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--np-border-subtle)] px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <BaseDialog.Title className="m-0 text-[15px] font-semibold leading-snug text-[var(--np-text-primary)]">
                {title}
              </BaseDialog.Title>
              {description && (
                <BaseDialog.Description className="mt-1 mb-0 text-[12.5px] text-[var(--np-text-secondary)]">
                  {description}
                </BaseDialog.Description>
              )}
            </div>
            {closable && (
              <BaseDialog.Close
                aria-label="关闭"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--np-text-muted)] transition-colors hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--np-accent)]"
              >
                <X className="size-4" aria-hidden="true" />
              </BaseDialog.Close>
            )}
          </div>

          <div className={cn('min-h-0 flex-1 overflow-y-auto px-5 py-4', bodyClassName)}>
            {children}
          </div>

          {footer !== undefined && footer !== null && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]/50 px-5 py-3">
              {footer}
            </div>
          )}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

export interface DrawerProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  placement?: 'right' | 'left' | 'bottom';
  /** Desktop width for left/right drawer (px) */
  width?: number;
  closable?: boolean;
  maskClosable?: boolean;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

/** 停靠抽屉（Base UI Dialog，支持左/右/底三方向，自带 accessible Title） */
export function Drawer({
  open,
  onOpenChange,
  onClose,
  title,
  description,
  footer,
  placement = 'right',
  width = 560,
  closable = true,
  maskClosable = true,
  className,
  bodyClassName,
  children,
}: DrawerProps) {
  const handleChange = (
    next: boolean,
    eventDetails: { reason: string; event: Event; cancel: () => void },
  ) => {
    if (shouldPreventDismiss(next, eventDetails, maskClosable)) return;
    onOpenChange?.(next);
    if (!next) onClose?.();
  };

  const placementClass =
    placement === 'left'
      ? 'inset-y-0 left-0 h-full border-r data-[starting-style]:-translate-x-full data-[ending-style]:-translate-x-full'
      : placement === 'bottom'
        ? 'inset-x-0 bottom-0 max-h-[85vh] w-full rounded-t-[12px] border-t data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full'
        : 'inset-y-0 right-0 h-full border-l data-[starting-style]:translate-x-full data-[ending-style]:translate-x-full';

  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={handleChange}
      disablePointerDismissal={!maskClosable}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-[1000] bg-black/40 transition-opacity duration-180 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 dark:bg-black/65" />
        <BaseDialog.Popup
          style={{
            ...(placement !== 'bottom' ? { width: `min(${width}px, 100vw)` } : {}),
            boxShadow: 'var(--np-shadow-overlay)',
          }}
          className={cn(
            'fixed z-[1001] flex flex-col border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-primary)] outline-none transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
            placementClass,
            className,
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--np-border-subtle)] px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <BaseDialog.Title className="m-0 text-[15px] font-semibold leading-snug text-[var(--np-text-primary)]">
                {title}
              </BaseDialog.Title>
              {description && (
                <BaseDialog.Description className="mt-1 mb-0 text-[12.5px] text-[var(--np-text-secondary)]">
                  {description}
                </BaseDialog.Description>
              )}
            </div>
            {closable && (
              <BaseDialog.Close
                aria-label="关闭"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--np-text-muted)] transition-colors hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--np-accent)]"
              >
                <X className="size-4" aria-hidden="true" />
              </BaseDialog.Close>
            )}
          </div>

          <div className={cn('min-h-0 flex-1 overflow-y-auto px-5 py-4', bodyClassName)}>
            {children}
          </div>

          {footer !== undefined && footer !== null && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]/50 px-5 py-3">
              {footer}
            </div>
          )}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
