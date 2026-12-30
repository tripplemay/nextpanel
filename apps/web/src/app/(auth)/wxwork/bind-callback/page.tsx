'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { wxWorkApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Result, Spinner } from '@/components/ui/display';

export default function WxWorkBindCallbackPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [wxName, setWxName] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (!code || !state) {
      setErrorMsg('授权失败：未获取到授权码');
      setStatus('error');
      return;
    }

    window.history.replaceState(null, '', window.location.pathname);
    wxWorkApi
      .bind(code, state)
      .then((res) => {
        setWxName(res.data.wxWorkName);
        setStatus('success');
        void qc.invalidateQueries({ queryKey: ['wxwork-bind-status'] });
      })
      .catch((err) => {
        const msg = err.response?.data?.message ?? '绑定失败';
        setErrorMsg(Array.isArray(msg) ? msg[0] : msg);
        setStatus('error');
      });
  }, [qc]);

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--np-bg-canvas)] p-6">
        <Spinner size="lg" label="正在绑定..." />
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--np-bg-canvas)] p-6">
        <Result
          status="success"
          title="绑定成功"
          subTitle={`已绑定企业微信账号：${wxName}`}
          extra={
            <Button variant="primary" onClick={() => router.push('/settings/account')}>
              返回账户设置
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--np-bg-canvas)] p-6">
      <Result
        status="error"
        title="绑定失败"
        subTitle={errorMsg}
        extra={
          <Button variant="primary" onClick={() => router.push('/settings/account')}>
            返回账户设置
          </Button>
        }
      />
    </div>
  );
}
