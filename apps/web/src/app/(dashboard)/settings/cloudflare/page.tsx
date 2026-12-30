'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, RefreshCw } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AxiosError } from 'axios';
import { cloudflareApi } from '@/lib/api';
import PageHeader from '@/components/common/PageHeader';
import AppCard from '@/components/common/AppCard';
import { Button } from '@/components/ui/button';
import { Input, PasswordInput } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Accordion } from '@/components/ui/disclosure';
import { Alert } from '@/components/ui/display';
import { useConfirm } from '@/components/ui/confirm';

interface VerifyResult {
  valid: boolean;
  zoneName?: string;
  zoneStatus?: string;
  message: string;
  origin?: { readable: boolean; message: string };
}

function makeSchema(hasExisting: boolean) {
  return z.object({
    apiToken: hasExisting
      ? z.string()
      : z.string().trim().min(1, '请输入 API Token'),
    zoneId: z.string().trim().min(1, '请输入 Zone ID'),
    domain: z.string().trim().min(1, '请输入根域名'),
  });
}

type FormValues = { apiToken: string; zoneId: string; domain: string };

const helpSteps = (
  <div className="flex flex-col gap-3.5 text-[12.5px]">
    <div>
      <div className="font-medium text-[var(--np-text-primary)]">1. 创建 API Token</div>
      <p className="mt-1 mb-1 leading-relaxed text-[var(--np-text-secondary)]">
        登录 Cloudflare → My Profile → API Tokens → Create Token，选择「Edit zone DNS」模板，
        权限设置为 Zone &gt; DNS &gt; Edit，Zone 范围选择你的域名。
        使用 XHTTP 独立回源时，还需 Zone Read、Zone Settings Read、Origin Rules Edit 和 Config Rules Edit（API 名称 Origin Write / Config Settings Write）。
        建议使用仅限节点根域名的专用 token，不扩大其他域名权限。
      </p>
      <a
        href="https://dash.cloudflare.com/profile/api-tokens"
        target="_blank"
        rel="noopener noreferrer"
        className="text-[var(--np-accent)] hover:underline"
      >
        前往创建 API Token →
      </a>
    </div>
    <div>
      <div className="font-medium text-[var(--np-text-primary)]">2. 获取 Zone ID</div>
      <p className="mt-1 mb-1 leading-relaxed text-[var(--np-text-secondary)]">
        进入 Cloudflare 控制台，选择你的域名，在右侧栏底部可以找到「Zone ID」。
      </p>
      <a
        href="https://dash.cloudflare.com"
        target="_blank"
        rel="noopener noreferrer"
        className="text-[var(--np-accent)] hover:underline"
      >
        前往 Cloudflare 控制台 →
      </a>
    </div>
    <div>
      <div className="font-medium text-[var(--np-text-primary)]">3. 根域名</div>
      <p className="mt-1 mb-0 leading-relaxed text-[var(--np-text-secondary)]">
        填写你在 Cloudflare 托管的根域名，例如{' '}
        <code className="rounded bg-[var(--np-bg-surface-2)] px-1 py-0.5 font-mono text-[11.5px]">
          example.com
        </code>
        ，不含{' '}
        <code className="rounded bg-[var(--np-bg-surface-2)] px-1 py-0.5 font-mono text-[11.5px]">
          http://
        </code>{' '}
        或路径。
      </p>
    </div>
  </div>
);

export default function CloudflareSettingsPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  const { data: setting } = useQuery({
    queryKey: ['cloudflare-settings'],
    queryFn: () => cloudflareApi.get().then((r) => r.data),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(makeSchema(!!setting)),
    defaultValues: { apiToken: '', zoneId: '', domain: '' },
  });

  useEffect(() => {
    if (setting) {
      reset({ apiToken: '', zoneId: setting.zoneId, domain: setting.domain });
    } else {
      reset({ apiToken: '', zoneId: '', domain: '' });
    }
    setVerifyResult(null);
  }, [setting, reset]);

  const saveMutation = useMutation({
    mutationFn: (values: FormValues) => cloudflareApi.upsert(values),
    onSuccess: () => {
      toast.success('Cloudflare 设置已保存');
      setVerifyResult(null);
      void qc.invalidateQueries({ queryKey: ['cloudflare-settings'] });
    },
    onError: (err) => {
      const axiosErr = err as AxiosError<{ message: string | string[] }>;
      const msgs = axiosErr.response?.data?.message;
      const text = Array.isArray(msgs) ? msgs[0] : typeof msgs === 'string' ? msgs : '保存失败';
      toast.error(text);
    },
  });

  const removeMutation = useMutation({
    mutationFn: () => cloudflareApi.remove(),
    onSuccess: () => {
      toast.success('Cloudflare 设置已删除');
      reset({ apiToken: '', zoneId: '', domain: '' });
      setVerifyResult(null);
      void qc.invalidateQueries({ queryKey: ['cloudflare-settings'] });
    },
    onError: () => toast.error('删除失败'),
  });

  const verifyMutation = useMutation({
    mutationFn: () => cloudflareApi.verify().then((r) => r.data),
    onSuccess: (res) => setVerifyResult(res),
    onError: () => setVerifyResult({ valid: false, message: '请求失败，请检查网络连接' }),
  });

  return (
    <>
      <PageHeader title="Cloudflare DNS" />

      <div className="max-w-[580px]">
        <AppCard size="sm">
          <div className="flex flex-col gap-4">
            <div className="rounded-[8px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]">
              <Accordion
                ghost
                items={[
                  {
                    key: 'help',
                    label: (
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-normal text-[var(--np-text-secondary)]">
                        <HelpCircle className="size-3.5" aria-hidden="true" />
                        如何获取这些参数？
                      </span>
                    ),
                    children: helpSteps,
                  },
                ]}
              />
            </div>

            {setting && (
              <Alert
                variant="info"
                description={
                  <div className="flex flex-wrap items-center gap-3 text-[var(--np-text-primary)]">
                    <span>
                      当前域名：<strong className="font-mono">{setting.domain}</strong>
                    </span>
                    {verifyResult?.valid && (
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--np-status-online)]">
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        基础访问已验证
                      </span>
                    )}
                  </div>
                }
              />
            )}

            <p className="m-0 text-[12.5px] leading-relaxed text-[var(--np-text-secondary)]">
              用于托管节点的 DNS 与证书。XHTTP 独立回源为新主机名设置 Full (strict) TLS，并检查回源规则权限，不修改全局 TLS。
            </p>

            <form
              className="flex flex-col gap-4"
              onSubmit={handleSubmit((v) => saveMutation.mutate(v))}
              noValidate
            >
              <Field
                label="API Token"
                htmlFor="cfApiToken"
                required={!setting}
                error={errors.apiToken?.message}
              >
                <PasswordInput
                  id="cfApiToken"
                  placeholder={setting ? '已配置（留空不更改）' : '请输入 Cloudflare API Token'}
                  {...register('apiToken')}
                />
              </Field>

              <Field
                label="Zone ID"
                htmlFor="cfZoneId"
                required
                error={errors.zoneId?.message}
              >
                <Input id="cfZoneId" placeholder="Cloudflare Zone ID" {...register('zoneId')} />
              </Field>

              <Field
                label="根域名"
                htmlFor="cfDomain"
                required
                error={errors.domain?.message}
              >
                <Input id="cfDomain" placeholder="example.com" {...register('domain')} />
              </Field>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="primary" loading={saveMutation.isPending}>
                  保存
                </Button>
                {setting && (
                  <Button
                    variant="default"
                    icon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                    loading={verifyMutation.isPending}
                    onClick={() => verifyMutation.mutate()}
                  >
                    验证配置
                  </Button>
                )}
              </div>
            </form>

            {verifyResult && (
              <Alert
                variant={verifyResult.valid ? 'success' : 'error'}
                title={verifyResult.valid ? '配置有效' : '配置无效'}
                description={
                  verifyResult.valid ? (
                    <div className="flex flex-col gap-1">
                      <span>{verifyResult.message}</span>
                      {verifyResult.zoneStatus && verifyResult.zoneStatus !== 'active' && (
                        <span className="text-[var(--np-status-warn)]">
                          域名状态为 {verifyResult.zoneStatus}，DNS 可能尚未完全生效
                        </span>
                      )}
                    </div>
                  ) : (
                    verifyResult.message
                  )
                }
              />
            )}

            {verifyResult?.origin && (
              <Alert
                variant={verifyResult.origin.readable ? 'info' : 'warning'}
                title={
                  verifyResult.origin.readable
                    ? 'XHTTP 回源：只读预检通过'
                    : 'XHTTP 回源：尚未就绪'
                }
                description={verifyResult.origin.message}
              />
            )}

            {setting && (
              <div className="mt-2 border-t border-[var(--np-border-subtle)] pt-4">
                <div className="mb-2 text-[12px] font-medium text-[var(--np-text-muted)]">
                  危险操作
                </div>
                <Button
                  variant="dangerOutline"
                  loading={removeMutation.isPending}
                  onClick={() => {
                    void confirm({
                      title: '确认删除 Cloudflare 配置？',
                      description: '删除后，新建 VLESS+WS+TLS 节点时将无法自动创建 DNS 记录。',
                      confirmText: '删除',
                      cancelText: '取消',
                      danger: true,
                      onConfirm: () => removeMutation.mutateAsync(),
                    });
                  }}
                >
                  删除配置
                </Button>
              </div>
            )}
          </div>
        </AppCard>
      </div>
    </>
  );
}
