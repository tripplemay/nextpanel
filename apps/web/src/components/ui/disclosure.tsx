'use client';

import type { ReactNode } from 'react';
import { Accordion as BaseAccordion } from '@base-ui/react/accordion';
import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group';
import { Radio as BaseRadio } from '@base-ui/react/radio';
import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle as BaseToggle } from '@base-ui/react/toggle';
import { Check, ChevronRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AccordionItemDef {
  key: string;
  label: ReactNode;
  children: ReactNode;
  extra?: ReactNode;
  disabled?: boolean;
}

export interface AccordionProps {
  items: AccordionItemDef[];
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  multiple?: boolean;
  ghost?: boolean;
  className?: string;
}

export function Accordion({
  items,
  value,
  defaultValue,
  onValueChange,
  multiple = true,
  ghost = false,
  className,
}: AccordionProps) {
  return (
    <BaseAccordion.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange ? (v) => onValueChange(v as string[]) : undefined}
      multiple={multiple}
      className={cn(
        'flex w-full flex-col',
        !ghost &&
          'overflow-hidden rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]',
        className,
      )}
    >
      {items.map((item) => (
        <BaseAccordion.Item
          key={item.key}
          value={item.key}
          disabled={item.disabled}
          className={cn(
            'border-b border-[var(--np-border-subtle)] last:border-b-0',
            ghost && 'bg-transparent',
          )}
        >
          <BaseAccordion.Header className="m-0 flex items-center gap-2 transition-colors hover:bg-[var(--np-bg-surface-2)]">
            <BaseAccordion.Trigger className="group flex flex-1 min-w-0 cursor-pointer items-center gap-2 px-3.5 py-2.5 text-left text-[13px] font-medium text-[var(--np-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--np-accent)]">
              <ChevronRight
                className="size-3.5 shrink-0 text-[var(--np-text-muted)] transition-transform duration-150 group-data-[panel-open]:rotate-90"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">{item.label}</div>
            </BaseAccordion.Trigger>
            {item.extra && <div className="flex shrink-0 items-center pr-3">{item.extra}</div>}
          </BaseAccordion.Header>
          <BaseAccordion.Panel className="overflow-hidden border-t border-[var(--np-border-subtle)] px-3.5 py-3 text-[13px] text-[var(--np-text-primary)]">
            {item.children}
          </BaseAccordion.Panel>
        </BaseAccordion.Item>
      ))}
    </BaseAccordion.Root>
  );
}

export interface TabItemDef {
  key: string;
  label: ReactNode;
  children: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItemDef[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  listClassName?: string;
}

export function Tabs({
  items,
  value,
  defaultValue,
  onValueChange,
  className,
  listClassName,
}: TabsProps) {
  return (
    <BaseTabs.Root
      value={value}
      defaultValue={defaultValue ?? items[0]?.key}
      onValueChange={onValueChange ? (v) => onValueChange(String(v)) : undefined}
      className={cn('flex w-full flex-col gap-3', className)}
    >
      <BaseTabs.List
        className={cn(
          'flex w-full items-center gap-1 overflow-x-auto border-b border-[var(--np-border-subtle)]',
          listClassName,
        )}
      >
        {items.map((tab) => (
          <BaseTabs.Tab
            key={tab.key}
            value={tab.key}
            disabled={tab.disabled}
            className="relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3 py-2 text-[13px] font-medium text-[var(--np-text-secondary)] transition-colors hover:text-[var(--np-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--np-accent)] data-[active]:text-[var(--np-accent)] data-[active]:after:absolute data-[active]:after:inset-x-0 data-[active]:after:bottom-0 data-[active]:after:h-[2px] data-[active]:after:bg-[var(--np-accent)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45"
          >
            {tab.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
      {items.map((tab) => (
        <BaseTabs.Panel key={tab.key} value={tab.key} className="min-w-0 outline-none">
          {tab.children}
        </BaseTabs.Panel>
      ))}
    </BaseTabs.Root>
  );
}

export interface SwitchProps {
  id?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  loading?: boolean;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

export function Switch({
  id,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled = false,
  loading = false,
  size = 'md',
  ariaLabel,
  className,
}: SwitchProps) {
  return (
    <BaseSwitch.Root
      id={id}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange ? (val) => onCheckedChange(Boolean(val)) : undefined}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-[var(--np-border-strong)] p-0.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)] data-[checked]:bg-[var(--np-accent-solid-bg)] disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-4 w-7' : 'h-5 w-9',
        className,
      )}
    >
      <BaseSwitch.Thumb
        className={cn(
          'flex items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]',
          size === 'sm'
            ? 'size-3 data-[checked]:translate-x-3'
            : 'size-4 data-[checked]:translate-x-4',
        )}
      >
        {loading && <Loader2 className="size-2.5 animate-spin text-[var(--np-text-muted)]" />}
      </BaseSwitch.Thumb>
    </BaseSwitch.Root>
  );
}

export interface CheckboxProps {
  id?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  label?: ReactNode;
  className?: string;
}

export function Checkbox({
  id,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled = false,
  label,
  className,
}: CheckboxProps) {
  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-2 text-[13px] text-[var(--np-text-primary)] select-none',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <BaseCheckbox.Root
        id={id}
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        onCheckedChange={onCheckedChange ? (val) => onCheckedChange(Boolean(val)) : undefined}
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-[var(--np-border-strong)] bg-[var(--np-bg-surface-1)] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)] data-[checked]:border-[var(--np-accent-solid-bg)] data-[checked]:bg-[var(--np-accent-solid-bg)]"
      >
        <BaseCheckbox.Indicator className="flex items-center justify-center">
          <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
      {label && <span>{label}</span>}
    </label>
  );
}

export interface RadioOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: RadioOption[];
  orientation?: 'horizontal' | 'vertical';
  ariaLabel?: string;
  className?: string;
}

export function RadioGroup({
  value,
  defaultValue,
  onValueChange,
  options,
  orientation = 'horizontal',
  ariaLabel,
  className,
}: RadioGroupProps) {
  return (
    <BaseRadioGroup
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange ? (val) => onValueChange(String(val)) : undefined}
      aria-label={ariaLabel}
      className={cn(
        'flex gap-3',
        orientation === 'vertical' ? 'flex-col' : 'flex-row flex-wrap',
        className,
      )}
    >
      {options.map((opt) => (
        <label
          key={opt.value}
          className={cn(
            'inline-flex cursor-pointer items-center gap-2 text-[13px] text-[var(--np-text-primary)] select-none',
            opt.disabled && 'cursor-not-allowed opacity-50',
          )}
        >
          <BaseRadio.Root
            value={opt.value}
            disabled={opt.disabled}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--np-border-strong)] bg-[var(--np-bg-surface-1)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)] data-[checked]:border-[var(--np-accent-solid-bg)]"
          >
            <BaseRadio.Indicator className="h-2 w-2 rounded-full bg-[var(--np-accent-solid-bg)]" />
          </BaseRadio.Root>
          <span className="flex flex-col">
            <span>{opt.label}</span>
            {opt.description && (
              <span className="text-[11.5px] text-[var(--np-text-muted)]">{opt.description}</span>
            )}
          </span>
        </label>
      ))}
    </BaseRadioGroup>
  );
}

export interface SegmentedOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface SegmentedProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SegmentedOption[];
  ariaLabel?: string;
  className?: string;
}

export function Segmented({
  value,
  onValueChange,
  options,
  ariaLabel,
  className,
}: SegmentedProps) {
  return (
    <BaseToggleGroup
      value={[value]}
      onValueChange={(next) => {
        if (Array.isArray(next) && next.length > 0) {
          onValueChange(String(next[next.length - 1]));
        }
      }}
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] p-0.5',
        className,
      )}
    >
      {options.map((opt) => (
        <BaseToggle
          key={opt.value}
          value={opt.value}
          disabled={opt.disabled}
          className="inline-flex h-6 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-[5px] px-2.5 text-[12px] font-medium text-[var(--np-text-secondary)] transition-colors hover:text-[var(--np-text-primary)] data-[pressed]:bg-[var(--np-bg-surface-1)] data-[pressed]:text-[var(--np-text-primary)] data-[pressed]:shadow-xs disabled:cursor-not-allowed disabled:opacity-45"
        >
          {opt.label}
        </BaseToggle>
      ))}
    </BaseToggleGroup>
  );
}
