'use client';

import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { ColumnDef } from '@tanstack/react-table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { recommendsApi } from '@/lib/api';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { ServerRecommend, ServerRecommendCategory } from '@/types/api';
import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';
import { TableSkeleton } from '@/components/common/skeletons';
import { Button } from '@/components/ui/button';
import { Input, NumberInput } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Dialog } from '@/components/ui/dialog';
import { Accordion } from '@/components/ui/disclosure';
import { Select, MultiSelect } from '@/components/ui/select';
import { Badge, Empty } from '@/components/ui/display';
import { DataTable, type DataTableColumnMeta } from '@/components/ui/data-table';
import { useConfirm } from '@/components/ui/confirm';

const COLOR_OPTIONS = [
  { value: 'var(--chart-4)', label: '紫罗兰' },
  { value: 'var(--np-accent)', label: '钴蓝' },
  { value: 'var(--np-status-online)', label: '翡翠绿' },
  { value: 'var(--np-status-warn)', label: '琥珀' },
  { value: 'var(--chart-2)', label: '青绿' },
  { value: 'var(--np-status-info)', label: '天青' },
  { value: 'var(--np-status-error)', label: '绯红' },
  { value: 'var(--chart-3)', label: '暖金' },
];

const catSchema = z.object({
  name: z.string().trim().min(1, '请输入分类名称'),
  description: z.string().optional(),
  color: z.string().optional(),
  featuredId: z.string().optional(),
  sortOrder: z.number().int().min(0, '排序不能小于 0'),
});

const recSchema = z.object({
  link: z.string().trim().min(1, '请输入链接'),
  categoryIds: z.array(z.string()).min(1, '请选择分类'),
  name: z.string().trim().min(1, '请输入服务商名称'),
  price: z.string().trim().min(1, '请输入价格'),
  regions: z.array(z.string()).min(1, '请选择或输入地区'),
  sortOrder: z.number().int().min(0, '排序不能小于 0'),
});

type CatFormValues = z.infer<typeof catSchema>;
type RecFormValues = z.infer<typeof recSchema>;

export default function RecommendsManagePage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { isMobile } = useIsMobile();

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<ServerRecommendCategory | null>(null);

  const [recModalOpen, setRecModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<ServerRecommend | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<string[]>([]);

  const catForm = useForm<CatFormValues>({
    resolver: zodResolver(catSchema),
    defaultValues: { name: '', description: '', color: '', featuredId: '', sortOrder: 0 },
  });

  const recForm = useForm<RecFormValues>({
    resolver: zodResolver(recSchema),
    defaultValues: { link: '', categoryIds: [], name: '', price: '', regions: [], sortOrder: 0 },
  });

  const { data, isLoading } = useQuery({
    queryKey: ['recommends'],
    queryFn: () => recommendsApi.list().then((r) => r.data),
  });
  const categories = useMemo(() => data ?? [], [data]);

  const activeKeys = useMemo(
    () => categories.map((c) => c.id).filter((id) => !collapsedIds.includes(id)),
    [categories, collapsedIds],
  );

  // ── Category mutations ──
  const createCatMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      description?: string;
      sortOrder?: number;
      color?: string;
      featuredId?: string;
    }) => recommendsApi.createCategory(payload),
    onSuccess: () => {
      toast.success('分类已创建');
      void qc.invalidateQueries({ queryKey: ['recommends'] });
      setCatModalOpen(false);
      catForm.reset();
    },
    onError: () => toast.error('创建失败'),
  });

  const updateCatMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        name?: string;
        description?: string;
        sortOrder?: number;
        color?: string;
        featuredId?: string;
      };
    }) => recommendsApi.updateCategory(id, payload),
    onSuccess: () => {
      toast.success('分类已更新');
      void qc.invalidateQueries({ queryKey: ['recommends'] });
      setCatModalOpen(false);
      setEditingCat(null);
      catForm.reset();
    },
    onError: () => toast.error('更新失败'),
  });

  const removeCatMutation = useMutation({
    mutationFn: (id: string) => recommendsApi.removeCategory(id),
    onSuccess: () => {
      toast.success('分类已删除');
      void qc.invalidateQueries({ queryKey: ['recommends'] });
    },
    onError: () => toast.error('删除失败'),
  });

  // ── Recommend mutations ──
  const createRecMutation = useMutation({
    mutationFn: (payload: {
      categoryIds: string[];
      name: string;
      price: string;
      regions: string[];
      link: string;
      sortOrder?: number;
    }) => recommendsApi.create(payload),
    onSuccess: () => {
      toast.success('服务商已创建');
      void qc.invalidateQueries({ queryKey: ['recommends'] });
      setRecModalOpen(false);
      recForm.reset();
    },
    onError: () => toast.error('创建失败'),
  });

  const updateRecMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        name?: string;
        price?: string;
        regions?: string[];
        link?: string;
        categoryIds?: string[];
        sortOrder?: number;
      };
    }) => recommendsApi.update(id, payload),
    onSuccess: () => {
      toast.success('服务商已更新');
      void qc.invalidateQueries({ queryKey: ['recommends'] });
      setRecModalOpen(false);
      setEditingRec(null);
      recForm.reset();
    },
    onError: () => toast.error('更新失败'),
  });

  const removeRecMutation = useMutation({
    mutationFn: (id: string) => recommendsApi.remove(id),
    onSuccess: () => {
      toast.success('服务商已删除');
      void qc.invalidateQueries({ queryKey: ['recommends'] });
    },
    onError: () => toast.error('删除失败'),
  });

  async function handleExtract() {
    const url = recForm.getValues('link').trim();
    if (!url) {
      toast.warning('请先输入链接');
      return;
    }
    setExtracting(true);
    try {
      const res = await recommendsApi.extract(url);
      const result = res.data;
      recForm.setValue('name', result.name, { shouldValidate: true });
      recForm.setValue('price', result.price, { shouldValidate: true });
      recForm.setValue('regions', result.regions, { shouldValidate: true });
      toast.success('识别成功');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof msg === 'string' ? msg : '自动识别失败，请手动填写');
    } finally {
      setExtracting(false);
    }
  }

  function openAddCat() {
    setEditingCat(null);
    catForm.reset({ name: '', description: '', color: '', featuredId: '', sortOrder: 0 });
    setCatModalOpen(true);
  }

  function openEditCat(cat: ServerRecommendCategory) {
    setEditingCat(cat);
    catForm.reset({
      name: cat.name,
      description: cat.description ?? '',
      sortOrder: cat.sortOrder,
      color: cat.color ?? '',
      featuredId: cat.featuredId ?? '',
    });
    setCatModalOpen(true);
  }

  function submitCat(values: CatFormValues) {
    const payload = {
      name: values.name,
      description: values.description || undefined,
      sortOrder: values.sortOrder,
      color: values.color || undefined,
      featuredId: values.featuredId || undefined,
    };
    if (editingCat) {
      updateCatMutation.mutate({ id: editingCat.id, payload });
    } else {
      createCatMutation.mutate(payload);
    }
  }

  function openAddRec() {
    setEditingRec(null);
    recForm.reset({ link: '', categoryIds: [], name: '', price: '', regions: [], sortOrder: 0 });
    setRecModalOpen(true);
  }

  function openEditRec(rec: ServerRecommend) {
    setEditingRec(rec);
    recForm.reset({
      categoryIds: rec.categories?.map((c) => c.category.id) ?? [],
      name: rec.name,
      price: rec.price,
      regions: rec.regions,
      link: rec.link,
      sortOrder: rec.sortOrder,
    });
    setRecModalOpen(true);
  }

  function submitRec(values: RecFormValues) {
    if (editingRec) {
      updateRecMutation.mutate({ id: editingRec.id, payload: values });
    } else {
      createRecMutation.mutate(values);
    }
  }

  const recColumns = useMemo<ColumnDef<ServerRecommend, unknown>[]>(() => {
    const cols: ColumnDef<ServerRecommend, unknown>[] = [
      {
        id: 'name',
        header: '名称',
        cell: ({ row }) => (
          <span className="font-medium text-[var(--np-text-primary)]">{row.original.name}</span>
        ),
      },
      {
        id: 'price',
        header: '价格',
        meta: { width: 130 } satisfies DataTableColumnMeta,
        cell: ({ row }) => (
          <span className="font-mono text-[12.5px] tabular-nums">{row.original.price}</span>
        ),
      },
    ];

    if (!isMobile) {
      cols.push(
        {
          id: 'regions',
          header: '地区',
          cell: ({ row }) => (
            <div className="flex flex-wrap gap-1">
              {row.original.regions?.map((r) => (
                <Badge key={r} variant="neutral">
                  {r}
                </Badge>
              ))}
            </div>
          ),
        },
        {
          id: 'link',
          header: '链接',
          cell: ({ row }) => (
            <a
              href={row.original.link}
              target="_blank"
              rel="noopener noreferrer"
              className="block max-w-[220px] truncate text-[var(--np-accent)] hover:underline"
            >
              {row.original.link}
            </a>
          ),
        },
        {
          id: 'sortOrder',
          header: '排序',
          meta: { width: 72, align: 'right' } satisfies DataTableColumnMeta,
          cell: ({ row }) => (
            <span className="font-mono text-[12px] text-[var(--np-text-secondary)] tabular-nums">
              {row.original.sortOrder}
            </span>
          ),
        },
      );
    }

    cols.push({
      id: 'actions',
      header: '操作',
      meta: { width: 92, align: 'right', sticky: 'right' } satisfies DataTableColumnMeta,
      cell: ({ row }) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="iconSm"
            aria-label={`编辑 ${row.original.name}`}
            onClick={() => openEditRec(row.original)}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="iconSm"
            aria-label={`删除 ${row.original.name}`}
            onClick={() => {
              void confirm({
                title: '确认删除该服务商？',
                description: `将从所有分类中移除「${row.original.name}」。`,
                confirmText: '删除',
                cancelText: '取消',
                danger: true,
                onConfirm: () => removeRecMutation.mutateAsync(row.original.id),
              });
            }}
            className="text-[var(--np-status-error)] hover:bg-[var(--np-heat-timeout)] hover:text-[var(--np-status-error)]"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    });

    return cols;
  }, [isMobile]);

  const accordionItems = categories.map((cat) => {
    const recommends = cat.recommends.map((r) => r.recommend);
    return {
      key: cat.id,
      label: (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {cat.color && (
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full border border-[var(--np-border-subtle)]"
              style={{ background: cat.color }}
            />
          )}
          <span className="truncate font-semibold text-[var(--np-text-primary)]">{cat.name}</span>
          <span className="shrink-0 text-[12px] font-normal text-[var(--np-text-muted)] tabular-nums">
            {recommends.length} 个服务商
          </span>
        </div>
      ),
      extra: (
        <div className="flex items-center gap-1 pr-2">
          <Button
            variant="ghost"
            size="iconSm"
            aria-label={`编辑分类 ${cat.name}`}
            onClick={() => openEditCat(cat)}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="iconSm"
            aria-label={`删除分类 ${cat.name}`}
            onClick={() => {
              void confirm({
                title: '确认删除该分类？',
                description: '删除分类会同时删除其下所有服务商推荐。',
                confirmText: '删除',
                cancelText: '取消',
                danger: true,
                onConfirm: () => removeCatMutation.mutateAsync(cat.id),
              });
            }}
            className="text-[var(--np-status-error)] hover:bg-[var(--np-heat-timeout)] hover:text-[var(--np-status-error)]"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
      children:
        recommends.length === 0 ? (
          <Empty description="该分类暂无服务商" className="py-4" />
        ) : (
          <DataTable
            ariaLabel={`${cat.name} 服务商列表`}
            data={recommends}
            columns={recColumns}
            getRowId={(r) => r.id}
            pageSize={recommends.length > 10 ? 10 : 0}
          />
        ),
    };
  });

  const colorOptionsWithCurrent = useMemo(() => {
    const base = COLOR_OPTIONS.map((opt) => ({
      value: opt.value,
      label: opt.label,
      renderLabel: (
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-3 shrink-0 rounded-full border border-[var(--np-border-subtle)]"
            style={{ background: opt.value }}
          />
          <span>{opt.label}</span>
        </span>
      ),
    }));
    const existing = editingCat?.color;
    if (existing && !COLOR_OPTIONS.some((o) => o.value === existing)) {
      base.unshift({
        value: existing,
        label: `当前色 (${existing})`,
        renderLabel: (
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-3 shrink-0 rounded-full border border-[var(--np-border-subtle)]"
              style={{ background: existing }}
            />
            <span>当前自定义色</span>
          </span>
        ),
      });
    }
    return base;
  }, [editingCat?.color]);

  return (
    <>
      <PageHeader
        title="服务器推荐管理"
        extra={
          <>
            <Button
              variant="default"
              icon={<Plus className="size-3.5" aria-hidden="true" />}
              onClick={openAddCat}
            >
              新增分类
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="size-3.5" aria-hidden="true" />}
              onClick={openAddRec}
            >
              新增服务商
            </Button>
          </>
        }
      />

      {isLoading && !data ? (
        <TableSkeleton />
      ) : categories.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]">
          <EmptyState
            title="暂无分类"
            description="创建分类后即可添加服务商推荐"
            actionLabel="新增分类"
            onAction={openAddCat}
          />
        </div>
      ) : (
        <Accordion
          multiple
          value={activeKeys}
          onValueChange={(nextKeys) => {
            const activeSet = new Set(nextKeys);
            setCollapsedIds(categories.map((c) => c.id).filter((id) => !activeSet.has(id)));
          }}
          items={accordionItems}
        />
      )}

      {/* 分类弹窗 */}
      <Dialog
        open={catModalOpen}
        title={editingCat ? '编辑分类' : '新增分类'}
        width={460}
        onClose={() => {
          setCatModalOpen(false);
          setEditingCat(null);
          catForm.reset();
        }}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setCatModalOpen(false);
                setEditingCat(null);
                catForm.reset();
              }}
            >
              取消
            </Button>
            <Button
              variant="primary"
              loading={createCatMutation.isPending || updateCatMutation.isPending}
              onClick={catForm.handleSubmit(submitCat)}
            >
              确定
            </Button>
          </>
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={catForm.handleSubmit(submitCat)}
          noValidate
        >
          <Field
            label="名称"
            htmlFor="catName"
            required
            error={catForm.formState.errors.name?.message}
          >
            <Input
              id="catName"
              placeholder="例如：高性价比 VPS"
              {...catForm.register('name')}
            />
          </Field>
          <Field label="描述" htmlFor="catDesc">
            <Input
              id="catDesc"
              placeholder="分类描述（可选）"
              {...catForm.register('description')}
            />
          </Field>
          <Field label="主题色" htmlFor="catColor">
            <Controller
              control={catForm.control}
              name="color"
              render={({ field }) => (
                <Select
                  id="catColor"
                  allowClear
                  placeholder="默认按名称自动匹配"
                  value={field.value || undefined}
                  onValueChange={(v) => field.onChange(v ?? '')}
                  options={colorOptionsWithCurrent}
                />
              )}
            />
          </Field>
          <Field label="推荐服务商" htmlFor="catFeatured">
            <Controller
              control={catForm.control}
              name="featuredId"
              render={({ field }) => (
                <Select
                  id="catFeatured"
                  allowClear
                  placeholder="无"
                  value={field.value || undefined}
                  onValueChange={(v) => field.onChange(v ?? '')}
                  options={(editingCat?.recommends ?? []).map((r) => ({
                    value: r.recommend.id,
                    label: r.recommend.name,
                  }))}
                />
              )}
            />
          </Field>
          <Field
            label="排序"
            htmlFor="catSort"
            error={catForm.formState.errors.sortOrder?.message}
          >
            <Controller
              control={catForm.control}
              name="sortOrder"
              render={({ field }) => (
                <NumberInput
                  id="catSort"
                  min={0}
                  placeholder="数字越小越靠前"
                  value={field.value}
                  onValueChange={(v) => field.onChange(v ?? 0)}
                />
              )}
            />
          </Field>
        </form>
      </Dialog>

      {/* 服务商弹窗 */}
      <Dialog
        open={recModalOpen}
        title={editingRec ? '编辑服务商' : '新增服务商'}
        width={560}
        onClose={() => {
          setRecModalOpen(false);
          setEditingRec(null);
          recForm.reset();
        }}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setRecModalOpen(false);
                setEditingRec(null);
                recForm.reset();
              }}
            >
              取消
            </Button>
            <Button
              variant="primary"
              loading={createRecMutation.isPending || updateRecMutation.isPending}
              onClick={recForm.handleSubmit(submitRec)}
            >
              确定
            </Button>
          </>
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={recForm.handleSubmit(submitRec)}
          noValidate
        >
          <Field
            label="链接"
            htmlFor="recLink"
            required
            error={recForm.formState.errors.link?.message}
          >
            <div className="flex items-center gap-2">
              <Input
                id="recLink"
                placeholder="https://example.com/aff/xxx"
                className="flex-1"
                {...recForm.register('link')}
              />
              <Button
                variant="default"
                icon={<Search className="size-3.5" aria-hidden="true" />}
                loading={extracting}
                onClick={() => void handleExtract()}
              >
                自动识别
              </Button>
            </div>
          </Field>

          <Field
            label="分类"
            htmlFor="recCategories"
            required
            error={recForm.formState.errors.categoryIds?.message}
          >
            <Controller
              control={recForm.control}
              name="categoryIds"
              render={({ field }) => (
                <MultiSelect
                  id="recCategories"
                  placeholder="选择分类（可多选）"
                  value={field.value}
                  onValueChange={field.onChange}
                  options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
                />
              )}
            />
          </Field>

          <Field
            label="名称"
            htmlFor="recName"
            required
            error={recForm.formState.errors.name?.message}
          >
            <Input
              id="recName"
              placeholder="例如：RackNerd"
              {...recForm.register('name')}
            />
          </Field>

          <Field
            label="价格"
            htmlFor="recPrice"
            required
            error={recForm.formState.errors.price?.message}
          >
            <Input
              id="recPrice"
              placeholder="例如：$11.88/年"
              {...recForm.register('price')}
            />
          </Field>

          <Field
            label="地区"
            htmlFor="recRegions"
            required
            error={recForm.formState.errors.regions?.message}
          >
            <Controller
              control={recForm.control}
              name="regions"
              render={({ field }) => (
                <MultiSelect
                  id="recRegions"
                  allowCreate
                  placeholder="输入地区后回车，如：美国、日本"
                  value={field.value}
                  onValueChange={field.onChange}
                />
              )}
            />
          </Field>

          <Field
            label="排序"
            htmlFor="recSort"
            error={recForm.formState.errors.sortOrder?.message}
          >
            <Controller
              control={recForm.control}
              name="sortOrder"
              render={({ field }) => (
                <NumberInput
                  id="recSort"
                  min={0}
                  placeholder="数字越小越靠前"
                  value={field.value}
                  onValueChange={(v) => field.onChange(v ?? 0)}
                />
              )}
            />
          </Field>
        </form>
      </Dialog>
    </>
  );
}
