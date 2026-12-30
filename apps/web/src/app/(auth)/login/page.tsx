'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Eye, EyeOff, LoaderCircle, Lock, User } from 'lucide-react';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import AuthLayout from '@/components/auth/AuthLayout';

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const qc = useQueryClient();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: { username?: string; password?: string } = {};
    if (!username.trim()) nextErrors.username = '请输入用户名';
    if (!password) nextErrors.password = '请输入密码';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      const res = await authApi.login(username.trim(), password);
      setAuth(res.data.accessToken, res.data.user);
      qc.clear();
      router.push('/servers');
    } catch {
      toast.error('用户名或密码错误');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-7">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--np-text-primary)]">
          欢迎回来
        </h2>
        <p className="mt-1.5 text-[13.5px] text-[var(--np-text-secondary)]">
          登录你的 NextPanel 账号
        </p>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div>
          <label htmlFor="login-username" className="mb-1.5 block text-[12.5px] font-medium text-[var(--np-text-secondary)]">
            用户名
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--np-text-muted)]" strokeWidth={1.75} />
            <input
              id="login-username"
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
              className="h-10 w-full rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] pr-3 pl-9 text-[13.5px] text-[var(--np-text-primary)] placeholder:text-[var(--np-text-muted)] transition-colors duration-150 hover:border-[var(--np-border-strong)] focus:border-[var(--np-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-accent)]/20"
            />
          </div>
          {errors.username && (
            <p className="mt-1 text-[12px] text-[var(--np-status-error)]">{errors.username}</p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-[12.5px] font-medium text-[var(--np-text-secondary)]">
            密码
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--np-text-muted)]" strokeWidth={1.75} />
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="密码"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              aria-invalid={!!errors.password}
              className="h-10 w-full rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] pr-10 pl-9 text-[13.5px] text-[var(--np-text-primary)] placeholder:text-[var(--np-text-muted)] transition-colors duration-150 hover:border-[var(--np-border-strong)] focus:border-[var(--np-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-accent)]/20"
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

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[var(--np-accent-solid-bg)] text-[13.5px] font-medium text-white transition-opacity duration-150 hover:opacity-92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <LoaderCircle className="size-4 animate-spin" strokeWidth={2} />}
          <span>登录</span>
        </button>
      </form>

      {/* 企业微信登录待可信 IP 与真实 OAuth 验收完成后恢复 */}

      <p className="mt-6 text-center text-[13px] text-[var(--np-text-muted)]">
        没有账号？{' '}
        <Link
          href="/register"
          className="font-medium text-[var(--np-accent)] no-underline hover:underline"
        >
          注册账号
        </Link>
      </p>
    </AuthLayout>
  );
}
