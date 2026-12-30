'use client';

import { Skeleton } from '@/components/ui/display';

/** 表格页骨架屏（零裸 AntD Card） */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-5">
      <Skeleton className="mb-2 h-8 w-full" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-5 w-full" />
      ))}
    </div>
  );
}

/** 卡片网格骨架屏（栅格与服务器卡片视图一致） */
export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col gap-2.5 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-4"
        >
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
          <Skeleton className="mt-1 h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

/** 详情页骨架屏 */
export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-5">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-72" />
        </div>
      </div>
      <div className="flex flex-col gap-3 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-5">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-4 w-full" />
        ))}
      </div>
    </div>
  );
}
