'use client';

import { useEffect, useState } from 'react';
import { cfEndpointReady } from '@/lib/cf-origin';
import { Popover } from '@/components/ui/overlays';
import { StatusDotLabel, type StatusTone } from '@/components/ui/atoms';
import type { Node } from '@/types/api';

export default function NodePort({ node }: { node: Node }) {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (node.publicPort == null) return;
    const timer = setInterval(() => refresh((value) => value + 1), 30_000);
    return () => clearInterval(timer);
  }, [node.publicPort]);

  if (node.publicPort == null) {
    return (
      <span className="font-mono text-[12.5px] text-[var(--np-text-secondary)] tabular-nums">
        {node.listenPort}
      </span>
    );
  }

  const route = node.cfOriginRoute;
  const ready = cfEndpointReady(node);
  const state = ready
    ? '配置有效'
    : route?.state === 'ERROR'
      ? '回源异常'
      : route?.state === 'READY'
        ? '核验过期'
        : route?.state === 'CONFIGURED'
          ? '待部署验收'
          : '待配置';
  const tone: StatusTone = ready
    ? 'online'
    : route?.state === 'ERROR'
      ? 'error'
      : 'warn';
  const dotColor =
    tone === 'online'
      ? 'var(--np-status-online)'
      : tone === 'error'
        ? 'var(--np-status-error)'
        : 'var(--np-status-warn)';

  const detail = (
    <div className="flex max-w-[330px] flex-col gap-2 text-[12.5px] leading-relaxed">
      <div className="text-[var(--np-text-primary)]">
        客户端连接 Cloudflare:{node.publicPort}，回源至本机 {node.listenPort}。
      </div>
      <div className="text-[var(--np-text-secondary)]">原 443 网站或 WS 服务保持不变。</div>
      <div>域名：{node.domain ?? '待配置'}</div>
      <div>回源规则：{route?.ruleId ? '已登记' : '待登记'}</div>
      <div>严格 TLS：{route?.tlsRuleId ? '独立主机名规则已登记' : '部署时核验'}</div>
      <div>
        最近配置核验：{route?.checkedAt ? new Date(route.checkedAt).toLocaleString() : '尚未完成'}
      </div>
      {route?.error && <div className="text-[var(--np-status-error)]">{route.error}</div>}
      <div className="text-[12px] text-[var(--np-text-muted)]">
        配置核验涵盖回源规则与专用防火墙，不代表客户端测速或源站 IP 完全隐藏。异常或过期的映射不下发。
      </div>
    </div>
  );

  return (
    <div className="inline-flex flex-col items-start gap-0.5">
      <Popover
        title="Cloudflare 回源映射"
        content={detail}
        contentTestId="cf-origin-popover"
        align="start"
      >
        <button
          type="button"
          aria-label={`查看 ${node.name} 回源端口映射`}
          className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] bg-transparent p-0 font-mono text-[11.5px] text-[var(--np-accent)] tabular-nums hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]"
        >
          <span>CF:{node.publicPort}</span>
          <span className="inline-flex items-center gap-0.5" aria-hidden="true">
            <span className="inline-block h-px w-2 bg-[var(--np-border-strong)]" />
            <span
              className="inline-block size-1.5 rounded-full"
              style={{ background: dotColor }}
            />
            <span className="inline-block h-px w-2 bg-[var(--np-border-strong)]" />
          </span>
          <span>源:{node.listenPort}</span>
        </button>
      </Popover>
      <StatusDotLabel tone={tone} label={state} className="text-[11.5px]" />
    </div>
  );
}
