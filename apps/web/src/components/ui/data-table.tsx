'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type PaginationState,
  type Updater,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DataTableColumnMeta {
  align?: 'left' | 'right' | 'center';
  sticky?: 'right' | 'left';
  width?: number | string;
  minWidth?: number | string;
  className?: string;
  headerClassName?: string;
}

export interface DataTableRowSelection {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

export interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  getRowId?: (row: TData, index: number) => string;
  /** 设为 0 或负数禁用分页（如按服务器分组且节点 ≤ 10） */
  pageSize?: number;
  showTotal?: (total: number) => string;
  emptyState?: ReactNode;
  enableSorting?: boolean;
  rowSelection?: DataTableRowSelection;
  onRowClick?: (row: TData) => void;
  rowClassName?: (row: TData) => string | undefined;
  /** 紧凑行高（日志表 36px，运维表默认 42px） */
  compact?: boolean;
  /** 将最后一列固定在右侧（操作列），默认开启 */
  stickyRightCol?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * 统一运维数据表（基于 TanStack Table v8 + Tailwind v4）。
 * 100% 不透明 surface-1、42px/36px 密度、右对齐 tabular-nums、固定右侧操作列。
 */
export function DataTable<TData>({
  data,
  columns,
  getRowId,
  pageSize = 10,
  showTotal = (total) => `共 ${total} 条`,
  emptyState,
  enableSorting = false,
  rowSelection,
  onRowClick,
  rowClassName,
  compact = false,
  stickyRightCol = true,
  className,
  ariaLabel,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const paginate = pageSize > 0;
  const [pageIndex, setPageIndex] = useState(0);

  const effectivePageSize = paginate ? pageSize : Math.max(1, data.length);
  const maxPageIndex = paginate ? Math.max(0, Math.ceil(data.length / effectivePageSize) - 1) : 0;
  const safePageIndex = Math.min(pageIndex, maxPageIndex);

  const pagination = useMemo<PaginationState>(
    () => ({ pageIndex: safePageIndex, pageSize: effectivePageSize }),
    [safePageIndex, effectivePageSize],
  );

  const handlePaginationChange = (updater: Updater<PaginationState>) => {
    if (!paginate) {
      setPageIndex(0);
      return;
    }
    const next = typeof updater === 'function' ? updater(pagination) : updater;
    setPageIndex(Math.max(0, Math.min(next.pageIndex, maxPageIndex)));
  };

  const resolvedColumns = useMemo(() => columns, [columns]);

  const table = useReactTable({
    data,
    columns: resolvedColumns,
    getRowId,
    state: {
      ...(enableSorting ? { sorting } : {}),
      ...(paginate ? { pagination } : {}),
    },
    onSortingChange: setSorting,
    onPaginationChange: handlePaginationChange,
    getCoreRowModel: getCoreRowModel(),
    ...(enableSorting ? { getSortedRowModel: getSortedRowModel() } : {}),
    ...(paginate ? { getPaginationRowModel: getPaginationRowModel() } : {}),
    autoResetPageIndex: true,
  });

  const selectedSet = useMemo(
    () => new Set(rowSelection?.selectedIds ?? []),
    [rowSelection?.selectedIds],
  );

  const visibleRows = table.getRowModel().rows;
  const allVisibleIds = visibleRows.map((r) => r.id);
  const allVisibleSelected =
    allVisibleIds.length > 0 && allVisibleIds.every((id) => selectedSet.has(id));
  const someVisibleSelected =
    !allVisibleSelected && allVisibleIds.some((id) => selectedSet.has(id));

  const toggleAllVisible = () => {
    if (!rowSelection) return;
    const next = new Set(selectedSet);
    if (allVisibleSelected) {
      allVisibleIds.forEach((id) => next.delete(id));
    } else {
      allVisibleIds.forEach((id) => next.add(id));
    }
    rowSelection.onChange([...next]);
  };

  const toggleRow = (id: string) => {
    if (!rowSelection) return;
    const next = new Set(selectedSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    rowSelection.onChange([...next]);
  };

  const pageCount = paginate ? table.getPageCount() : 1;
  const currentPage = paginate ? table.getState().pagination.pageIndex : 0;

  if (data.length === 0 && emptyState) {
    return <div className={className}>{emptyState}</div>;
  }

  return (
    <div
      className={cn(
        'w-full overflow-hidden rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]',
        className,
      )}
    >
      <div className="w-full overflow-x-auto">
        <table
          aria-label={ariaLabel}
          className="w-full border-collapse text-left text-[13px] text-[var(--np-text-primary)]"
        >
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]"
              >
                {rowSelection && (
                  <th
                    className="w-9 px-3 py-2.5 text-center"
                    style={{ width: 36 }}
                  >
                    <input
                      type="checkbox"
                      aria-label="选择本页全部行"
                      checked={allVisibleSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someVisibleSelected;
                      }}
                      onChange={toggleAllVisible}
                      className="h-3.5 w-3.5 cursor-pointer rounded border-[var(--np-border-strong)] accent-[var(--np-accent)]"
                    />
                  </th>
                )}
                {headerGroup.headers.map((header, colIdx) => {
                  const meta = (header.column.columnDef.meta ?? {}) as DataTableColumnMeta;
                  const isLast = colIdx === headerGroup.headers.length - 1;
                  const pinRight = meta.sticky === 'right' || (stickyRightCol && isLast);
                  const canSort = enableSorting && header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      style={{ width: meta.width, minWidth: meta.minWidth }}
                      className={cn(
                        'whitespace-nowrap px-3 py-2.5 text-[12px] font-medium tracking-[0.01em] text-[var(--np-text-secondary)]',
                        meta.align === 'right' && 'text-right',
                        meta.align === 'center' && 'text-center',
                        pinRight &&
                          'sticky right-0 z-10 bg-[var(--np-bg-surface-2)]',
                        meta.headerClassName,
                      )}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
                            meta.align === 'right' && 'ml-auto flex-row-reverse',
                          )}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === 'asc' ? (
                            <ArrowUp size={12} aria-hidden="true" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown size={12} aria-hidden="true" />
                          ) : (
                            <ArrowUpDown size={12} className="opacity-45" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={resolvedColumns.length + (rowSelection ? 1 : 0)}
                  className="px-4 py-8 text-center text-[13px] text-[var(--np-text-muted)]"
                >
                  暂无数据
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => {
                const selected = selectedSet.has(row.id);
                return (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={cn(
                      'group/row border-b border-[var(--np-border-subtle)] last:border-b-0 transition-colors',
                      selected
                        ? 'bg-[var(--np-accent-subtle)]'
                        : 'bg-[var(--np-bg-surface-1)] hover:bg-[var(--np-bg-surface-2)]',
                      onRowClick && 'cursor-pointer',
                      rowClassName?.(row.original),
                    )}
                  >
                    {rowSelection && (
                      <td
                        className="px-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`选择行 ${row.id}`}
                          checked={selected}
                          onChange={() => toggleRow(row.id)}
                          className="h-3.5 w-3.5 cursor-pointer rounded border-[var(--np-border-strong)] accent-[var(--np-accent)]"
                        />
                      </td>
                    )}
                    {row.getVisibleCells().map((cell, colIdx) => {
                      const meta = (cell.column.columnDef.meta ?? {}) as DataTableColumnMeta;
                      const isLast = colIdx === row.getVisibleCells().length - 1;
                      const pinRight = meta.sticky === 'right' || (stickyRightCol && isLast);
                      return (
                        <td
                          key={cell.id}
                          style={{ width: meta.width, minWidth: meta.minWidth }}
                          className={cn(
                            'px-3 align-middle',
                            compact ? 'py-1.5 text-[12.5px]' : 'py-2',
                            meta.align === 'right' && 'text-right tabular-nums',
                            meta.align === 'center' && 'text-center',
                            pinRight &&
                              cn(
                                'sticky right-0 z-[1]',
                                selected
                                  ? 'bg-[var(--np-bg-surface-1)]'
                                  : 'bg-[var(--np-bg-surface-1)] group-hover/row:bg-[var(--np-bg-surface-2)]',
                              ),
                            meta.className,
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {paginate && data.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] px-3 py-2 text-[12px] text-[var(--np-text-secondary)] tabular-nums">
          <span>{showTotal(data.length)}</span>
          {pageCount > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="上一页"
                disabled={!table.getCanPreviousPage()}
                onClick={() => table.previousPage()}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] transition-colors hover:border-[var(--np-border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <span className="min-w-[54px] text-center font-mono text-[12px] text-[var(--np-text-primary)]">
                {currentPage + 1} / {pageCount}
              </span>
              <button
                type="button"
                aria-label="下一页"
                disabled={!table.getCanNextPage()}
                onClick={() => table.nextPage()}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] transition-colors hover:border-[var(--np-border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
