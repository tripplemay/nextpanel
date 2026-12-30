'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Plug, Trash2, XCircle } from 'lucide-react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { openRouterApi } from '@/lib/api';
import PageHeader from '@/components/common/PageHeader';
import AppCard from '@/components/common/AppCard';
import { Button } from '@/components/ui/button';
import { Input, PasswordInput } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Alert, Badge } from '@/components/ui/display';
import { useConfirm } from '@/components/ui/confirm';
import type { UpsertOpenRouterSettingDto } from '@/types/api';

const schema = z.object({
  apiKey: z.string(),
  model: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

function formatPrice(prompt: string, completion: string): string {
  const p = parseFloat(prompt) * 1_000_000;
  const c = parseFloat(completion) * 1_000_000;
  if (p === 0 && c === 0) return '免费';
  return `$${p.toFixed(2)} / $${c.toFixed(2)} per 1M tokens`;
}

export default function OpenRouterSettingsPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const { data: setting } = useQuery({
    queryKey: ['openrouter-settings'],
    queryFn: () => openRouterApi.getSettings().then((r) => r.data),
  });

  const { data: models } = useQuery({
    queryKey: ['openrouter-models'],
    queryFn: () => openRouterApi.listModels().then((r) => r.data),
    enabled: !!setting,
    staleTime: 10 * 60 * 1000,
  });

  const {
    register,
    control,
    handleSubmit,
    getValues,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { apiKey: '', model: 'anthropic/claude-sonnet-4' },
  });

  useEffect(() => {
    if (setting) {
      reset({ model: setting.model, apiKey: '' });
    }
  }, [setting, reset]);

  const saveMutation = useMutation({
    mutationFn: (values: UpsertOpenRouterSettingDto) => openRouterApi.upsertSettings(values),
    onSuccess: () => {
      toast.success('OpenRouter 配置已保存');
      setTestResult(null);
      void qc.invalidateQueries({ queryKey: ['openrouter-settings'] });
      void qc.invalidateQueries({ queryKey: ['openrouter-models'] });
    },
    onError: (err: { response?: { data?: { message?: string | string[] } } }) => {
      const msg = err.response?.data?.message;
      toast.error(Array.isArray(msg) ? msg[0] : msg ?? '保存失败');
    },
  });

  const removeMutation = useMutation({
    mutationFn: () => openRouterApi.removeSettings(),
    onSuccess: () => {
      toast.success('OpenRouter 配置已删除');
      reset({ apiKey: '', model: 'anthropic/claude-sonnet-4' });
      setTestResult(null);
      void qc.invalidateQueries({ queryKey: ['openrouter-settings'] });
      void qc.invalidateQueries({ queryKey: ['openrouter-models'] });
    },
    onError: () => toast.error('删除失败'),
  });

  function onSubmit(values: FormValues) {
    if (!setting && !values.apiKey.trim()) {
      setError('apiKey', { message: '请输入 API Key' });
      return;
    }
    if (setting && !values.apiKey.trim()) {
      toast.warning('更新配置时需要重新输入 API Key');
      return;
    }
    saveMutation.mutate({ apiKey: values.apiKey.trim(), model: values.model });
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const model = getValues('model');
      const res = await openRouterApi.test(model || undefined);
      setTestResult(res.data);
      if (res.data.success) {
        toast.success(res.data.message);
      } else {
        toast.error(res.data.message);
      }
    } catch {
      setTestResult({ success: false, message: '测试请求失败' });
      toast.error('测试请求失败');
    } finally {
      setTesting(false);
    }
  }

  function handleRemove() {
    void confirm({
      title: '确认删除 OpenRouter 配置？',
      description: '删除后将无法使用 AI 自动识别服务商信息。',
      confirmText: '删除',
      cancelText: '取消',
      danger: true,
      onConfirm: () => removeMutation.mutateAsync(),
    });
  }

  const modelOptions = (models ?? []).map((m) => ({
    value: m.id,
    label: m.name,
    description: `${m.id} · ${formatPrice(m.promptPrice, m.completionPrice)}`,
  }));

  return (
    <>
      <PageHeader title="OpenRouter" />

      <div className="max-w-[640px]">
        <AppCard size="sm">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {setting ? (
                <>
                  <Badge
                    variant="success"
                    icon={<CheckCircle2 className="size-3" aria-hidden="true" />}
                  >
                    已配置
                  </Badge>
                  <span className="text-[12.5px] text-[var(--np-text-secondary)]">
                    当前模型：<code className="font-mono text-[var(--np-text-primary)]">{setting.model}</code>
                  </span>
                </>
              ) : (
                <Badge variant="neutral">未配置</Badge>
              )}
              {testResult && (
                <Badge
                  variant={testResult.success ? 'success' : 'error'}
                  icon={
                    testResult.success ? (
                      <CheckCircle2 className="size-3" aria-hidden="true" />
                    ) : (
                      <XCircle className="size-3" aria-hidden="true" />
                    )
                  }
                >
                  {testResult.message}
                </Badge>
              )}
            </div>

            <Alert
              variant="info"
              title="配置说明"
              description={
                <div className="flex flex-col gap-1">
                  <div>OpenRouter 用于服务器推荐功能中的 AI 自动识别。</div>
                  <div>配置 API Key 后，添加服务商时可通过 URL 自动提取名称、价格和地区信息。</div>
                  <div className="mt-1">
                    前往{' '}
                    <a
                      href="https://openrouter.ai/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--np-accent)] hover:underline"
                    >
                      openrouter.ai/keys
                    </a>{' '}
                    获取 API Key
                  </div>
                </div>
              }
            />

            <form
              className="flex max-w-[560px] flex-col gap-4"
              onSubmit={handleSubmit(onSubmit)}
              noValidate
            >
              <Field
                label="API Key"
                htmlFor="orApiKey"
                required={!setting}
                description={setting ? '留空保持不变' : undefined}
                error={errors.apiKey?.message}
              >
                <PasswordInput
                  id="orApiKey"
                  placeholder="sk-or-..."
                  {...register('apiKey')}
                />
              </Field>

              <Field label="模型" htmlFor="orModel">
                {setting && models ? (
                  <Controller
                    control={control}
                    name="model"
                    render={({ field }) => (
                      <Select
                        id="orModel"
                        value={field.value}
                        onValueChange={(v) => field.onChange(v ?? '')}
                        placeholder="选择模型"
                        options={modelOptions}
                      />
                    )}
                  />
                ) : (
                  <Input
                    id="orModel"
                    placeholder="anthropic/claude-sonnet-4（保存 API Key 后可选择模型）"
                    {...register('model')}
                  />
                )}
              </Field>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="primary" loading={saveMutation.isPending}>
                  保存
                </Button>
                {setting && (
                  <>
                    <Button
                      variant="default"
                      icon={<Plug className="size-3.5" aria-hidden="true" />}
                      loading={testing}
                      onClick={() => void handleTest()}
                    >
                      测试连接
                    </Button>
                    <Button
                      variant="dangerOutline"
                      icon={<Trash2 className="size-3.5" aria-hidden="true" />}
                      loading={removeMutation.isPending}
                      onClick={handleRemove}
                    >
                      删除配置
                    </Button>
                  </>
                )}
              </div>
            </form>
          </div>
        </AppCard>
      </div>
    </>
  );
}
