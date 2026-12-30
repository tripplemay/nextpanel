'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { Eye, EyeOff, KeyRound, LoaderCircle, Lock, User } from 'lucide-react';
import { authApi } from '@/lib/api';
import AuthLayout from '@/components/auth/AuthLayout';

interface RegisterErrors {
  username?: string;
  password?: string;
  confirmPassword?: string;
  inviteCode?: string;
}

const INPUT_CLASS =
  'h-10 w-full rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] pr-3 pl-9 text-[13.5px] text-[var(--np-text-primary)] placeholder:text-[var(--np-text-muted)] transition-colors duration-150 hover:border-[var(--np-border-strong)] focus:border-[var(--np-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-accent)]/20';

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: RegisterErrors = {};
    if (!username.trim()) nextErrors.username = '请输入用户名';
    if (!password) nextErrors.password = '请输入密码';
    else if (password.length < 8) nextErrors.password = '密码至少 8 位';
    if (!confirmPassword) nextErrors.confirmPassword = '请确认密码';
    if (!inviteCode.trim()) nextErrors.inviteCode = '请输入邀请码';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (password !== confirmPassword) {
      toast.error('两次输入的密码不一致');
      return;
    }

    setLoading(true);
    try {
      await authApi.register({
        username: username.trim(),
        password,
        inviteCode: inviteCode.trim(),
      });
      localStorage.setItem('showWelcome', '1');
      toast.success('注册成功，请登录');
      router.push('/login');
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) {
        toast.error('用户名已被占用');
      } else if (status === 400) {
        toast.error('邀请码无效或已使用完毕');
      } else {
        toast.error('注册失败，请稍后重试');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-7">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--np-text-primary)]">
          创建账号
        </h2>
        <p className="mt-1.5 text-[13.5px] text-[var(--np-text-secondary)]">
          需要邀请码才能注册
        </p>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div>
          <label htmlFor="register-username" className="mb-1.5 block text-[12.5px] font-medium text-[var(--np-text-secondary)]">
            用户名
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--np-text-muted)]" strokeWidth={1.75} />
            <input
              id="register-username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="用户名"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (errors.username) setErrors((prev) => ({ ...prev, username: undefined }));
              }}
              aria-invalid={!!errors.username}
              className={INPUT_CLASS}
            />
          </div>
          {errors.username && (
            <p className="mt-1 text-[12px] text-[var(--np-status-error)]">{errors.username}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-password" className="mb-1.5 block text-[12.5px] font-medium text-[var(--np-text-secondary)]">
            密码
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--np-text-muted)]" strokeWidth={1.75} />
            <input
              id="register-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="密码（至少 8 位）"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              aria-invalid={!!errors.password}
              className={`${INPUT_CLASS} pr-10`}
            />
            <button
              type="button"
              aria-label={showPassword ? '隐藏密码' : '显示密码'}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[4px] text-[var(--np-text-muted)] transition-colors hover:text-[var(--np-text-primary)]"
            >
              {showPassword ? <EyeOff className="size-4" strokeWidth={1.75} /> : <Eye className="size-4" strokeWidth={1.75} />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-[12px] text-[var(--np-status-error)]">{errors.password}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-confirm" className="mb-1.5 block text-[12.5px] font-medium text-[var(--np-text-secondary)]">
            确认密码
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--np-text-muted)]" strokeWidth={1.75} />
            <input
              id="register-confirm"
              name="confirmPassword"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="确认密码"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }}
              aria-invalid={!!errors.confirmPassword}
              className={`${INPUT_CLASS} pr-10`}
            />
            <button
              type="button"
              aria-label={showConfirm ? '隐藏密码' : '显示密码'}
              onClick={() => setShowConfirm((prev) => !prev)}
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[4px] text-[var(--np-text-muted)] transition-colors hover:text-[var(--np-text-primary)]"
            >
              {showConfirm ? <EyeOff className="size-4" strokeWidth={1.75} /> : <Eye className="size-4" strokeWidth={1.75} />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="mt-1 text-[12px] text-[var(--np-status-error)]">{errors.confirmPassword}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-invite" className="mb-1.5 block text-[12.5px] font-medium text-[var(--np-text-secondary)]">
            邀请码
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--np-text-muted)]" strokeWidth={1.75} />
            <input
              id="register-invite"
              name="inviteCode"
              type="text"
              autoComplete="off"
              placeholder="邀请码"
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value);
                if (errors.inviteCode) setErrors((prev) => ({ ...prev, inviteCode: undefined }));
              }}
              aria-invalid={!!errors.inviteCode}
              className={`${INPUT_CLASS} font-mono`}
              style={{ fontVariantLigatures: 'none' }}
            />
          </div>
          {errors.inviteCode && (
            <p className="mt-1 text-[12px] text-[var(--np-status-error)]">{errors.inviteCode}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[var(--np-accent-solid-bg)] text-[13.5px] font-medium text-white transition-opacity duration-150 hover:opacity-92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <LoaderCircle className="size-4 animate-spin" strokeWidth={2} />}
          <span>注册</span>
        </button>
      </form>

      <p className="mt-6 text-center text-[13px] text-[var(--np-text-muted)]">
        已有账号？{' '}
        <Link
          href="/login"
          className="font-medium text-[var(--np-accent)] no-underline hover:underline"
        >
          立即登录
        </Link>
      </p>
    </AuthLayout>
  );
}
