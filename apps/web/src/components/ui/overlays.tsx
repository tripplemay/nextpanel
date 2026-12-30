'use client';

import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { Popover as BasePopover } from '@base-ui/react/popover';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { Menu as BaseMenu } from '@base-ui/react/menu';
import { cn } from '@/lib/utils';

export interface PopoverProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: ReactNode;
  content: ReactNode;
  children: ReactElement;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  contentTestId?: string;
  className?: string;
}

export function Popover({
  open,
  onOpenChange,
  title,
  content,
  children,
  side = 'bottom',
  align = 'center',
  contentTestId,
  className,
}: PopoverProps) {
  return (
    <BasePopover.Root open={open} onOpenChange={onOpenChange}>
      <BasePopover.Trigger render={children} />
      <BasePopover.Portal>
        <BasePopover.Positioner side={side} align={align} sideOffset={6} className="z-[1040]">
          <BasePopover.Popup
            data-testid={contentTestId}
            style={{ boxShadow: 'var(--np-shadow-overlay)' }}
            className={cn(
              'max-w-[min(360px,calc(100vw-24px))] rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] p-3 text-[13px] text-[var(--np-text-primary)] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0',
              className,
            )}
          >
            {title && (
              <BasePopover.Title className="m-0 mb-2 border-b border-[var(--np-border-subtle)] pb-1.5 text-[13px] font-semibold text-[var(--np-text-primary)]">
                {title}
              </BasePopover.Title>
            )}
            {content}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <BaseTooltip.Provider delay={180}>{children}</BaseTooltip.Provider>;
}

export interface TooltipProps {
  title?: ReactNode;
  content?: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  children: ReactNode;
  className?: string;
}

export function Tooltip({ title, content, side = 'top', children, className }: TooltipProps) {
  const label = title ?? content;
  if (!label) return <>{children}</>;

  const trigger = isValidElement(children) ? (
    <BaseTooltip.Trigger render={children as ReactElement} />
  ) : (
    <BaseTooltip.Trigger render={<span className="inline-flex">{children}</span>} />
  );

  return (
    <BaseTooltip.Root>
      {trigger}
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={6} className="z-[1060]">
          <BaseTooltip.Popup
            style={{ boxShadow: 'var(--np-shadow-overlay)' }}
            className={cn(
              'max-w-[320px] rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] px-2.5 py-1.5 text-[12px] leading-snug text-[var(--np-text-primary)] outline-none transition-opacity duration-120 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0',
              className,
            )}
          >
            {label}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}

export type DropdownMenuItem =
  | { type: 'divider'; key?: string }
  | {
      type?: 'item';
      key: string;
      label: ReactNode;
      icon?: ReactNode;
      disabled?: boolean;
      danger?: boolean;
      onClick?: () => void;
    };

export interface DropdownMenuProps {
  trigger: ReactElement;
  items: DropdownMenuItem[];
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

export function DropdownMenu({
  trigger,
  items,
  align = 'end',
  side = 'bottom',
  className,
}: DropdownMenuProps) {
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner side={side} align={align} sideOffset={4} className="z-[1040]">
          <BaseMenu.Popup
            style={{ boxShadow: 'var(--np-shadow-overlay)' }}
            className={cn(
              'min-w-[152px] rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] p-1 text-[13px] outline-none transition-[opacity,transform] duration-120 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0',
              className,
            )}
          >
            {items.map((item, idx) => {
              if (item.type === 'divider') {
                return (
                  <BaseMenu.Separator
                    key={item.key ?? `sep-${idx}`}
                    className="my-1 h-px bg-[var(--np-border-subtle)]"
                  />
                );
              }
              return (
                <BaseMenu.Item
                  key={item.key}
                  disabled={item.disabled}
                  onClick={() => item.onClick?.()}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45',
                    item.danger
                      ? 'text-[var(--np-status-error)] data-[highlighted]:bg-[var(--np-heat-timeout)]'
                      : 'text-[var(--np-text-secondary)] data-[highlighted]:bg-[var(--np-bg-surface-2)] data-[highlighted]:text-[var(--np-text-primary)]',
                  )}
                >
                  {item.icon && (
                    <span className="flex shrink-0 items-center">{item.icon}</span>
                  )}
                  <span className="flex-1 truncate">{item.label}</span>
                </BaseMenu.Item>
              );
            })}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
