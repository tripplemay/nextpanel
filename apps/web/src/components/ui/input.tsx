'use client';

import {
  forwardRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const BASE_FIELD_CLASS =
  'w-full rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[13px] text-[var(--np-text-primary)] placeholder:text-[var(--np-text-muted)] transition-colors duration-150 focus:border-[var(--np-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-accent-subtle)] disabled:cursor-not-allowed disabled:opacity-55';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  prefix?: ReactNode;
  suffix?: ReactNode;
  allowClear?: boolean;
  onClear?: () => void;
  wrapperClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    className,
    wrapperClassName,
    prefix,
    suffix,
    allowClear = false,
    onClear,
    value,
    onChange,
    ...rest
  },
  ref,
) {
  const showClear =
    allowClear &&
    value != null &&
    String(value).length > 0 &&
    !rest.disabled &&
    !rest.readOnly;

  if (!prefix && !suffix && !allowClear) {
    return (
      <input
        ref={ref}
        value={value}
        onChange={onChange}
        className={cn(BASE_FIELD_CLASS, 'h-8 px-2.5', className)}
        {...rest}
      />
    );
  }

  return (
    <div
      className={cn(
        'flex h-8 w-full items-center gap-1.5 rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-2.5 transition-colors duration-150 focus-within:border-[var(--np-accent)] focus-within:ring-2 focus-within:ring-[var(--np-accent-subtle)]',
        rest.disabled && 'cursor-not-allowed opacity-55',
        wrapperClassName,
      )}
    >
      {prefix && (
        <span className="flex shrink-0 items-center text-[var(--np-text-muted)]">
          {prefix}
        </span>
      )}
      <input
        ref={ref}
        value={value}
        onChange={onChange}
        className={cn(
          'h-full w-full min-w-0 bg-transparent text-[13px] text-[var(--np-text-primary)] placeholder:text-[var(--np-text-muted)] focus:outline-none disabled:cursor-not-allowed',
          className,
        )}
        {...rest}
      />
      {showClear && (
        <button
          type="button"
          aria-label="清空"
          onClick={() => {
            if (onClear) {
              onClear();
            } else if (onChange) {
              onChange({
                target: { value: '' },
              } as React.ChangeEvent<HTMLInputElement>);
            }
          }}
          className="flex shrink-0 cursor-pointer items-center rounded p-0.5 text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
      {suffix && (
        <span className="flex shrink-0 items-center text-[var(--np-text-muted)]">
          {suffix}
        </span>
      )}
    </div>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, rows = 3, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(BASE_FIELD_CLASS, 'px-2.5 py-2 leading-relaxed', className)}
      {...rest}
    />
  );
});

export const PasswordInput = forwardRef<
  HTMLInputElement,
  Omit<InputProps, 'type' | 'suffix'>
>(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      ref={ref}
      type={visible ? 'text' : 'password'}
      suffix={
        <button
          type="button"
          aria-label={visible ? '隐藏密码' : '显示密码'}
          onClick={() => setVisible((v) => !v)}
          className="flex cursor-pointer items-center text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]"
        >
          {visible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </button>
      }
      {...props}
    />
  );
});

export interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value?: number | null;
  onValueChange?: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
}

export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(
  function NumberInput({ className, value, onValueChange, min, max, step = 1, ...rest }, ref) {
    return (
      <input
        ref={ref}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value ?? ''}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') {
            onValueChange?.(null);
            return;
          }
          const num = Number(raw);
          if (Number.isFinite(num)) {
            onValueChange?.(num);
          }
        }}
        className={cn(BASE_FIELD_CLASS, 'h-8 px-2.5 font-mono tabular-nums', className)}
        {...rest}
      />
    );
  },
);
