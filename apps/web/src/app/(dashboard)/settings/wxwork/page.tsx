'use client';

import { useEffect } from 'react';
import { Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { wxWorkApi } from '@/lib/api';
import PageHeader from '@/components/common/PageHeader';
import AppCard from '@/components/common/AppCard';
import { Button } from '@/components/ui/button';
import { Input, PasswordInput } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Alert } from '@/components/ui/display';
import { useConfirm } from '@/components/ui/confirm';
import type { UpsertWxWorkSettingDto } from '@/types/api';

const schema = z.object({
  corpId: z.string().trim().min(1, '请输入企业 ID'),
  agentId: z.string().trim().min(1, '请输入应用 ID'),
  secret: z.string(),
  proxyUrl: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export default function WxWorkSettingsPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();

  const { data: setting } = useQuery({
    queryKey: ['wxwork-settings'],
    queryFn: () => wxWorkApi.getSettings().then((r) => r.data),
  });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { corpId: '', agentId: '', secret: '', proxyUrl: '' },
  });

  useEffect(() => {
    if (setting) {
      reset({
        corpId: setting.corpId,
        agentId: setting.agentId,
        secret: '',
        proxyUrl: setting.proxyUrl ?? '',
      });
    }
  }, [setting, reset]);

  const saveMutation = useMutation({
    mutationFn: (values: UpsertWxWorkSettingDto) => wxWorkApi.upsertSettings(values),
    onSuccess: () => {
      toast.success('企业微信配置已保存');
      void qc.invalidateQueries({ queryKey: ['wxwork-settings'] });
      void qc.invalidateQueries({ queryKey: ['wxwork-configured'] });
    },
    onError: (err: { response?: { data?: { message?: string | string[] } } }) => {
      const msg = err.response?.data?.message;
      toast.error(Array.isArray(msg) ? msg[0] : msg ?? '保存失败');
    },
  });

  const removeMutation = useMutation({
    mutationFn: () => wxWorkApi.removeSettings(),
    onSuccess: () => {
      toast.success('企业微信配置已删除');
      reset({ corpId: '', agentId: '', secret: '', proxyUrl: '' });
      void qc.invalidateQueries({ queryKey: ['wxwork-settings'] });
      void qc.invalidateQueries({ queryKey: ['wxwork-configured'] });
    },
    onError: () => toast.error('删除失败'),
  });

  function onSubmit(values: FormValues) {
    if (!setting && !values.secret.trim()) {
      setError('secret', { message: '请输入应用密钥' });
      return;
    }
    if (setting && !values.secret.trim()) {
      toast.warning('更新配置时需要重新输入应用密钥');
      return;
    }
    saveMutation.mutate({
      corpId: values.corpId,
      agentId: values.agentId,
      secret: values.secret,
      proxyUrl: values.proxyUrl?.trim() || undefined,
    });
  }

  function handleRemove() {
    void confirm({
      title: '确认删除企业微信配置？',
      description: '删除后企业微信登录将不可用，已绑定的用户仍可使用密码登录。',
      confirmText: '删除',
      cancelText: '取消',
      danger: true,
      onConfirm: () => removeMutation.mutateAsync(),
    });
  }

  return (
    <>
      <PageHeader title="企业微信" />

      <div className="max-w-[580px]">
        <AppCard size="sm">
          <div className="flex flex-col gap-5">
            <Alert
              variant="info"
              title="配置说明"
              description={
                <div className="flex flex-col gap-1">
                  <div>1. 登录企业微信管理后台，创建一个自建应用</div>
                  <div>2. 在应用详情页获取 AgentId 和 Secret</div>
                  <div>3. 在企业信息页获取企业 ID（CorpId）</div>
                  <div>4. 在应用的&ldquo;网页授权及 JS-SDK&rdquo;中添加可信域名</div>
                  <div className="mt-1 text-[var(--np-text-muted)]">
                    使用企业微信登录需要绑定域名并启用 HTTPS
                  </div>
                </div>
              }
            />

            <form
              className="flex max-w-[480px] flex-col gap-4"
              onSubmit={handleSubmit(onSubmit)}
              noValidate
            >
              <Field
                label="企业 ID（CorpId）"
                htmlFor="wxCorpId"
                required
                error={errors.corpId?.message}
              >
                <Input
                  id="wxCorpId"
                  placeholder="wxxxxxxxxxxxxxxxxx"
                  {...register('corpId')}
                />
              </Field>

              <Field
                label="应用 ID（AgentId）"
                htmlFor="wxAgentId"
                required
                error={errors.agentId?.message}
              >
                <Input id="wxAgentId" placeholder="1000002" {...register('agentId')} />
              </Field>

              <Field
                label="应用密钥（Secret）"
                htmlFor="wxSecret"
                required={!setting}
                description={setting ? '留空保持不变' : undefined}
                error={errors.secret?.message}
              >
                <PasswordInput id="wxSecret" placeholder="应用密钥" {...register('secret')} />
              </Field>

              <Field
                label="API 代理（可选）"
                htmlFor="wxProxyUrl"
                description="海外服务器无法访问微信 API 时使用，如 http://proxy:7890"
              >
                <Input
                  id="wxProxyUrl"
                  placeholder="http://proxy.example.com:7890"
                  {...register('proxyUrl')}
                />
              </Field>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="primary" loading={saveMutation.isPending}>
                  保存
                </Button>
                {setting && (
                  <Button
                    variant="dangerOutline"
                    icon={<Trash2 className="size-3.5" aria-hidden="true" />}
                    loading={removeMutation.isPending}
                    onClick={handleRemove}
                  >
                    删除配置
                  </Button>
                )}
              </div>
            </form>
          </div>
        </AppCard>
      </div>
    </>
  );
}
