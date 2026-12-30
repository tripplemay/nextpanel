'use client';

import { Modal, Spin, Button, Space, Empty, Alert, Tabs, Typography } from 'antd';
import { QRCodeSVG } from 'qrcode.react';
import { useQuery } from '@tanstack/react-query';
import { nodesApi } from '@/lib/api';
import CopyButton from '@/components/common/CopyButton';
import { solidStatusColors } from '@/theme/semantic';
import type { Node } from '@/types/api';

interface Props {
  node: Node | null;
  onClose: () => void;
}

/** 链接展示行：token 化底色块 + 等宽字体 + 复制按钮 */
function LinkBlock({ url, label }: { url: string; label?: string }) {
  return (
    <div>
      {label && (
        <span className="mb-1.5 block text-[12px] text-[var(--np-text-secondary)]">
          {label}
        </span>
      )}
      <div className="flex items-center gap-2 rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] py-1.5 pr-2 pl-3">
        <Typography.Text
          className="min-w-0 flex-1 font-mono text-[12px]"
          ellipsis={{ tooltip: url }}
        >
          {url}
        </Typography.Text>
        <CopyButton text={url} size="small" />
      </div>
    </div>
  );
}

/** 二维码卡片：始终保持白底黑码，暗色主题下也可正常扫码 */
function QrCard({ value, size = 200 }: { value: string; size?: number }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="rounded-[8px] border border-[var(--np-border-default)] bg-white p-3 leading-none">
        <QRCodeSVG value={value} size={size} fgColor="#000000" bgColor="#ffffff" level="M" />
      </div>
      <span className="text-[12px] text-[var(--np-text-muted)]">扫码导入客户端</span>
    </div>
  );
}

/** Hiddify 一键导入主按钮：AA 实心语义成功色 */
function HiddifyImportButton({ url }: { url: string }) {
  return (
    <a
      href={url}
      className="inline-flex h-10 items-center justify-center rounded-[6px] px-8 text-[14px] font-medium text-white no-underline transition-opacity duration-150 hover:opacity-92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]"
      style={{ background: solidStatusColors.success }}
    >
      一键导入 Hiddify
    </a>
  );
}

export default function NodeShareModal({ node, onClose }: Props) {
  const cdnPilot = node?.protocol === 'VLESS' && node.transport === 'XHTTP' && node.tls === 'TLS';
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['node-share', node?.id],
    queryFn: () => nodesApi.shareLink(node!.id).then((r) => r.data),
    enabled: !!node && !cdnPilot,
    retry: false,
  });

  const uri = cdnPilot ? null : data?.uri ?? null;

  return (
    <Modal
      open={!!node}
      destroyOnHidden
      title={`分享节点 — ${node?.name ?? ''}`}
      onCancel={onClose}
      footer={null}
      width={560}
      style={{ maxWidth: '95vw' }}
    >
      {cdnPilot && (
        <Alert
          type="info"
          showIcon
          message="通过订阅分享 CDN 试点"
          description="为保持源站隐藏和已验证的 CF 地址，此节点不生成直接域名分享链接。请在订阅管理中加入节点，并选择 XHTTP 试点导出；Shadowrocket 在确认兼容前继续使用原 WS 订阅。"
          action={<Button href="/subscriptions" onClick={onClose}>订阅管理</Button>}
        />
      )}
      {!cdnPilot && isLoading && (
        <div className="py-8 text-center">
          <Spin />
        </div>
      )}

      {!cdnPilot && isError && (
        <Alert
          type="error"
          message="获取分享链接失败"
          description={
            (error as { response?: { data?: { message?: string } } })?.response?.data?.message ??
            String(error)
          }
          action={<Button size="small" onClick={() => refetch()}>重试</Button>}
        />
      )}

      {!cdnPilot && !isLoading && !isError && !uri && (
        <Empty description="该协议暂不支持分享链接" />
      )}

      {!isLoading && !isError && uri && (
        <Tabs
          items={[
            {
              key: 'uri',
              label: '通用链接',
              children: (
                <Space orientation="vertical" style={{ width: '100%' }} size={16}>
                  <LinkBlock url={uri} label="分享链接" />
                  <QrCard value={uri} />
                </Space>
              ),
            },
            {
              key: 'hiddify',
              label: 'Hiddify',
              children: (
                <Space orientation="vertical" style={{ width: '100%' }} size={16}>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    推荐使用 Hiddify 客户端，全平台免费开源
                  </Typography.Text>
                  <div className="text-center">
                    <HiddifyImportButton url={`hiddify://import/${uri}#NextPanel`} />
                  </div>
                  <QrCard value={uri} />
                  <div className="text-center">
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      下载 Hiddify：
                      <Typography.Link href="https://hiddify.com" target="_blank">
                        hiddify.com
                      </Typography.Link>
                    </Typography.Text>
                  </div>
                </Space>
              ),
            },
          ]}
        />
      )}
    </Modal>
  );
}
