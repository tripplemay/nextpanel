'use client';

import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useDeployStream } from '@/hooks/useDeployStream';
import CopyButton from '@/components/common/CopyButton';
import LogTerminal from '@/components/common/LogTerminal';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/display';
import { StatusDotLabel } from '@/components/ui/atoms';

interface Props {
  open: boolean;
  serverId: string;
  serverName: string;
  onClose: () => void;
}

export default function AgentInstallDrawer({
  open,
  serverId,
  serverName,
  onClose,
}: Props) {
  const { logLines, deployStatus, startStream, reset, abort } = useDeployStream();
  const [manualCmd, setManualCmd] = useState('');

  const start = () => {
    void startStream(
      `/api/servers/${serverId}/install-agent`,
      undefined,
      (json) => {
        if (typeof json.manualCmd === 'string') setManualCmd(json.manualCmd);
      },
    );
  };

  useEffect(() => {
    if (open) {
      reset();
      setManualCmd('');
      start();
    }
    return abort;
  }, [open, serverId]);

  const drawerTitle = (
    <div className="flex flex-wrap items-center gap-2">
      <span>安装 Agent — {serverName}</span>
      {deployStatus === 'running' && <StatusDotLabel tone="info" label="安装中" pulse pill />}
      {deployStatus === 'success' && <StatusDotLabel tone="online" label="安装成功" pill />}
      {deployStatus === 'failed' && <StatusDotLabel tone="error" label="安装失败" pill />}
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
      <div className="flex flex-col gap-4">
        <LogTerminal
          lines={logLines}
          status={deployStatus}
          successText="Agent 安装完成"
          failedText="安装失败，请查看上方日志或手动安装"
          minHeight={300}
          maxHeight="calc(100vh - 300px)"
        />

        {deployStatus === 'failed' && (
          <Alert
            variant="warning"
            title="手动安装命令"
            description={
              <div className="mt-1.5 flex flex-col gap-2">
                <div className="text-[12px] text-[var(--np-text-secondary)]">
                  如自动安装持续失败，可 SSH 到目标服务器手动执行：
                </div>
                <div className="flex items-start gap-2">
                  <code className="min-w-0 flex-1 break-all rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-2.5 py-1.5 font-mono text-[11.5px] text-[var(--np-text-primary)]">
                    {manualCmd}
                  </code>
                  <CopyButton text={manualCmd} />
                </div>
              </div>
            }
          />
        )}
      </div>
    </Drawer>
  );
}
