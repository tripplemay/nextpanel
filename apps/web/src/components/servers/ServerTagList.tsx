'use client';

import { useState } from 'react';
import { LockOpen, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, Tooltip } from '@/components/ui/overlays';
import { cn } from '@/lib/utils';

interface Props {
  tags: string[];
  autoTags: string[];
  /** Called when a manual tag is renamed */
  onRename?: (oldName: string, newName: string) => void;
  /** Called when a manual tag is deleted */
  onDelete?: (name: string) => void;
  /** If true, no edit interactions */
  readonly?: boolean;
}

function ManualTag({
  name,
  onRename,
  onDelete,
}: {
  name: string;
  onRename?: (oldName: string, newName: string) => void;
  onDelete?: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editValue, setEditValue] = useState(name);

  function handleRename() {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== name) {
      onRename?.(name, trimmed);
    }
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setEditValue(name);
        setOpen(next);
      }}
      title="编辑标签"
      side="bottom"
      content={
        <div className="flex w-[184px] flex-col gap-2">
          <Input
            aria-label={`重命名标签 ${name}`}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleRename();
              }
            }}
            autoFocus
          />
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="primary"
              icon={<Pencil className="size-3" />}
              onClick={handleRename}
            >
              改名
            </Button>
            <Button
              size="sm"
              variant="dangerOutline"
              icon={<Trash2 className="size-3" />}
              onClick={() => {
                onDelete?.(name);
                setOpen(false);
              }}
            >
              删除
            </Button>
          </div>
        </div>
      }
    >
      <button
        type="button"
        className={cn(
          'inline-flex cursor-pointer items-center rounded-[5px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11.5px] text-[var(--np-text-secondary)] transition-colors hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)]',
        )}
      >
        {name}
      </button>
    </Popover>
  );
}

function AutoTag({ name }: { name: string }) {
  return (
    <Tooltip title="自动标签，由 IP 检测结果生成">
      <span className="inline-flex cursor-default items-center gap-1 rounded-[5px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11.5px] italic text-[var(--np-text-muted)]">
        <LockOpen className="size-2.5 shrink-0" aria-hidden="true" />
        {name}
      </span>
    </Tooltip>
  );
}

export default function ServerTagList({
  tags,
  autoTags,
  onRename,
  onDelete,
  readonly,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((t) =>
        readonly ? (
          <span
            key={`m:${t}`}
            className="inline-flex items-center rounded-[5px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11.5px] text-[var(--np-text-secondary)]"
          >
            {t}
          </span>
        ) : (
          <ManualTag key={`m:${t}`} name={t} onRename={onRename} onDelete={onDelete} />
        ),
      )}
      {autoTags.map((t) => (
        <AutoTag key={`a:${t}`} name={t} />
      ))}
    </div>
  );
}
