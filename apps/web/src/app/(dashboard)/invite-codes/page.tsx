'use client';

import { useMemo, useState } from 'react';
import { Copy, Edit3, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { ColumnDef } from '@tanstack/react-table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { inviteCodesApi } from '@/lib/api';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { InviteCode } from '@/types/api';
import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';
import { TableSkeleton } from '@/components/common/skeletons';
import { Button } from '@/components/ui/button';
import { Input, NumberInput, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Dialog } from '@/components/ui/dialog';
import { Tabs } from '@/components/ui/disclosure';
import { Progress } from '@/components/ui/display';
import { SplitBar } from '@/components/ui/atoms';
import { DataTable, type DataTableColumnMeta } from '@/components/ui/data-table';
import { useConfirm } from '@/components/ui/confirm';

const batchSchema = z.object({
  quantity: z.number().int('请输入整数').min(1, '至少生成 1 个').max(100, '单次最多 100 个'),
  maxUses: z.number().int('请输入整数').min(1, '至少可用 1 次'),
});

const customSchema = z.object({
  customCode: z
    .string()
    .trim()
    .min(1, '请输入邀请码')
    .regex(/^[a-zA-Z0-9]+$/, '只能包含字母和数字'),
  maxUses: z.number().int('请输入整数').min(1, '至少可用 1 次'),
});

type BatchValues = z.infer<typeof batchSchema>;
type CustomValues = z.infer<typeof customSchema>;

function UsageTrack({ usedCount, maxUses }: { usedCount: number; maxUses: number }) {
  const percent = maxUses > 0 ? Math.min(100, Math.round((usedCount / maxUses) * 100)) : 100;
  const color =
    percent >= 100
      ? 'var(--np-status-error)'
      : percent >= 50
        ? 'var(--np-status-warn)'
        : 'var(--np-status-online)';
  return (
    <div className="flex min-w-[132px] items-center gap-2">
      <Progress
        percent={percent}
        color={color}
        height={5}
        ariaLabel={`已使用 ${usedCount}/${maxUses}`}
        className="flex-1"
      />
      <span className="shrink-0 font-mono text-[12px] text-[var(--np-text-secondary)] tabular-nums">
        {usedCount}/{maxUses}
      </span>
    </div>
  );
}

export default function InviteCodesPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { isMobile } = useIsMobile();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<InviteCode[]>([]);
  const [activeTab, setActiveTab] = useState('all');

  const batchForm = useForm<BatchValues>({
    resolver: zodResolver(batchSchema),
    defaultValues: { quantity: 1, maxUses: 1 },
  });

  const customForm = useForm<CustomValues>({
    resolver: zodResolver(customSchema),
    defaultValues: { customCode: '', maxUses: 1 },
  });

  const { data, isLoading } = useQuery({
    queryKey: ['invite-codes'],
    queryFn: () => inviteCodesApi.list().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
  const codes = useMemo(() => data ?? [], [data]);

  const createMutation = useMutation({
    mutationFn: ({ quantity, maxUses }: BatchValues) =>
      inviteCodesApi.create(quantity, maxUses).then((r) => r.data),
    onSuccess: (newCodes) => {
      void queryClient.invalidateQueries({ queryKey: ['invite-codes'] });
      setCreateModalOpen(false);
      setGeneratedCodes(newCodes);
      setResultModalOpen(true);
      batchForm.reset({ quantity: 1, maxUses: 1 });
    },
    onError: () => toast.error('生成失败'),
  });

  const customMutation = useMutation({
    mutationFn: ({ customCode, maxUses }: CustomValues) =>
      inviteCodesApi.createCustom(customCode, maxUses).then((r) => r.data),
    onSuccess: (newCodes) => {
      void queryClient.invalidateQueries({ queryKey: ['invite-codes'] });
      setCustomModalOpen(false);
      setGeneratedCodes(newCodes);
      setResultModalOpen(true);
      customForm.reset({ customCode: '', maxUses: 1 });
    },
    onError: (err: unknown) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) {
        toast.error('该邀请码已存在，请换一个');
      } else {
        toast.error('创建失败');
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => inviteCodesApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invite-codes'] });
      toast.success('邀请码已删除');
    },
    onError: () => toast.error('删除失败'),
  });

  async function copyCode(text: string, msg = '已复制') {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(msg);
    } catch {
      toast.error('复制失败');
    }
  }

  const availableCodes = useMemo(() => codes.filter((c) => c.usedCount < c.maxUses), [codes]);
  const exhaustedCodes = useMemo(() => codes.filter((c) => c.usedCount >= c.maxUses), [codes]);
  const filteredCodes =
    activeTab === 'available'
      ? availableCodes
      : activeTab === 'exhausted'
        ? exhaustedCodes
        : codes;

  const columns = useMemo<ColumnDef<InviteCode, unknown>[]>(() => {
    const base: ColumnDef<InviteCode, unknown>[] = [
      {
        id: 'code',
        header: '邀请码',
        cell: ({ row }) => (
          <div className="inline-flex items-center gap-1.5">
            <code className="rounded-[4px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--np-text-primary)]">
              {row.original.code}
            </code>
            <Button
              variant="ghost"
              size="iconSm"
              aria-label={`复制邀请码 ${row.original.code}`}
              onClick={() => void copyCode(row.original.code, '已复制邀请码')}
            >
              <Copy className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
      {
        id: 'usage',
        header: '使用情况',
        meta: { width: 210 } satisfies DataTableColumnMeta,
        cell: ({ row }) => (
          <UsageTrack usedCount={row.original.usedCount} maxUses={row.original.maxUses} />
        ),
      },
    ];

    if (!isMobile) {
      base.push(
        {
          id: 'creator',
          header: '创建者',
          meta: { width: 110 } satisfies DataTableColumnMeta,
          cell: ({ row }) => (
            <span className="text-[var(--np-text-secondary)]">
              {row.original.creator?.username ?? '—'}
            </span>
          ),
        },
        {
          id: 'createdAt',
          header: '创建时间',
          meta: { width: 180 } satisfies DataTableColumnMeta,
          cell: ({ row }) => (
            <span className="font-mono text-[12px] text-[var(--np-text-secondary)] tabular-nums">
              {new Date(row.original.createdAt).toLocaleString('zh-CN')}
            </span>
          ),
        },
      );
    }

    base.push({
      id: 'action',
      header: '操作',
      meta: { width: 72, align: 'right', sticky: 'right' } satisfies DataTableColumnMeta,
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="iconSm"
          aria-label={`删除邀请码 ${row.original.code}`}
          onClick={() => {
            void confirm({
              title: '确认删除该邀请码？',
              description: `删除「${row.original.code}」后将无法再用于注册。`,
              confirmText: '删除',
              cancelText: '取消',
              danger: true,
              onConfirm: () => deleteMutation.mutateAsync(row.original.id),
            });
          }}
          className="text-[var(--np-status-error)] hover:bg-[var(--np-heat-timeout)] hover:text-[var(--np-status-error)]"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      ),
    });

    return base;
  }, [isMobile, confirm, deleteMutation]);

  const emptyNode = (
    <EmptyState
      title="暂无邀请码"
      description="生成邀请码后即可邀请新用户注册"
      actionLabel="生成邀请码"
      onAction={() => setCreateModalOpen(true)}
    />
  );

  const tableContent =
    isLoading && !data ? (
      <TableSkeleton />
    ) : (
      <DataTable
        ariaLabel="邀请码列表"
        data={filteredCodes}
        columns={columns}
        getRowId={(r) => r.id}
        pageSize={10}
        emptyState={emptyNode}
        rowClassName={(record) => (record.usedCount >= record.maxUses ? 'opacity-50' : undefined)}
      />
    );

  return (
    <>
      <PageHeader
        title="邀请码管理"
        extra={
          <>
            <Button
              variant="default"
              icon={<Edit3 className="size-3.5" aria-hidden="true" />}
              onClick={() => setCustomModalOpen(true)}
            >
              自定义邀请码
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="size-3.5" aria-hidden="true" />}
              onClick={() => setCreateModalOpen(true)}
            >
              生成邀请码
            </Button>
          </>
        }
      />

      {/* 合并 3 张统计卡 → 1 条总可用额度比例条 + 2 枚数字芯片 */}
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-4 py-3">
        <div className="flex min-w-[180px] flex-1 flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2 text-[12px]">
            <span className="font-medium text-[var(--np-text-secondary)]">邀请码额度分布</span>
            <span className="font-mono text-[var(--np-text-primary)] tabular-nums">
              共 {codes.length} 枚
            </span>
          </div>
          <SplitBar
            height={6}
            ariaLabel={`可用 ${availableCodes.length}，已用完 ${exhaustedCodes.length}`}
            total={codes.length}
            segments={[
              {
                key: 'available',
                value: availableCodes.length,
                color: 'var(--np-status-online)',
                label: '可用',
              },
              {
                key: 'exhausted',
                value: exhaustedCodes.length,
                color: 'var(--np-status-idle)',
                label: '已用完',
              },
            ]}
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2.5 py-1 text-[12px] font-medium text-[var(--np-text-primary)] tabular-nums">
            <span className="size-1.5 rounded-full bg-[var(--np-status-online)]" aria-hidden="true" />
            可用 {availableCodes.length}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-2.5 py-1 text-[12px] font-medium text-[var(--np-text-secondary)] tabular-nums">
            <span className="size-1.5 rounded-full bg-[var(--np-status-idle)]" aria-hidden="true" />
            已用完 {exhaustedCodes.length}
          </span>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        items={[
          { key: 'all', label: `全部 (${codes.length})`, children: tableContent },
          { key: 'available', label: `可用 (${availableCodes.length})`, children: tableContent },
          { key: 'exhausted', label: `已用完 (${exhaustedCodes.length})`, children: tableContent },
        ]}
      />

      {/* 自定义邀请码 */}
      <Dialog
        open={customModalOpen}
        title="自定义邀请码"
        width={440}
        onClose={() => {
          setCustomModalOpen(false);
          customForm.reset({ customCode: '', maxUses: 1 });
        }}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setCustomModalOpen(false);
                customForm.reset({ customCode: '', maxUses: 1 });
              }}
            >
              取消
            </Button>
            <Button
              variant="primary"
              loading={customMutation.isPending}
              onClick={customForm.handleSubmit((vals) => customMutation.mutate(vals))}
            >
              创建
            </Button>
          </>
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={customForm.handleSubmit((vals) => customMutation.mutate(vals))}
        >
          <Field
            label="邀请码"
            htmlFor="customCode"
            required
            error={customForm.formState.errors.customCode?.message}
          >
            <Input
              id="customCode"
              placeholder="仅限字母和数字"
              {...customForm.register('customCode')}
            />
          </Field>
          <Field
            label="最大使用次数"
            htmlFor="customMaxUses"
            required
            error={customForm.formState.errors.maxUses?.message}
          >
            <Controller
              control={customForm.control}
              name="maxUses"
              render={({ field }) => (
                <NumberInput
                  id="customMaxUses"
                  min={1}
                  value={field.value}
                  onValueChange={(v) => field.onChange(v ?? 0)}
                />
              )}
            />
          </Field>
        </form>
      </Dialog>

      {/* 批量生成邀请码 */}
      <Dialog
        open={createModalOpen}
        title="批量生成邀请码"
        width={440}
        onClose={() => {
          setCreateModalOpen(false);
          batchForm.reset({ quantity: 1, maxUses: 1 });
        }}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setCreateModalOpen(false);
                batchForm.reset({ quantity: 1, maxUses: 1 });
              }}
            >
              取消
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={batchForm.handleSubmit((vals) => createMutation.mutate(vals))}
            >
              生成
            </Button>
          </>
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={batchForm.handleSubmit((vals) => createMutation.mutate(vals))}
        >
          <Field
            label="生成数量（个）"
            htmlFor="batchQuantity"
            required
            error={batchForm.formState.errors.quantity?.message}
          >
            <Controller
              control={batchForm.control}
              name="quantity"
              render={({ field }) => (
                <NumberInput
                  id="batchQuantity"
                  min={1}
                  max={100}
                  value={field.value}
                  onValueChange={(v) => field.onChange(v ?? 0)}
                />
              )}
            />
          </Field>
          <Field
            label="每码可用次数（次）"
            htmlFor="batchMaxUses"
            required
            error={batchForm.formState.errors.maxUses?.message}
          >
            <Controller
              control={batchForm.control}
              name="maxUses"
              render={({ field }) => (
                <NumberInput
                  id="batchMaxUses"
                  min={1}
                  value={field.value}
                  onValueChange={(v) => field.onChange(v ?? 0)}
                />
              )}
            />
          </Field>
        </form>
      </Dialog>

      {/* 生成结果 */}
      <Dialog
        open={resultModalOpen}
        title={`已生成 ${generatedCodes.length} 个邀请码`}
        width={480}
        onClose={() => setResultModalOpen(false)}
        footer={
          <>
            <Button
              variant="default"
              icon={<Copy className="size-3.5" aria-hidden="true" />}
              onClick={() =>
                void copyCode(generatedCodes.map((c) => c.code).join('\n'), '已复制全部邀请码')
              }
            >
              一键复制全部
            </Button>
            <Button variant="primary" onClick={() => setResultModalOpen(false)}>
              关闭
            </Button>
          </>
        }
      >
        <Textarea
          value={generatedCodes.map((c) => c.code).join('\n')}
          readOnly
          rows={Math.min(10, Math.max(3, generatedCodes.length))}
          className="font-mono text-[12.5px]"
        />
      </Dialog>
    </>
  );
}
