'use client';

import { useState, type ReactNode } from 'react';
import { Select as BaseSelect } from '@base-ui/react/select';
import { Combobox as BaseCombobox } from '@base-ui/react/combobox';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
  renderLabel?: ReactNode;
}

export interface SelectProps {
  id?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string | undefined) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
  ariaLabel?: string;
  className?: string;
  popupClassName?: string;
  size?: 'sm' | 'md';
}

/** 单选下拉（Base UI Select，暴露 role="listbox" / role="option" 与 aria-disabled） */
export function Select({
  id,
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder = '请选择',
  disabled = false,
  allowClear = false,
  ariaLabel,
  className,
  popupClassName,
  size = 'md',
}: SelectProps) {
  const selectedOpt = options.find((o) => o.value === value);
  const showClear = allowClear && value != null && value !== '' && !disabled;

  return (
    <div className={cn('relative inline-flex w-full min-w-0 items-center', className)}>
      <BaseSelect.Root
        value={value ?? null}
        defaultValue={defaultValue ?? null}
        disabled={disabled}
        onValueChange={(next) => {
          onValueChange?.(next === null || next === '' ? undefined : String(next));
        }}
      >
        <BaseSelect.Trigger
          id={id}
          aria-label={ariaLabel}
          className={cn(
            'flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-2.5 text-left text-[13px] text-[var(--np-text-primary)] transition-colors duration-150 hover:border-[var(--np-border-strong)] focus:border-[var(--np-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-accent-subtle)] disabled:cursor-not-allowed disabled:opacity-55',
            size === 'sm' ? 'h-7 text-[12px]' : 'h-8',
            showClear && 'pr-12',
          )}
        >
          <span
            className={cn(
              'min-w-0 flex-1 truncate',
              !selectedOpt && 'text-[var(--np-text-muted)]',
            )}
          >
            {selectedOpt ? (selectedOpt.renderLabel ?? selectedOpt.label) : placeholder}
          </span>
          <BaseSelect.Icon className="flex shrink-0 items-center text-[var(--np-text-muted)]">
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </BaseSelect.Icon>
        </BaseSelect.Trigger>

        <BaseSelect.Portal>
          <BaseSelect.Positioner sideOffset={4} className="z-[1050]">
            <BaseSelect.Popup
              style={{ boxShadow: 'var(--np-shadow-overlay)' }}
              className={cn(
                'max-h-[280px] min-w-[var(--anchor-width)] overflow-y-auto rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] p-1 text-[var(--np-text-primary)] outline-none',
                popupClassName,
              )}
            >
              <BaseSelect.List>
                {options.length === 0 ? (
                  <div className="px-2.5 py-4 text-center text-[12px] text-[var(--np-text-muted)]">
                    无可选项目
                  </div>
                ) : (
                  options.map((opt) => (
                    <BaseSelect.Item
                      key={opt.value}
                      value={opt.value}
                      disabled={opt.disabled}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-[var(--np-text-secondary)] outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 data-[highlighted]:bg-[var(--np-bg-surface-2)] data-[highlighted]:text-[var(--np-text-primary)] data-[selected]:font-medium data-[selected]:text-[var(--np-text-primary)]"
                    >
                      <div className="min-w-0 flex-1">
                        <BaseSelect.ItemText className="block truncate">
                          {opt.renderLabel ?? opt.label}
                        </BaseSelect.ItemText>
                        {opt.description && (
                          <div className="mt-0.5 text-[11.5px] text-[var(--np-text-muted)]">
                            {opt.description}
                          </div>
                        )}
                      </div>
                      <BaseSelect.ItemIndicator className="flex shrink-0 items-center text-[var(--np-accent)]">
                        <Check className="size-3.5" aria-hidden="true" />
                      </BaseSelect.ItemIndicator>
                    </BaseSelect.Item>
                  ))
                )}
              </BaseSelect.List>
            </BaseSelect.Popup>
          </BaseSelect.Positioner>
        </BaseSelect.Portal>
      </BaseSelect.Root>

      {showClear && (
        <button
          type="button"
          aria-label="清空选择"
          onClick={(e) => {
            e.stopPropagation();
            onValueChange?.(undefined);
          }}
          className="absolute right-7 flex cursor-pointer items-center rounded p-0.5 text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export interface MultiSelectProps {
  id?: string;
  value: string[];
  onValueChange: (values: string[]) => void;
  options?: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  /** 允许输入任意自定义值（Enter / 逗号新增，支持 #cfPreferredIps 标签模式） */
  allowCreate?: boolean;
  ariaLabel?: string;
  className?: string;
}

/** 多选 / 标签输入下拉（Base UI Combobox，兼容 #cfPreferredIps 与 chip 移除） */
export function MultiSelect({
  id,
  value,
  onValueChange,
  options = [],
  placeholder = '选择或输入…',
  disabled = false,
  allowCreate = false,
  ariaLabel,
  className,
}: MultiSelectProps) {
  const [inputValue, setInputValue] = useState('');
  const [open, setOpen] = useState(false);

  const optionMap = new Map(options.map((o) => [o.value, o]));
  const allValues = allowCreate
    ? Array.from(new Set([...options.map((o) => o.value), ...value]))
    : options.map((o) => o.value);
  const query = inputValue.trim().toLowerCase();
  const filteredValues = allValues.filter((val) => {
    if (!query) return true;
    const label = optionMap.get(val)?.label ?? val;
    return `${label} ${val}`.toLowerCase().includes(query);
  });
  const canCreateCurrent =
    allowCreate &&
    inputValue.trim().length > 0 &&
    !allValues.some((v) => v === inputValue.trim());

  const addCustomValue = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (!value.includes(trimmed)) {
      onValueChange([...value, trimmed]);
    }
    setInputValue('');
  };

  return (
    <BaseCombobox.Root
      multiple
      open={open}
      onOpenChange={setOpen}
      value={value}
      disabled={disabled}
      inputValue={inputValue}
      onInputValueChange={(next) => setInputValue(next)}
      onValueChange={(next, eventDetails) => {
        if (eventDetails.reason === 'escape-key') {
          eventDetails.cancel();
          return;
        }
        onValueChange(next as string[]);
      }}
      items={filteredValues}
    >
      <div
        className={cn(
          'flex min-h-8 w-full flex-nowrap items-center gap-1 rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-2 py-[3px] text-[13px] transition-colors focus-within:border-[var(--np-accent)] focus-within:ring-2 focus-within:ring-[var(--np-accent-subtle)]',
          disabled && 'cursor-not-allowed opacity-55',
          className,
        )}
      >
        <BaseCombobox.Chips className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {value.map((val) => {
            const display = optionMap.get(val)?.label ?? val;
            return (
              <BaseCombobox.Chip
                key={val}
                className="inline-flex max-w-full items-center gap-1 rounded-[4px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[12px] text-[var(--np-text-primary)]"
              >
                <span className="truncate">{display}</span>
                <BaseCombobox.ChipRemove
                  aria-label={`移除 ${display}`}
                  className="flex shrink-0 cursor-pointer items-center text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]"
                >
                  <X className="size-3" aria-hidden="true" />
                </BaseCombobox.ChipRemove>
              </BaseCombobox.Chip>
            );
          })}
          <BaseCombobox.Input
            id={id}
            aria-label={ariaLabel}
            placeholder={value.length === 0 ? placeholder : undefined}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && open) {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                setOpen(false);
                return;
              }
              if (!allowCreate) return;
              if (e.key === 'Enter' && inputValue.trim()) {
                e.preventDefault();
                addCustomValue(inputValue);
              } else if (e.key === ',' && inputValue.trim()) {
                e.preventDefault();
                addCustomValue(inputValue.replace(/,+$/, ''));
              }
            }}
            className="h-6 min-w-[72px] flex-1 bg-transparent text-[13px] text-[var(--np-text-primary)] placeholder:text-[var(--np-text-muted)] focus:outline-none"
          />
        </BaseCombobox.Chips>
        <BaseCombobox.Trigger
          aria-label="展开选项"
          className="flex shrink-0 cursor-pointer items-center p-0.5 text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]"
        >
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </BaseCombobox.Trigger>
      </div>

      <BaseCombobox.Portal>
        <BaseCombobox.Positioner sideOffset={4} className="z-[1050]">
          <BaseCombobox.Popup
            style={{ boxShadow: 'var(--np-shadow-overlay)' }}
            className="max-h-[260px] min-w-[var(--anchor-width)] overflow-y-auto rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] p-1 text-[var(--np-text-primary)] outline-none"
          >
            <BaseCombobox.List>
              {canCreateCurrent && (
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addCustomValue(inputValue);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[13px] text-[var(--np-accent)] hover:bg-[var(--np-bg-surface-2)]"
                >
                  添加 “{inputValue.trim()}”
                </button>
              )}
              {filteredValues.length === 0 && !canCreateCurrent ? (
                <div className="px-2.5 py-4 text-center text-[12px] text-[var(--np-text-muted)]">
                  无匹配选项
                </div>
              ) : (
                filteredValues.map((val) => {
                  const opt = optionMap.get(val);
                  return (
                    <BaseCombobox.Item
                      key={val}
                      value={val}
                      disabled={opt?.disabled}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-[var(--np-text-secondary)] outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 data-[highlighted]:bg-[var(--np-bg-surface-2)] data-[highlighted]:text-[var(--np-text-primary)] data-[selected]:font-medium data-[selected]:text-[var(--np-text-primary)]"
                    >
                      <span className="truncate">{opt?.label ?? val}</span>
                      <BaseCombobox.ItemIndicator className="flex shrink-0 items-center text-[var(--np-accent)]">
                        <Check className="size-3.5" aria-hidden="true" />
                      </BaseCombobox.ItemIndicator>
                    </BaseCombobox.Item>
                  );
                })
              )}
            </BaseCombobox.List>
          </BaseCombobox.Popup>
        </BaseCombobox.Positioner>
      </BaseCombobox.Portal>
    </BaseCombobox.Root>
  );
}
