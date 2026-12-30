'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AxiosError } from 'axios';
import { buildSuggestedNodeName } from '@nextpannel/shared';
import { nodesApi } from '@/lib/api';
import { streamSse } from '@/lib/sse';
import { useDeployStream } from '@/hooks/useDeployStream';
import DeployDrawer from '@/components/nodes/DeployDrawer';
import NodeShareModal from '@/components/nodes/NodeShareModal';
import DeployLogModal from '@/components/nodes/DeployLogModal';
import NodeFormModal from '@/components/nodes/NodeFormModal';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tooltip } from '@/components/ui/overlays';
import type { ConnectivityResult, Node, Server } from '@/types/api';

interface UseNodeActionsOptions {
  nodes: Node[];
}

export interface UseNodeActionsResult {
  testResults: Record<string, ConnectivityResult>;
  testingId: string | null;
  batchTesting: boolean;
  batchProgress: { done: number; total: number } | null;
  togglingId: string | null;
  testNode: (node: Node | string) => void;
  startBatchTest: () => Promise<void>;
  toggleNode: (node: Node | string) => void;
  openDeploy: (node: Node) => void;
  openDelete: (node: Node) => void;
  confirmDelete: (node: Node) => void;
  openRename: (node: Node) => void;
  openEgressPolicy: (node: Node) => void;
  openXhttpProfile: (node: Node) => void;
  openShare: (node: Node) => void;
  openLogs: (node: Node) => void;
  modals: React.ReactNode;
}

function nodeId(node: Node | string): string {
  return typeof node === 'string' ? node : node.id;
}

function apiErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as AxiosError<{ message?: string | string[] }>;
  const msgs = axiosErr.response?.data?.message;
  if (Array.isArray(msgs)) return msgs[0] ?? fallback;
  return typeof msgs === 'string' ? msgs : fallback;
}

export function useNodeActions({ nodes }: UseNodeActionsOptions): UseNodeActionsResult {
  const confirm = useConfirm();
  const qc = useQueryClient();

  const [renameNode, setRenameNode] = useState<Node | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [egressPolicyNode, setEgressPolicyNode] = useState<Node | null>(null);
  const [xhttpNode, setXhttpNode] = useState<Node | null>(null);
  const [egressIpPolicy, setEgressIpPolicy] = useState<'AUTO' | 'IPV4_ONLY'>('AUTO');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deployingNode, setDeployingNode] = useState<Node | null>(null);
  const [deleteDrawerOpen, setDeleteDrawerOpen] = useState(false);
  const [deletingNode, setDeletingNode] = useState<Node | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [shareNode, setShareNode] = useState<Node | null>(null);
  const [logNode, setLogNode] = useState<Node | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ConnectivityResult>>({});
  const [batchTesting, setBatchTesting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const abortBatchRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    abortBatchRef.current?.abort();
    abortBatchRef.current = null;
  }, []);

  const { logLines, deployStatus, startStream, abort, reset } = useDeployStream();
  const {
    logLines: deleteLogLines,
    deployStatus: deleteStatus,
    startStream: startDeleteStream,
    abort: abortDelete,
    reset: resetDelete,
  } = useDeployStream();

  const testMutation = useMutation({
    mutationFn: (id: string) => {
      setTestingId(id);
      return nodesApi.test(id).then((r) => r.data);
    },
    onSuccess: (res, id) => {
      setTestResults((prev) => ({ ...prev, [id]: res }));
      if (res.reachable) toast.success(res.message);
      else toast.error(res.message);
      void qc.invalidateQueries({ queryKey: ['nodes'] });
    },
    onError: () => toast.error('测试请求失败'),
    onSettled: () => setTestingId(null),
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      nodesApi.rename(id, name).then((r) => r.data),
    onMutate: async ({ id, name }) => {
      await qc.cancelQueries({ queryKey: ['nodes'] });
      const previous = qc.getQueriesData<Node[]>({ queryKey: ['nodes'] });
      qc.setQueriesData<Node[]>({ queryKey: ['nodes'] }, (old) =>
        old?.map((n) => (n.id === id ? { ...n, name } : n)),
      );
      return { previous };
    },
    onSuccess: () => {
      toast.success('节点已重命名');
      setRenameNode(null);
    },
    onError: (err, _vars, context) => {
      context?.previous?.forEach(([key, data]) => qc.setQueryData(key, data));
      toast.error(apiErrorMessage(err, '重命名失败'));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['nodes'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => {
      setTogglingId(id);
      return nodesApi.toggle(id).then((r) => r.data);
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ['nodes'] });
      const previous = qc.getQueriesData<Node[]>({ queryKey: ['nodes'] });
      qc.setQueriesData<Node[]>({ queryKey: ['nodes'] }, (old) =>
        old?.map((n) => (n.id === id ? { ...n, enabled: !n.enabled } : n)),
      );
      return { previous };
    },
    onError: (err, _id, context) => {
      context?.previous?.forEach(([key, data]) => qc.setQueryData(key, data));
      toast.error(apiErrorMessage(err, '切换节点状态失败'));
    },
    onSettled: () => {
      setTogglingId(null);
      void qc.invalidateQueries({ queryKey: ['nodes'] });
    },
  });

  const egressPolicyMutation = useMutation({
    mutationFn: ({ id, policy }: { id: string; policy: 'AUTO' | 'IPV4_ONLY' }) =>
      nodesApi.update(id, { egressIpPolicy: policy }).then((r) => r.data),
    onSuccess: (updated) => {
      qc.setQueriesData<Node[]>({ queryKey: ['nodes'] }, (old) =>
        old?.map((node) => (node.id === updated.id ? updated : node)),
      );
      toast.success('出口 IP 策略已更新，节点正在重新部署');
      setEgressPolicyNode(null);
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, '出口 IP 策略更新失败'));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['nodes'] });
    },
  });

  const startBatchTest = useCallback(async () => {
    if (abortBatchRef.current) {
      abortBatchRef.current?.abort();
      return;
    }

    if (nodes.length === 0) return;

    setBatchTesting(true);
    setBatchProgress({ done: 0, total: nodes.length });
    setTestResults({});
    const controller = new AbortController();
    abortBatchRef.current = controller;
    let total = 0;

    const result = await streamSse(
      '/api/nodes/test-all',
      (event) => {
        if (abortBatchRef.current !== controller || controller.signal.aborted) return;
        if (event.type === 'result') {
          const id = event.nodeId as string;
          setTestResults((prev) => ({
            ...prev,
            [id]: {
              reachable: event.reachable as boolean,
              latency: event.latency as number,
              message: event.message as string,
              testedAt: event.testedAt as string,
            },
          }));
          setBatchProgress((prev) => (prev ? { ...prev, done: prev.done + 1 } : null));
        } else if (event.type === 'done') {
          total = event.total as number;
        }
      },
      controller.signal,
    );

    if (abortBatchRef.current !== controller) return;
    abortBatchRef.current = null;
    if (result.outcome === 'success') {
      toast.success(`批量测试完成，共 ${total} 个节点`);
    } else if (result.outcome === 'cancelled') {
      toast.info('已停止接收测试结果，远端测试可能仍在执行');
    } else {
      toast.error(result.status ? '批量测试请求失败' : '批量测试连接中断');
    }
    void qc.invalidateQueries({ queryKey: ['nodes'] });
    setBatchTesting(false);
    setBatchProgress(null);
  }, [nodes.length, qc]);

  const openDeploy = useCallback((node: Node) => {
    reset();
    setDeployingNode(node);
    setDrawerOpen(true);
    void startStream(`/api/nodes/${node.id}/deploy-stream`, (success) => {
      if (success) void qc.invalidateQueries({ queryKey: ['nodes'] });
    });
  }, [reset, startStream, qc]);

  const openDelete = useCallback((node: Node) => {
    resetDelete();
    setDeletingNode(node);
    setDeleteDrawerOpen(true);
    void startDeleteStream(`/api/nodes/${node.id}/delete-stream`, (success) => {
      if (success) void qc.invalidateQueries({ queryKey: ['nodes'] });
    });
  }, [resetDelete, startDeleteStream, qc]);

  const confirmDelete = useCallback((node: Node) => {
    void confirm({
      title: '确认删除该节点？',
      content: '将同步停止并移除代理服务器上的对应服务',
      confirmText: '删除',
      cancelText: '取消',
      danger: true,
      onConfirm: () => openDelete(node),
    });
  }, [confirm, openDelete]);

  const openRename = useCallback((node: Node) => {
    setRenameNode(node);
    setRenameValue(node.name);
  }, []);

  const openEgressPolicy = useCallback((node: Node) => {
    if ((node.implementation ?? 'XRAY') !== 'XRAY') {
      toast.warning('仅 Xray 节点支持出口 IP 策略');
      return;
    }
    setEgressPolicyNode(node);
    setEgressIpPolicy(node.egressIpPolicy);
  }, []);

  const closeDrawer = useCallback(() => {
    abort();
    setDrawerOpen(false);
  }, [abort]);

  const closeDeleteDrawer = useCallback(() => {
    abortDelete();
    setDeleteDrawerOpen(false);
  }, [abortDelete]);

  const submitRename = useCallback(() => {
    if (renameNode && renameValue.trim()) {
      renameMutation.mutate({ id: renameNode.id, name: renameValue.trim() });
    }
  }, [renameMutation, renameNode, renameValue]);

  const applySuggestedRename = useCallback(() => {
    if (!renameNode) return;
    const cachedServers = qc.getQueryData<Server[]>(['servers']) ?? [];
    const entryFallback = cachedServers.find((s) => s.id === renameNode.serverId);
    const mergedEntry = renameNode.server || entryFallback ? {
      name: renameNode.server?.name ?? entryFallback?.name,
      region: renameNode.server?.region ?? entryFallback?.region,
      countryCode: renameNode.server?.countryCode ?? entryFallback?.countryCode,
    } : undefined;
    const exitFallback = renameNode.exitServerId
      ? cachedServers.find((s) => s.id === renameNode.exitServerId)
      : undefined;
    const mergedExit = renameNode.exitServer || exitFallback ? {
      name: renameNode.exitServer?.name ?? exitFallback?.name,
      region: renameNode.exitServer?.region ?? exitFallback?.region,
      countryCode: renameNode.exitServer?.countryCode ?? exitFallback?.countryCode,
    } : undefined;
    const cachedCreds = qc.getQueryData<Record<string, string>>(['node-credentials', renameNode.id]);
    const suggested = buildSuggestedNodeName({
      server: mergedEntry,
      exitType: renameNode.exitType,
      exitServer: mergedExit,
      socksExitName: renameNode.socksExitName,
      protocol: renameNode.protocol,
      transport: renameNode.transport,
      tls: renameNode.tls,
      xhttpAlpn: cachedCreds?.xhttpAlpn,
      existingNames: nodes.filter((n) => n.id !== renameNode.id).map((n) => n.name),
    });
    if (suggested) setRenameValue(suggested);
  }, [qc, renameNode, nodes]);

  const modals = (
    <>
      <NodeFormModal
        open={!!xhttpNode}
        initialValues={xhttpNode as unknown as Record<string, unknown> | null}
        onClose={() => setXhttpNode(null)}
        onSuccess={() => {
          void qc.invalidateQueries({ queryKey: ['nodes'] });
          void qc.invalidateQueries({ queryKey: ['node-credentials', xhttpNode?.id] });
          setXhttpNode(null);
        }}
      />

      <Dialog
        open={!!renameNode}
        title="重命名节点"
        onClose={() => setRenameNode(null)}
        footer={
          <>
            <Button variant="outline" disabled={renameMutation.isPending} onClick={() => setRenameNode(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={renameMutation.isPending}
              disabled={!renameValue.trim()}
              onClick={submitRename}
            >
              确定
            </Button>
          </>
        }
      >
        <div className="flex items-center gap-2">
          <Input
            value={renameValue}
            maxLength={128}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && renameValue.trim()) {
                e.preventDefault();
                submitRename();
              }
            }}
            placeholder="节点名称"
            className="flex-1"
          />
          <Tooltip title="按地区、链式出口与协议生成名称">
            <Button icon={<RefreshCw className="size-3.5" strokeWidth={1.75} />} onClick={applySuggestedRename}>
              按规则生成
            </Button>
          </Tooltip>
        </div>
      </Dialog>

      <Dialog
        open={!!egressPolicyNode}
        title="出口 IP 策略"
        onClose={() => setEgressPolicyNode(null)}
        footer={
          <>
            <Button variant="outline" disabled={egressPolicyMutation.isPending} onClick={() => setEgressPolicyNode(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={egressPolicyMutation.isPending}
              onClick={() => {
                if (egressPolicyNode) {
                  egressPolicyMutation.mutate({
                    id: egressPolicyNode.id,
                    policy: egressIpPolicy,
                  });
                }
              }}
            >
              确定
            </Button>
          </>
        }
      >
        <Select
          ariaLabel="出口 IP 策略"
          value={egressIpPolicy}
          onValueChange={(val) => setEgressIpPolicy((val ?? 'AUTO') as 'AUTO' | 'IPV4_ONLY')}
          options={[
            { label: '自动（双栈）', value: 'AUTO' },
            { label: '仅 IPv4', value: 'IPV4_ONLY' },
          ]}
        />
      </Dialog>

      <DeployDrawer
        open={drawerOpen}
        nodeName={deployingNode?.name ?? null}
        logLines={logLines}
        deployStatus={deployStatus}
        onClose={closeDrawer}
      />

      <DeployDrawer
        open={deleteDrawerOpen}
        nodeName={deletingNode?.name ?? null}
        logLines={deleteLogLines}
        deployStatus={deleteStatus}
        onClose={closeDeleteDrawer}
        actionLabel="删除"
      />

      <NodeShareModal node={shareNode} onClose={() => setShareNode(null)} />

      <DeployLogModal node={logNode} onClose={() => setLogNode(null)} />
    </>
  );

  return {
    testResults,
    testingId,
    batchTesting,
    batchProgress,
    togglingId,
    testNode: (node) => testMutation.mutate(nodeId(node)),
    startBatchTest,
    toggleNode: (node) => toggleMutation.mutate(nodeId(node)),
    openDeploy,
    openDelete,
    confirmDelete,
    openRename,
    openEgressPolicy,
    openXhttpProfile: (node) => {
      if (node.protocol === 'VLESS' && node.transport === 'XHTTP' && node.tls === 'TLS') setXhttpNode(node);
    },
    openShare: setShareNode,
    openLogs: setLogNode,
    modals,
  };
}
