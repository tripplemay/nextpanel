'use client';

import { useEffect, useRef, useState } from 'react';
import type { AxiosError } from 'axios';
import { toast } from 'sonner';
import { externalNodesApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { PasswordInput, Textarea } from '@/components/ui/input';
import { Alert } from '@/components/ui/display';
import type { ExternalNode, ExternalNodeCredentials } from '@/types/api';

export default function CredentialDialog({
  node,
  onClose,
}: {
  node: ExternalNode;
  onClose: () => void;
}) {
  const [password, setPassword] = useState('');
  const [secrets, setSecrets] = useState<ExternalNodeCredentials | null>(null);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!secrets) return;
    const timer = window.setTimeout(onClose, 60_000);
    return () => window.clearTimeout(timer);
  }, [secrets, onClose]);

  async function reveal() {
    if (pending) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    try {
      const { data } = await externalNodesApi.credentials(node.id, password, controller.signal);
      if (!controller.signal.aborted) setSecrets(data);
    } catch (err) {
      if (!controller.signal.aborted) {
        const detail = (err as AxiosError<{ message: string }>).response?.data?.message;
        toast.error(typeof detail === 'string' ? detail : '读取失败，请稍后重试');
      }
    } finally {
      if (!controller.signal.aborted) {
        setPending(false);
        setPassword('');
      }
    }
  }

  return (
    <Dialog
      open
      title={`节点凭据：${node.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            取消
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={!secrets && !password}
            onClick={() => (secrets ? onClose() : void reveal())}
          >
            {secrets ? '关闭' : '验证并查看'}
          </Button>
        </>
      }
    >
      {secrets ? (
        <div className="flex flex-col gap-3">
          <Alert
            variant="warning"
            description="敏感信息，请勿分享或截图。60 秒后自动关闭，不写入本地缓存。"
          />
          {Object.entries(secrets)
            .filter(([, value]) => value !== null)
            .map(([key, value]) => (
              <Field key={key} label={key} htmlFor={`cred-${key}`}>
                <Textarea
                  id={`cred-${key}`}
                  aria-label={key}
                  value={value ?? ''}
                  readOnly
                  rows={Math.min(5, Math.max(2, (value ?? '').split('\n').length))}
                  className="font-mono text-[12px]"
                />
              </Field>
            ))}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[13px] text-[var(--np-text-secondary)]">
            请输入当前账户密码。此次凭据访问将记入审计日志。
          </p>
          <Field label="当前密码" htmlFor="ext-cred-password">
            <PasswordInput
              id="ext-cred-password"
              aria-label="确认当前密码"
              autoComplete="current-password"
              value={password}
              disabled={pending}
              onChange={(event) => setPassword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && password) {
                  event.preventDefault();
                  void reveal();
                }
              }}
            />
          </Field>
        </div>
      )}
    </Dialog>
  );
}
