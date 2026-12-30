'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usersApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { UserRecord } from '@/types/api';
import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';
import { TableSkeleton } from '@/components/common/skeletons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/display';
import { Checkbox } from '@/components/ui/disclosure';
import { Select } from '@/components/ui/select';
import { useConfirm } from '@/components/ui/confirm';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 10;

const ROLE_LABELS: Record<string, string> = {
  ADMIN: '管理员',
  OPERATOR: '普通',
  VIEWER: '订阅',
};

const ROLE_BADGE_VARIANT: Record<string, 'error' | 'accent' | 'neutral'> = {
  ADMIN: 'error',
  OPERATOR: 'accent',
  VIEWER: 'neutral',
};

const ROLE_FILTER_OPTIONS = [
  { value: 'ADMIN', label: '管理员' },
  { value: 'OPERATOR', label: '普通' },
  { value: 'VIEWER', label: '订阅' },
] as const;

export default function UsersPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const currentUser = useAuthStore((s) => s.user);
  const { isMobile } = useIsMobile();

  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchRole, setBatchRole] = useState<string | undefined>(undefined);
  const [batchPending, setBatchPending] = useState(false);
  const [page, setPage] = useState(0);

  const { data, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
  const users = useMemo(() => data ?? [], [data]);

  const roleCounts = useMemo(() => {
    const counts = { ADMIN: 0, OPERATOR: 0, VIEWER: 0 };
    for (const u of users) {
      if (u.role in counts) counts[u.role as keyof typeof counts] += 1;
    }
    return counts;
  }, [users]);

  const filteredUsers = useMemo(
    () => (roleFilter ? users.filter((u) => u.role === roleFilter) : users),
    [users, roleFilter],
  );

  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageUsers = useMemo(
    () => filteredUsers.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filteredUsers, safePage],
  );

  const selectableOnPage = useMemo(
    () =>
      pageUsers.filter((u) => u.id !== currentUser?.id && u.role !== 'ADMIN').map((u) => u.id),
    [pageUsers, currentUser?.id],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allPageSelected =
    selectableOnPage.length > 0 && selectableOnPage.every((id) => selectedSet.has(id));

  const updateRoleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => usersApi.updateRole(id, role),
    onMutate: async ({ id, role }) => {
      await queryClient.cancelQueries({ queryKey: ['users'] });
      const previous = queryClient.getQueryData<UserRecord[]>(['users']);
      queryClient.setQueryData<UserRecord[]>(['users'], (old) =>
        old?.map((u) => (u.id === id ? { ...u, role: role as UserRecord['role'] } : u)),
      );
      return { previous };
    },
    onSuccess: () => {
      toast.success('角色已更新');
    },
    onError: (err: unknown, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(['users'], context.previous);
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? '更新失败');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => usersApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success('用户已删除');
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? '删除失败');
    },
  });

  async function handleBatchUpdate() {
    if (!batchRole || selectedIds.length === 0) return;
    setBatchPending(true);
    try {
      await Promise.all(selectedIds.map((id) => usersApi.updateRole(id, batchRole)));
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success(`已将 ${selectedIds.length} 个用户角色更新为「${ROLE_LABELS[batchRole]}」`);
      setSelectedIds([]);
      setBatchRole(undefined);
    } catch {
      toast.error('批量更新角色失败');
    } finally {
      setBatchPending(false);
    }
  }

  function handleDelete(record: UserRecord) {
    void confirm({
      title: '确认删除该用户？',
      description: '删除后无法恢复，该用户的所有数据将保留但账号不可登录。',
      confirmText: '删除',
      cancelText: '取消',
      danger: true,
      onConfirm: () => deleteMutation.mutateAsync(record.id),
    });
  }

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id),
    );
  }

  function toggleAllPage(checked: boolean) {
    const next = new Set(selectedSet);
    for (const id of selectableOnPage) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    setSelectedIds([...next]);
  }

  return (
    <>
      <PageHeader title="用户管理" />

      {/* 轻量角色分布筛选条（保持表格为主） */}
      {!isLoading && users.length > 0 && (
        <div
          role="group"
          aria-label="按角色筛选"
          className="mb-4 flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={roleFilter === null}
            onClick={() => {
              setRoleFilter(null);
              setPage(0);
            }}
            className={cn(
              'cursor-pointer rounded-full border px-2.5 py-1 text-[12px] font-medium tabular-nums transition-colors',
              roleFilter === null
                ? 'border-[var(--np-accent)] bg-[var(--np-accent-subtle)] text-[var(--np-accent)]'
                : 'border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)]',
            )}
          >
            全部 {users.length}
          </button>
          {ROLE_FILTER_OPTIONS.map((opt) => {
            const active = roleFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setRoleFilter(active ? null : opt.value);
                  setPage(0);
                }}
                className={cn(
                  'cursor-pointer rounded-full border px-2.5 py-1 text-[12px] font-medium tabular-nums transition-colors',
                  active
                    ? 'border-[var(--np-accent)] bg-[var(--np-accent-subtle)] text-[var(--np-accent)]'
                    : 'border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)]',
                )}
              >
                {opt.label} {roleCounts[opt.value]}
              </button>
            );
          })}
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-3.5 py-2.5">
          <span className="text-[12.5px] text-[var(--np-text-secondary)]">
            已选 <strong className="text-[var(--np-text-primary)] tabular-nums">{selectedIds.length}</strong> 人，批量设置角色：
          </span>
          <div className="w-[112px]">
            <Select
              size="sm"
              ariaLabel="批量设置角色"
              value={batchRole}
              placeholder="选择角色"
              onValueChange={setBatchRole}
              options={[
                { value: 'OPERATOR', label: '普通' },
                { value: 'VIEWER', label: '订阅' },
              ]}
            />
          </div>
          <Button
            variant="primary"
            size="sm"
            loading={batchPending}
            disabled={!batchRole}
            onClick={() => void handleBatchUpdate()}
          >
            确认修改
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={batchPending}
            onClick={() => {
              setSelectedIds([]);
              setBatchRole(undefined);
            }}
          >
            取消
          </Button>
        </div>
      )}

      {isLoading && !data ? (
        <TableSkeleton />
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]">
          <EmptyState
            title="暂无匹配用户"
            description={roleFilter ? '当前角色筛选下没有用户' : '系统尚未有注册用户'}
            actionLabel={roleFilter ? '查看全部用户' : undefined}
            onAction={roleFilter ? () => setRoleFilter(null) : undefined}
          />
        </div>
      ) : (
        <div className="w-full overflow-hidden rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]">
          <div className="w-full overflow-x-auto">
            <table
              aria-label="用户列表"
              className="w-full border-collapse text-left text-[13px] text-[var(--np-text-primary)]"
            >
              <thead>
                <tr className="border-b border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]">
                  <th className="w-9 px-3 py-2.5 text-center">
                    <Checkbox
                      checked={allPageSelected}
                      disabled={selectableOnPage.length === 0}
                      onCheckedChange={toggleAllPage}
                      aria-label="选择本页可操作用户"
                    />
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                    用户名
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                    角色
                  </th>
                  {!isMobile && (
                    <th className="whitespace-nowrap px-3 py-2.5 text-[12px] font-medium text-[var(--np-text-secondary)]">
                      注册时间
                    </th>
                  )}
                  <th className="sticky right-0 z-10 w-20 whitespace-nowrap bg-[var(--np-bg-surface-2)] px-3 py-2.5 text-right text-[12px] font-medium text-[var(--np-text-secondary)]">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageUsers.map((record) => {
                  const isSelf = record.id === currentUser?.id;
                  const isAdmin = record.role === 'ADMIN';
                  const canManage = !isSelf && !isAdmin;
                  const selected = selectedSet.has(record.id);

                  return (
                    <tr
                      key={record.id}
                      className={cn(
                        'group/row border-b border-[var(--np-border-subtle)] last:border-b-0 transition-colors',
                        selected
                          ? 'bg-[var(--np-accent-subtle)]'
                          : 'bg-[var(--np-bg-surface-1)] hover:bg-[var(--np-bg-surface-2)]',
                      )}
                    >
                      <td className="px-3 py-2 text-center">
                        <Checkbox
                          checked={selected}
                          disabled={!canManage}
                          onCheckedChange={(checked) => toggleRow(record.id, checked)}
                          aria-label={`选择用户 ${record.username}`}
                        />
                      </td>
                      <td className="px-3 py-2 font-medium text-[var(--np-text-primary)]">
                        <span className="inline-flex items-center gap-2">
                          <span>{record.username}</span>
                          {isSelf && (
                            <span className="text-[11px] font-normal text-[var(--np-text-muted)]">当前</span>
                          )}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {canManage ? (
                          <div className="w-[96px]">
                            <Select
                              size="sm"
                              ariaLabel={`${record.username} 角色`}
                              value={record.role}
                              onValueChange={(newRole) => {
                                if (newRole && newRole !== record.role) {
                                  updateRoleMutation.mutate({ id: record.id, role: newRole });
                                }
                              }}
                              options={[
                                { value: 'OPERATOR', label: '普通' },
                                { value: 'VIEWER', label: '订阅' },
                              ]}
                            />
                          </div>
                        ) : (
                          <Badge variant={ROLE_BADGE_VARIANT[record.role] ?? 'neutral'}>
                            {ROLE_LABELS[record.role] ?? record.role}
                          </Badge>
                        )}
                      </td>
                      {!isMobile && (
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[12px] text-[var(--np-text-secondary)] tabular-nums">
                          {new Date(record.createdAt).toLocaleString('zh-CN')}
                        </td>
                      )}
                      <td className="sticky right-0 z-[1] bg-[var(--np-bg-surface-1)] px-3 py-2 text-right group-hover/row:bg-[var(--np-bg-surface-2)]">
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="iconSm"
                            aria-label={`删除用户 ${record.username}`}
                            onClick={() => handleDelete(record)}
                            className="text-[var(--np-status-error)] hover:bg-[var(--np-heat-timeout)] hover:text-[var(--np-status-error)]"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] px-3 py-2 text-[12px] text-[var(--np-text-secondary)] tabular-nums">
            <span>共 {filteredUsers.length} 条</span>
            {pageCount > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="上一页"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] transition-colors hover:border-[var(--np-border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <span className="min-w-[54px] text-center font-mono text-[12px] text-[var(--np-text-primary)]">
                  {safePage + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  aria-label="下一页"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] transition-colors hover:border-[var(--np-border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
