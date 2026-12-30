'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AxiosError } from 'axios';
import { authApi, wxWorkApi } from '@/lib/api';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useAuthStore } from '@/store/auth';
import PageHeader from '@/components/common/PageHeader';
import AppCard from '@/components/common/AppCard';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/display';

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, '请输入当前密码'),
    newPassword: z.string().min(6, '密码至少 6 位'),
    confirmPassword: z.string().min(1, '请确认新密码'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: '两次输入的密码不一致',
  });

type PasswordFormValues = z.infer<typeof passwordSchema>;

export default function AccountSettingsPage() {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const [changingPassword, setChangingPassword] = useState(false);

  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revokePassword, setRevokePassword] = useState('');
  const [revokePending, setRevokePending] = useState(false);

  const [bindOpen, setBindOpen] = useState(false);
  const [bindPassword, setBindPassword] = useState('');
  const [bindPending, setBindPending] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  async function onChangePassword(values: PasswordFormValues) {
    setChangingPassword(true);
    try {
      await authApi.changePassword(values.currentPassword, values.newPassword);
      toast.success('密码已修改，所有旧会话已退出，请重新登录');
      reset();
      useAuthStore.getState().logout();
      qc.clear();
      window.location.replace('/login');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message: string | string[] }>;
      const msgs = axiosErr.response?.data?.message;
      const text = Array.isArray(msgs) ? msgs[0] : typeof msgs === 'string' ? msgs : '修改失败';
      toast.error(text);
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleConfirmRevoke() {
    setRevokePending(true);
    try {
      await authApi.revokeOtherSessions(revokePassword);
      setRevokePassword('');
      setRevokeOpen(false);
      toast.success('其他旧会话已退出，当前设备保持登录');
    } catch (err) {
      const detail = (err as AxiosError<{ message: string }>).response?.data?.message;
      toast.error(typeof detail === 'string' ? detail : '操作失败，请重试或重新登录');
    } finally {
      setRevokePending(false);
    }
  }

  // Keep WeChat Work configured check intact (used by security-closeout-browser.py in-flight 401 fixture)
  const { data: wxConfig } = useQuery({
    queryKey: ['wxwork-configured'],
    queryFn: () => wxWorkApi.configured().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  const { data: bindStatus } = useQuery({
    queryKey: ['wxwork-bind-status'],
    queryFn: () => wxWorkApi.bindStatus().then((r) => r.data),
    enabled: !!wxConfig?.configured,
  });

  const unbindMutation = useMutation({
    mutationFn: () => wxWorkApi.unbind(),
    onSuccess: () => {
      toast.success('已解除企业微信绑定');
      void qc.invalidateQueries({ queryKey: ['wxwork-bind-status'] });
    },
    onError: (err) => {
      const axiosErr = err as AxiosError<{ message: string | string[] }>;
      const msg = axiosErr.response?.data?.message;
      toast.error(Array.isArray(msg) ? msg[0] : msg ?? '解绑失败');
    },
  });

  async function handleConfirmBind() {
    setBindPending(true);
    try {
      const device = isMobile ? 'mobile' : 'desktop';
      const res = await wxWorkApi.bindUrl(device, bindPassword);
      setBindPassword('');
      setBindOpen(false);
      window.location.href = res.data.url;
    } catch {
      toast.error('获取企业微信授权链接失败');
    } finally {
      setBindPending(false);
    }
  }

  return (
    <>
      <PageHeader title="账户安全" />

      <div className="flex max-w-[440px] flex-col gap-4">
        <AppCard title="修改密码" size="sm">
          <form
            className="flex flex-col gap-4"
            onSubmit={handleSubmit(onChangePassword)}
            noValidate
          >
            <Field
              label="当前密码"
              htmlFor="currentPassword"
              required
              error={errors.currentPassword?.message}
            >
              <PasswordInput
                id="currentPassword"
                autoComplete="current-password"
                disabled={changingPassword}
                {...register('currentPassword')}
              />
            </Field>

            <Field
              label="新密码"
              htmlFor="newPassword"
              required
              error={errors.newPassword?.message}
            >
              <PasswordInput
                id="newPassword"
                autoComplete="new-password"
                disabled={changingPassword}
                {...register('newPassword')}
              />
            </Field>

            <Field
              label="确认新密码"
              htmlFor="confirmPassword"
              required
              error={errors.confirmPassword?.message}
            >
              <PasswordInput
                id="confirmPassword"
                autoComplete="new-password"
                disabled={changingPassword}
                {...register('confirmPassword')}
              />
            </Field>

            <div>
              <Button type="submit" variant="primary" loading={changingPassword}>
                修改密码
              </Button>
            </div>
          </form>
        </AppCard>

        <AppCard title="登录会话" size="sm">
          <div className="flex flex-col gap-3">
            <p className="m-0 text-[13px] leading-relaxed text-[var(--np-text-secondary)]">
              撤销此前签发的登录凭证，仅当前设备获得新会话。修改密码则会退出所有设备。
            </p>
            <div>
              <Button variant="default" onClick={() => setRevokeOpen(true)}>
                退出其他设备
              </Button>
            </div>
          </div>
        </AppCard>

        {/* TODO: 企业微信绑定暂时屏蔽，等可信IP配置完成后恢复 */}
        {/* eslint-disable-next-line no-constant-binary-expression -- Keep enterprise binding disabled pending real OAuth acceptance. */}
        {false && wxConfig?.configured && (
          <AppCard title="企业微信绑定" size="sm">
            {bindStatus?.bound ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-[13px]">
                  <span className="text-[var(--np-text-secondary)]">已绑定：</span>
                  <Badge variant="success">{bindStatus?.wxWorkName}</Badge>
                </div>
                <div>
                  <Button
                    variant="danger"
                    loading={unbindMutation.isPending}
                    onClick={() => unbindMutation.mutate()}
                  >
                    解除绑定
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="m-0 text-[13px] text-[var(--np-text-secondary)]">
                  绑定后可使用企业微信扫码登录此账号
                </p>
                <div>
                  <Button variant="primary" onClick={() => setBindOpen(true)}>
                    绑定企业微信
                  </Button>
                </div>
              </div>
            )}
          </AppCard>
        )}
      </div>

      {/* 退出其他设备确认对话框（保留 role="dialog" 与“确定”文案以兼容 security-closeout-browser.py） */}
      <Dialog
        open={revokeOpen}
        title="退出其他设备"
        width={420}
        onClose={() => {
          if (revokePending) return;
          setRevokeOpen(false);
          setRevokePassword('');
        }}
        footer={
          <>
            <Button
              variant="outline"
              disabled={revokePending}
              onClick={() => {
                setRevokeOpen(false);
                setRevokePassword('');
              }}
            >
              取消
            </Button>
            <Button
              variant="primary"
              loading={revokePending}
              onClick={() => void handleConfirmRevoke()}
            >
              确定
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleConfirmRevoke();
          }}
        >
          <PasswordInput
            aria-label="确认当前密码"
            placeholder="请输入当前密码"
            autoComplete="current-password"
            disabled={revokePending}
            value={revokePassword}
            onChange={(e) => setRevokePassword(e.target.value)}
            autoFocus
          />
        </form>
      </Dialog>

      {/* 企业微信绑定确认对话框 */}
      <Dialog
        open={bindOpen}
        title="绑定前请确认当前账户密码"
        width={420}
        onClose={() => {
          if (bindPending) return;
          setBindOpen(false);
          setBindPassword('');
        }}
        footer={
          <>
            <Button
              variant="outline"
              disabled={bindPending}
              onClick={() => {
                setBindOpen(false);
                setBindPassword('');
              }}
            >
              取消
            </Button>
            <Button
              variant="primary"
              loading={bindPending}
              onClick={() => void handleConfirmBind()}
            >
              确定
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleConfirmBind();
          }}
        >
          <PasswordInput
            aria-label="确认当前密码"
            placeholder="请输入当前密码"
            autoComplete="current-password"
            disabled={bindPending}
            value={bindPassword}
            onChange={(e) => setBindPassword(e.target.value)}
            autoFocus
          />
        </form>
      </Dialog>
    </>
  );
}
