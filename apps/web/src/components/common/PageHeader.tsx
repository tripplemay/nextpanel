'use client';

import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/useIsMobile';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  addLabel?: string;
  onAdd?: () => void;
  extra?: ReactNode;
}

/** 页面标题栏：52-56px 吸顶哑光毛玻璃，直铺画布并紧贴 56px 顶栏下方 */
export default function PageHeader({ title, addLabel, onAdd, extra }: PageHeaderProps) {
  const { isMobile } = useIsMobile();
  const pad = isMobile ? 12 : 24;

  return (
    <div
      className="np-page-header sticky top-[56px] z-[90] mb-4 flex min-h-[52px] items-center"
      style={{
        marginLeft: -pad,
        marginRight: -pad,
        marginTop: -pad,
        padding: `10px ${pad}px`,
      }}
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <h1
          className={cn(
            'm-0 font-semibold leading-[1.3] tracking-[-0.02em] text-[var(--np-text-primary)]',
            isMobile ? 'text-[17px]' : 'text-[20px]',
          )}
        >
          {title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {extra}
          {onAdd && (
            <Button
              variant="primary"
              icon={<Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />}
              onClick={() => onAdd()}
            >
              {addLabel ?? '新增'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
