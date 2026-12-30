'use client';

import { useState } from 'react';
import { CheckCircle2, Link2, Network, Plus, Server } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Steps } from '@/components/ui/display';

interface Props {
  open: boolean;
  onClose: () => void;
  onAddServer: () => void;
}

const FEATURES = [
  {
    icon: <Server className="size-6 text-[var(--chart-1)]" aria-hidden="true" />,
    title: '服务器管理',
    desc: '通过 SSH 管理 VPS，查看实时资源监控',
  },
  {
    icon: <Network className="size-6 text-[var(--chart-2)]" aria-hidden="true" />,
    title: '节点部署',
    desc: '一键部署 Xray / Sing-Box / V2Ray 节点',
  },
  {
    icon: <Link2 className="size-6 text-[var(--chart-4)]" aria-hidden="true" />,
    title: '订阅管理',
    desc: '生成 Clash / V2Ray / Sing-Box 订阅链接',
  },
];

const ONBOARD_STEPS = [
  { title: '添加服务器', desc: '填写服务器 IP 和 SSH 凭证，一键完成接入' },
  { title: '创建节点', desc: '选择协议预设，自动生成节点配置' },
  { title: '一键部署', desc: '点击部署，实时查看 SSH 日志，完成后即可使用' },
];

export default function WelcomeModal({ open, onClose, onAddServer }: Props) {
  const [current, setCurrent] = useState(0);

  function handleClose() {
    setCurrent(0);
    onClose();
  }

  function handleAddServer() {
    handleClose();
    onAddServer();
  }

  const footer = (
    <div className="flex w-full items-center justify-between gap-2">
      <Button variant="ghost" onClick={handleClose}>
        跳过
      </Button>
      <div className="flex items-center gap-2">
        {current > 0 && (
          <Button onClick={() => setCurrent((c) => c - 1)}>上一步</Button>
        )}
        {current < 2 ? (
          <Button variant="primary" onClick={() => setCurrent((c) => c + 1)}>
            下一步
          </Button>
        ) : (
          <>
            <Button onClick={handleClose}>稍后再说</Button>
            <Button
              variant="primary"
              icon={<Plus className="size-3.5" aria-hidden="true" />}
              onClick={handleAddServer}
            >
              立即添加服务器
            </Button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="快速开始"
      width={600}
      footer={footer}
    >
      <Steps
        current={current}
        className="mb-6"
        items={[{ title: '欢迎' }, { title: '快速上手' }, { title: '开始配置' }]}
      />

      {current === 0 && (
        <div>
          <h2 className="m-0 text-center text-[18px] font-semibold text-[var(--np-text-primary)]">
            欢迎使用 NextPanel
          </h2>
          <p className="mt-2 mb-6 text-center text-[13px] text-[var(--np-text-secondary)]">
            轻量的多协议代理节点管理面板，帮助你快速部署与观测服务
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="flex flex-col items-center gap-2 rounded-[8px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] p-4 text-center"
              >
                {f.icon}
                <div className="text-[13.5px] font-semibold text-[var(--np-text-primary)]">
                  {f.title}
                </div>
                <div className="text-[12px] leading-relaxed text-[var(--np-text-secondary)]">
                  {f.desc}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {current === 1 && (
        <div>
          <h2 className="m-0 mb-5 text-center text-[18px] font-semibold text-[var(--np-text-primary)]">
            三步快速上手
          </h2>
          <div className="flex flex-col gap-3">
            {ONBOARD_STEPS.map((s, i) => (
              <div
                key={s.title}
                className="flex items-start gap-3.5 rounded-[8px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] p-4"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--np-accent-subtle)] font-mono text-[13px] font-semibold text-[var(--np-accent)]">
                  {i + 1}
                </span>
                <div>
                  <div className="text-[13.5px] font-semibold text-[var(--np-text-primary)]">
                    {s.title}
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-[var(--np-text-secondary)]">
                    {s.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {current === 2 && (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <CheckCircle2 className="size-11 text-[var(--np-status-online)]" strokeWidth={1.6} aria-hidden="true" />
          <h2 className="m-0 text-[18px] font-semibold text-[var(--np-text-primary)]">
            准备好了
          </h2>
          <p className="m-0 text-[13px] text-[var(--np-text-secondary)]">
            现在就添加第一台服务器，开始部署和管理你的节点
          </p>
        </div>
      )}
    </Dialog>
  );
}
