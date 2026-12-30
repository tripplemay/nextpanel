'use client';

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border font-medium transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)] disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          'border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-primary)] hover:border-[var(--np-border-strong)] hover:bg-[var(--np-bg-surface-2)]',
        primary:
          'border-transparent bg-[var(--np-accent-solid-bg)] text-white hover:opacity-90',
        secondary:
          'border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] text-[var(--np-text-primary)] hover:border-[var(--np-border-strong)]',
        outline:
          'border-[var(--np-border-default)] bg-transparent text-[var(--np-text-primary)] hover:border-[var(--np-border-strong)] hover:bg-[var(--np-bg-surface-2)]',
        ghost:
          'border-transparent bg-transparent text-[var(--np-text-secondary)] hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)]',
        danger:
          'border-transparent bg-[#c3222a] text-white hover:opacity-90',
        dangerOutline:
          'border-[color-mix(in_srgb,var(--np-status-error)_45%,var(--np-border-default))] bg-transparent text-[var(--np-status-error)] hover:bg-[color-mix(in_srgb,var(--np-status-error)_10%,transparent)]',
        link:
          'border-transparent bg-transparent p-0 h-auto text-[var(--np-accent)] hover:underline active:scale-100',
      },
      size: {
        xs: 'h-6 px-2 text-[11.5px]',
        sm: 'h-7 px-2.5 text-[12px]',
        md: 'h-8 px-3 text-[13px]',
        lg: 'h-9 px-4 text-[14px]',
        icon: 'h-8 w-8 p-0',
        iconSm: 'h-7 w-7 p-0',
      },
      block: {
        true: 'w-full',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
      block: false,
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    size,
    block,
    loading = false,
    disabled,
    icon,
    type = 'button',
    children,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, block }), className)}
      {...rest}
    >
      {loading ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        icon && <span className="inline-flex shrink-0 items-center">{icon}</span>
      )}
      {children}
    </button>
  );
});
