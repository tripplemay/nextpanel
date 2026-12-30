'use client';

import type { HTMLAttributes, LabelHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface FieldProps extends HTMLAttributes<HTMLDivElement> {
  label?: ReactNode;
  htmlFor?: string;
  required?: boolean;
  description?: ReactNode;
  error?: ReactNode;
  extra?: ReactNode;
}

export function Field({
  label,
  htmlFor,
  required = false,
  description,
  error,
  extra,
  className,
  children,
  ...rest
}: FieldProps) {
  return (
    <div data-slot="field" className={cn('flex w-full min-w-0 flex-col gap-1.5', className)} {...rest}>
      {(label || extra) && (
        <div className="flex items-center justify-between gap-2">
          {label && (
            <FieldLabel htmlFor={htmlFor} required={required}>
              {label}
            </FieldLabel>
          )}
          {extra && <div className="text-[11.5px] text-[var(--np-text-muted)]">{extra}</div>}
        </div>
      )}
      {children}
      {description && !error && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

export function FieldLabel({
  htmlFor,
  required = false,
  className,
  children,
  ...rest
}: LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn(
        'text-[12.5px] font-medium text-[var(--np-text-secondary)]',
        required && "after:ml-0.5 after:text-[var(--np-status-error)] after:content-['*']",
        className,
      )}
      {...rest}
    >
      {children}
    </label>
  );
}

export function FieldDescription({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('m-0 text-[11.5px] leading-relaxed text-[var(--np-text-muted)]', className)}
      {...rest}
    >
      {children}
    </p>
  );
}

export function FieldError({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      role="alert"
      className={cn('m-0 text-[12px] leading-snug text-[var(--np-status-error)]', className)}
      {...rest}
    >
      {children}
    </p>
  );
}
