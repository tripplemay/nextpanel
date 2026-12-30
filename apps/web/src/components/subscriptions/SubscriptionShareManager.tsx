'use client';

import { useState } from 'react';
import { Plus, Trash2, User } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { subscriptionsApi, usersApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Avatar, Empty, Spinner } from '@/components/ui/display';
import { useConfirm } from '@/components/ui/confirm';
import type { SubscriptionShare } from '@/types/api';

interface Props {
  subscriptionId: string;
}

export default function SubscriptionShareManager({ subscriptionId }: Props) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [selectedUserId, setSelectedUserId] = useState<string | undefined>();

  const { data: shares = [], isLoading: sharesLoading } = useQuery({
    queryKey: ['subscription-shares', subscriptionId],
    queryFn: () => subscriptionsApi.listShares(subscriptionId).then((r) => r.data),
  });

  const { data: viewers = [], isLoading: viewersLoading } = useQuery({
    queryKey: ['users-viewers'],
    queryFn: () => usersApi.listViewers().then((r) => r.data),
    staleTime: 0,
  });

  const addMutation = useMutation({
    mutationFn: (userId: string) => subscriptionsApi.addShare(subscriptionId, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscription-shares', subscriptionId] });
      qc.invalidateQueries({ queryKey: ['subscriptions'] });
      setSelectedUserId(undefined);
    },
    onError: () => toast.error('添加分享失败，请重试'),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => subscriptionsApi.removeShare(subscriptionId, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscription-shares', subscriptionId] });
      qc.invalidateQueries({ queryKey: ['subscriptions'] });
    },
    onError: () => toast.error('取消分享失败，请重试'),
  });

  const sharedUserIds = new Set(shares.map((s: SubscriptionShare) => s.userId));
  const availableViewers = viewers.filter((v) => !sharedUserIds.has(v.id));

  function handleRemove(share: SubscriptionShare) {
    void confirm({
      title: '确认取消分享？',
      description: `取消后 ${share.user.username} 的专属订阅链接将立即失效。`,
      confirmText: '确认',
      cancelText: '取消',
      danger: true,
      onConfirm: () => removeMutation.mutateAsync(share.userId),
    });
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex w-full items-center gap-2">
        <div className="min-w-0 flex-1">
          <Select
            ariaLabel="选择 VIEWER 用户"
            placeholder={viewersLoading ? '加载用户中…' : '选择 VIEWER 用户'}
            value={selectedUserId}
            onValueChange={setSelectedUserId}
            disabled={viewersLoading}
            options={availableViewers.map((v) => ({ value: v.id, label: v.username }))}
          />
        </div>
        <Button
          variant="primary"
          icon={<Plus className="size-3.5" aria-hidden="true" />}
          loading={addMutation.isPending}
          disabled={!selectedUserId}
          onClick={() => selectedUserId && addMutation.mutate(selectedUserId)}
        >
          添加
        </Button>
      </div>

      {!viewersLoading && availableViewers.length === 0 && shares.length === 0 && (
        <p className="m-0 text-[12px] text-[var(--np-text-muted)]">暂无可分享的 VIEWER 用户</p>
      )}

      {sharesLoading ? (
        <div className="flex justify-center py-4">
          <Spinner size="sm" />
        </div>
      ) : shares.length === 0 ? (
        <Empty description="暂未分享给任何用户" className="py-4" />
      ) : (
        <ul className="m-0 list-none divide-y divide-[var(--np-border-subtle)] overflow-hidden rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-0">
          {shares.map((share: SubscriptionShare) => (
            <li
              key={share.userId}
              className="flex items-center justify-between gap-3 px-3 py-2 transition-colors duration-150 hover:bg-[var(--np-bg-surface-2)]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar size={26} text={<User className="size-3.5" aria-hidden="true" />} />
                <span className="truncate text-[13px] text-[var(--np-text-primary)]">
                  {share.user.username}
                </span>
              </div>
              <Button
                size="sm"
                variant="dangerOutline"
                icon={<Trash2 className="size-3.5" aria-hidden="true" />}
                loading={removeMutation.isPending && removeMutation.variables === share.userId}
                onClick={() => handleRemove(share)}
              >
                移除
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
