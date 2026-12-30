'use client';

import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface AppCardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  extra?: ReactNode;
  /** 兼容 AntD `small` / `default` 与新 `sm` / `md` */
  size?: 'small' | 'default' | 'sm' | 'md';
  /** hover 时纯 CSS 抬升并加深发丝边框（零 JS state） */
  hoverable?: boolean;
  /** 过渡期兼容旧 `styles={{ body: ... }}` 写法 */
  styles?: { body?: CSSProperties };
  bodyClassName?: string;
}

/**
 * 统一卡片容器（纯 Tailwind CSS + --np-* Token，零 AntD 依赖）。
 */
export default function AppCard({
  title,
  extra,
  size = 'md',
  hoverable = false,
  styles,
  bodyClassName,
  className,
  style,
  children,
  ...rest
}: AppCardProps) {
  const isSmall = size === 'small' || size === 'sm';
  return (
    <section
      style={{ boxShadow: 'var(--np-shadow-card)', ...style }}
      className={cn(
        'flex flex-col rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-primary)] transition-[border-color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]',
        hoverable && 'hover:-translate-y-0.5 hover:border-[var(--np-border-strong)]',
        className,
      )}
      {...rest}
    >
      {(title || extra) && (
        <header
          className={cn(
            'flex items-center justify-between gap-3 border-b border-[var(--np-border-subtle)]',
            isSmall ? 'px-3.5 py-2.5' : 'px-5 py-3.5',
          )}
        >
          <h3 className="m-0 min-w-0 truncate text-[14px] font-semibold text-[var(--np-text-primary)]">
            {title}
          </h3>
          {extra && <div className="shrink-0">{extra}</div>}
        </header>
      )}
      <div
        style={styles?.body}
        className={cn(isSmall ? 'p-3.5' : 'p-5', bodyClassName)}
      >
        {children}
      </div>
    </section>
  );
}
