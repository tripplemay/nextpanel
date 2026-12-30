'use client';

import type { DeployStatus } from '@/hooks/useDeployStream';
import { useIsMobile } from '@/hooks/useIsMobile';
import LogTerminal from '@/components/common/LogTerminal';
import { Button } from '@/components/ui/button';
import { Dialog, Drawer } from '@/components/ui/dialog';
import { StatusDotLabel } from '@/components/ui/atoms';

interface DeployDrawerProps {
  open: boolean;
  nodeName: string | null;
  logLines: string[];
  deployStatus: DeployStatus;
  onClose: () => void;
  actionLabel?: string;
}

export default function DeployDrawer({
  open,
  nodeName,
  logLines,
  deployStatus,
  onClose,
  actionLabel = '部署',
}: DeployDrawerProps) {
  const { isMobile } = useIsMobile();

  const title = (
    <div className="flex flex-wrap items-center gap-2">
      <span>
        {actionLabel}日志 — {nodeName}
      </span>
      {deployStatus === 'running' && (
        <StatusDotLabel tone="info" label={`${actionLabel}中`} pulse pill />
      )}
      {deployStatus === 'success' && (
        <StatusDotLabel tone="online" label={`${actionLabel}成功`} pill />
      )}
      {deployStatus === 'failed' && (
        <StatusDotLabel tone="error" label={`${actionLabel}失败`} pill />
      )}
      {deployStatus === 'interrupted' && (
        <StatusDotLabel tone="warn" label="连接中断，结果未知" pill />
      )}
      {deployStatus === 'cancelled' && (
        <StatusDotLabel tone="idle" label="已停止接收日志" pill />
      )}
    </div>
  );

  const footer =
    deployStatus !== 'running' ? (
      <Button variant="primary" onClick={onClose}>
        关闭
      </Button>
    ) : null;

  const logContent = (
    <LogTerminal
      lines={logLines}
      status={deployStatus}
      successText={`${actionLabel}完成`}
      failedText={`${actionLabel}失败，请检查以上日志`}
      minHeight={200}
      maxHeight={isMobile ? undefined : 'calc(100vh - 200px)'}
    />
  );

  if (isMobile) {
    return (
      <Dialog
        open={open}
        title={title}
        onClose={onClose}
        maskClosable={deployStatus !== 'running'}
        footer={footer}
        width={1200}
        className="!top-0 !left-0 !h-[100dvh] !max-h-[100dvh] !w-screen !max-w-none !translate-x-0 !translate-y-0 !rounded-none !border-0"
        bodyClassName="!p-3"
      >
        {logContent}
      </Dialog>
    );
  }

  return (
    <Drawer
      open={open}
      title={title}
      width={640}
      maskClosable={deployStatus !== 'running'}
      onClose={onClose}
      footer={footer}
    >
      {logContent}
    </Drawer>
  );
}
