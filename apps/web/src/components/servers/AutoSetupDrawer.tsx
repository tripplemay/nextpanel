'use client';

import { useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { useDeployStream } from '@/hooks/useDeployStream';
import LogTerminal from '@/components/common/LogTerminal';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { StatusDotLabel } from '@/components/ui/atoms';

interface Props {
  open: boolean;
  serverId: string;
  serverName: string;
  templateIds: string[];
  onClose: () => void;
}

export default function AutoSetupDrawer({
  open,
  serverId,
  serverName,
  templateIds,
  onClose,
}: Props) {
  const { logLines, deployStatus, startStream, reset, abort } = useDeployStream();

  const start = () => {
    const query = templateIds.length > 0 ? `?templateIds=${templateIds.join(',')}` : '';
    void startStream(`/api/servers/${serverId}/auto-setup${query}`);
  };

  useEffect(() => {
    if (open) {
      reset();
      start();
    }
    return abort;
  }, [open, serverId]);

  const drawerTitle = (
    <div className="flex flex-wrap items-center gap-2">
      <span>SSH 连接检查 — {serverName}</span>
      {deployStatus === 'running' && <StatusDotLabel tone="info" label="检查中" pulse pill />}
      {deployStatus === 'success' && <StatusDotLabel tone="online" label="检查完成" pill />}
      {deployStatus === 'failed' && <StatusDotLabel tone="error" label="检查失败" pill />}
      {deployStatus === 'interrupted' && (
        <StatusDotLabel tone="warn" label="连接中断，结果未知" pill />
      )}
      {deployStatus === 'cancelled' && (
        <StatusDotLabel tone="idle" label="已停止接收日志" pill />
      )}
    </div>
  );

  return (
    <Drawer
      open={open}
      title={drawerTitle}
      width={640}
      onClose={onClose}
      footer={
        deployStatus !== 'running' ? (
          <>
            {deployStatus === 'failed' && (
              <Button icon={<RefreshCw className="size-3.5" />} onClick={start}>
                重试
              </Button>
            )}
            <Button variant="primary" onClick={onClose}>
              关闭
            </Button>
          </>
        ) : undefined
      }
    >
      <LogTerminal
        lines={logLines}
        status={deployStatus}
        successText="SSH 检查完成；未部署节点，请使用节点协议预设"
        failedText="SSH 检查失败，请查看上方日志"
        minHeight={300}
        maxHeight="calc(100vh - 260px)"
      />
    </Drawer>
  );
}
