'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import {
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Info,
  Loader2,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ── Badge / Tag ── */
const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11.5px] font-medium leading-[1.35]',
  {
    variants: {
      variant: {
        neutral: 'border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] text-[var(--np-text-secondary)]',
        accent: 'border-[color-mix(in_srgb,var(--np-accent)_30%,transparent)] bg-[var(--np-accent-subtle)] text-[var(--np-accent)]',
        success: 'border-[var(--np-border-subtle)] bg-[var(--np-heat-good)] text-[var(--np-text-primary)]',
        warning: 'border-[var(--np-border-subtle)] bg-[var(--np-heat-warn)] text-[var(--np-text-primary)]',
        error: 'border-[var(--np-border-subtle)] bg-[var(--np-heat-timeout)] text-[var(--np-text-primary)]',
        info: 'border-[color-mix(in_srgb,var(--np-status-info)_30%,transparent)] bg-[color-mix(in_srgb,var(--np-status-info)_12%,transparent)] text-[var(--np-text-primary)]',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  icon?: ReactNode;
}

export function Badge({ variant, icon, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...rest}>
      {icon && <span className="inline-flex shrink-0 items-center">{icon}</span>}
      {children}
    </span>
  );
}

/* ── Alert ── */
export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

const ALERT_STYLES: Record<AlertVariant, { cls: string; icon: ReactNode }> = {
  info: {
    cls: 'border-[color-mix(in_srgb,var(--np-status-info)_28%,var(--np-border-default))] bg-[color-mix(in_srgb,var(--np-status-info)_8%,var(--np-bg-surface-1))]',
    icon: <Info className="size-4 shrink-0 text-[var(--np-status-info)]" aria-hidden="true" />,
  },
  success: {
    cls: 'border-[color-mix(in_srgb,var(--np-status-online)_28%,var(--np-border-default))] bg-[var(--np-heat-good)]',
    icon: <CheckCircle2 className="size-4 shrink-0 text-[var(--np-status-online)]" aria-hidden="true" />,
  },
  warning: {
    cls: 'border-[color-mix(in_srgb,var(--np-status-warn)_32%,var(--np-border-default))] bg-[var(--np-heat-warn)]',
    icon: <AlertTriangle className="size-4 shrink-0 text-[var(--np-status-warn)]" aria-hidden="true" />,
  },
  error: {
    cls: 'border-[color-mix(in_srgb,var(--np-status-error)_32%,var(--np-border-default))] bg-[var(--np-heat-timeout)]',
    icon: <XCircle className="size-4 shrink-0 text-[var(--np-status-error)]" aria-hidden="true" />,
  },
};

export interface AlertProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  variant?: AlertVariant;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  showIcon?: boolean;
}

export function Alert({
  variant = 'info',
  title,
  description,
  action,
  showIcon = true,
  className,
  children,
  ...rest
}: AlertProps) {
  const cfg = ALERT_STYLES[variant];
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex w-full items-start gap-2.5 rounded-[8px] border px-3.5 py-2.5 text-[13px] text-[var(--np-text-primary)]',
        cfg.cls,
        className,
      )}
      {...rest}
    >
      {showIcon && <div className="mt-0.5">{cfg.icon}</div>}
      <div className="min-w-0 flex-1">
        {title && <div className="font-medium leading-snug">{title}</div>}
        {(description ?? children) && (
          <div
            className={cn(
              'text-[12.5px] leading-relaxed text-[var(--np-text-secondary)]',
              title && 'mt-0.5',
            )}
          >
            {description ?? children}
          </div>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ── Card ── */
export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  extra?: ReactNode;
  size?: 'sm' | 'md';
  hoverable?: boolean;
  bodyClassName?: string;
}

export function Card({
  title,
  extra,
  size = 'md',
  hoverable = false,
  className,
  bodyClassName,
  children,
  ...rest
}: CardProps) {
  const pad = size === 'sm' ? 'p-3.5' : 'p-5';
  const headPad = size === 'sm' ? 'px-3.5 py-2.5' : 'px-5 py-3.5';
  return (
    <section
      style={{ boxShadow: 'var(--np-shadow-card)' }}
      className={cn(
        'flex flex-col rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-primary)] transition-[border-color,transform,box-shadow] duration-150',
        hoverable && 'hover:-translate-y-0.5 hover:border-[var(--np-border-strong)]',
        className,
      )}
      {...rest}
    >
      {(title || extra) && (
        <header
          className={cn(
            'flex items-center justify-between gap-3 border-b border-[var(--np-border-subtle)]',
            headPad,
          )}
        >
          <h3 className="m-0 min-w-0 truncate text-[14px] font-semibold text-[var(--np-text-primary)]">
            {title}
          </h3>
          {extra && <div className="shrink-0">{extra}</div>}
        </header>
      )}
      <div className={cn(pad, bodyClassName)}>{children}</div>
    </section>
  );
}

/* ── Skeleton ── */
export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-[6px] bg-[var(--np-bg-surface-2)]', className)}
      {...rest}
    />
  );
}

/* ── Empty ── */
export function Empty({
  description = '暂无数据',
  action,
  icon,
  className,
}: {
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 py-8 text-center', className)}>
      <span className="text-[var(--np-text-muted)]">
        {icon ?? <Inbox className="size-8" strokeWidth={1.5} aria-hidden="true" />}
      </span>
      <div className="text-[13px] text-[var(--np-text-muted)]">{description}</div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/* ── Spinner ── */
export function Spinner({
  size = 'md',
  label,
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}) {
  const s = size === 'sm' ? 'size-4' : size === 'lg' ? 'size-7' : 'size-5';
  return (
    <span className={cn('inline-flex items-center gap-2 text-[var(--np-text-muted)]', className)} role="status">
      <Loader2 className={cn(s, 'animate-spin')} aria-hidden="true" />
      {label && <span className="text-[13px]">{label}</span>}
    </span>
  );
}

/* ── Progress ── */
export function Progress({
  percent,
  color,
  height = 6,
  className,
  ariaLabel,
}: {
  percent: number;
  color?: string;
  height?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
      style={{ height }}
      className={cn('w-full overflow-hidden rounded-full bg-[var(--np-bg-surface-2)]', className)}
    >
      <div
        className="h-full rounded-full transition-[width] duration-200"
        style={{ width: `${clamped}%`, background: color ?? 'var(--np-accent-solid-bg)' }}
      />
    </div>
  );
}

/* ── Divider ── */
export function Divider({ className }: { className?: string }) {
  return <hr className={cn('my-3 border-0 border-t border-[var(--np-border-subtle)]', className)} />;
}

/* ── Descriptions ── */
export interface DescriptionItem {
  key?: string;
  label: ReactNode;
  value: ReactNode;
}

export function Descriptions({
  items,
  columns = 1,
  className,
}: {
  items: DescriptionItem[];
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  const colCls =
    columns === 3
      ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
      : columns === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1';
  return (
    <dl className={cn('m-0 grid gap-x-6 gap-y-2.5 text-[13px]', colCls, className)}>
      {items.map((item, idx) => (
        <div
          key={item.key ?? idx}
          className={cn(
            'flex min-w-0 gap-3',
            columns === 1 ? 'items-baseline justify-between border-b border-[var(--np-border-subtle)] pb-2 last:border-b-0 last:pb-0' : 'flex-col gap-0.5',
          )}
        >
          <dt className="shrink-0 text-[12px] text-[var(--np-text-muted)]">{item.label}</dt>
          <dd className="m-0 min-w-0 [overflow-wrap:anywhere] text-[var(--np-text-primary)]">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Avatar ── */
export function Avatar({
  text,
  size = 28,
  className,
}: {
  text: ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--np-accent-solid-bg)] text-[12px] font-medium text-white select-none',
        className,
      )}
    >
      {text}
    </span>
  );
}

/* ── Steps ── */
export interface StepItemDef {
  title: ReactNode;
  description?: ReactNode;
}

export function Steps({
  items,
  current,
  className,
}: {
  items: StepItemDef[];
  current: number;
  className?: string;
}) {
  return (
    <ol className={cn('m-0 flex list-none items-center gap-2 p-0', className)}>
      {items.map((step, idx) => {
        const done = idx < current;
        const active = idx === current;
        return (
          <li key={idx} className="flex min-w-0 flex-1 items-center gap-2 last:flex-none">
            <span
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-medium tabular-nums',
                done
                  ? 'border-[var(--np-status-online)] bg-[var(--np-status-online)] text-white'
                  : active
                    ? 'border-[var(--np-accent-solid-bg)] bg-[var(--np-accent-solid-bg)] text-white'
                    : 'border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] text-[var(--np-text-muted)]',
              )}
            >
              {done ? '✓' : idx + 1}
            </span>
            <div className="min-w-0">
              <div
                className={cn(
                  'truncate text-[12.5px] font-medium',
                  active || done ? 'text-[var(--np-text-primary)]' : 'text-[var(--np-text-muted)]',
                )}
              >
                {step.title}
              </div>
              {step.description && (
                <div className="truncate text-[11.5px] text-[var(--np-text-muted)]">
                  {step.description}
                </div>
              )}
            </div>
            {idx < items.length - 1 && (
              <span aria-hidden="true" className="h-px flex-1 bg-[var(--np-border-default)]" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* ── Result ── */
export function Result({
  status = 'info',
  title,
  subTitle,
  extra,
  className,
}: {
  status?: 'info' | 'success' | 'warning' | 'error' | '403' | '404';
  title: ReactNode;
  subTitle?: ReactNode;
  extra?: ReactNode;
  className?: string;
}) {
  const icon =
    status === 'success' ? (
      <CheckCircle2 className="size-10 text-[var(--np-status-online)]" />
    ) : status === 'warning' || status === '403' ? (
      <AlertTriangle className="size-10 text-[var(--np-status-warn)]" />
    ) : status === 'error' ? (
      <XCircle className="size-10 text-[var(--np-status-error)]" />
    ) : (
      <Info className="size-10 text-[var(--np-status-info)]" />
    );
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 py-12 text-center', className)}>
      {icon}
      <h2 className="m-0 mt-1 text-[18px] font-semibold text-[var(--np-text-primary)]">{title}</h2>
      {subTitle && <p className="m-0 max-w-md text-[13px] text-[var(--np-text-secondary)]">{subTitle}</p>}
      {extra && <div className="mt-3 flex flex-wrap items-center justify-center gap-2">{extra}</div>}
    </div>
  );
}

/* ── Statistic ── */
export function Statistic({
  title,
  value,
  suffix,
  className,
  valueClassName,
}: {
  title: ReactNode;
  value: ReactNode;
  suffix?: ReactNode;
  className?: string;
  valueClassName?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <span className="text-[12px] text-[var(--np-text-muted)]">{title}</span>
      <span
        className={cn(
          'font-mono text-[24px] font-semibold leading-tight tabular-nums text-[var(--np-text-primary)]',
          valueClassName,
        )}
      >
        {value}
        {suffix && <span className="ml-1 text-[13px] font-normal text-[var(--np-text-muted)]">{suffix}</span>}
      </span>
    </div>
  );
}
