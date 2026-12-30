'use client';

import type { ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import {
  CloudUpload,
  FileText,
  Globe,
  Link2,
  MoreHorizontal,
  Pencil,
  Plus,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import EmptyState from '@/components/common/EmptyState';
import StatusTag from '@/components/common/StatusTag';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/disclosure';
import { DropdownMenu, Tooltip } from '@/components/ui/overlays';
import { LatencyBar, ProgressRing, SplitBar, StatusDotLabel } from '@/components/ui/atoms';
import { useIsMobile } from '@/hooks/useIsMobile';
import { formatBytes, formatTimeAgo } from '@/lib/format';
import type { Node } from '@/types/api';
import type { UseNodeActionsResult } from '@/hooks/useNodeActions';
import type { ChainTopologyEdge, InspectorSelection, ServerTopologyNode } from './types';
import { stableNodeColor } from './topology-utils';
import styles from './Topology.module.css';

interface Props {
  selection: InspectorSelection;
  serverNodes: ServerTopologyNode[];
  edges: ChainTopologyEdge[];
  nodeActions: UseNodeActionsResult;
  onClose: () => void;
  onAddDirectNode: (serverId: string) => void;
  onAddChainNode: (entryServerId: string) => void;
}

function NodeRow({
  node,
  nodeActions,
  missingExit,
}: {
  node: Node;
  nodeActions: UseNodeActionsResult;
  missingExit?: boolean;
}) {
  const sessionResult = nodeActions.testResults[node.id];
  const isTesting =
    nodeActions.testingId === node.id || (nodeActions.batchTesting && !sessionResult);
  const hasStats = node.statsPort !== null;
  const up = hasStats ? node.trafficUpBytes : 0;
  const down = hasStats ? node.trafficDownBytes : 0;
  const isXhttpCdn =
    node.protocol === 'VLESS' && node.transport === 'XHTTP' && node.tls === 'TLS';

  const overflowItems = [
    {
      key: 'share',
      icon: <Share2 size={13} />,
      label: '分享链接',
      onClick: () => nodeActions.openShare(node),
    },
    {
      key: 'logs',
      icon: <FileText size={13} />,
      label: '操作日志',
      onClick: () => nodeActions.openLogs(node),
    },
    {
      key: 'egress',
      icon: <Globe size={13} />,
      label: '出口 IP 策略',
      disabled: (node.implementation ?? 'XRAY') !== 'XRAY',
      onClick: () => nodeActions.openEgressPolicy(node),
    },
    ...(isXhttpCdn
      ? [
          {
            key: 'xhttp',
            icon: <SlidersHorizontal size={13} />,
            label: 'XHTTP 传输设置',
            onClick: () => nodeActions.openXhttpProfile(node),
          },
        ]
      : []),
    {
      key: 'rename',
      icon: <Pencil size={13} />,
      label: '重命名',
      onClick: () => nodeActions.openRename(node),
    },
    { type: 'divider' as const },
    {
      key: 'delete',
      icon: <Trash2 size={13} />,
      label: '删除',
      danger: true,
      onClick: () => nodeActions.confirmDelete(node),
    },
  ];

  return (
    <div className={styles.panelNodeRow}>
      <div className={styles.panelNodeHeader}>
        <div className={styles.panelNodeTitle}>
          <span
            className={styles.chainColorDot}
            style={{
              background: node.exitServerId ? stableNodeColor(node.id) : 'var(--np-status-idle)',
            }}
          />
          <span className={styles.panelNodeName} title={node.name}>
            {node.name}
          </span>
        </div>
        <StatusTag status={node.status} enabled={node.enabled} />
      </div>

      <div className={styles.panelNodeMeta}>
        <span className={styles.neutralPill}>
          {node.protocol}
          {node.transport ? `/${node.transport}` : ''}
          :{node.listenPort}
        </span>
        {node.tls !== 'NONE' && <span className={styles.neutralPill}>{node.tls}</span>}
        {node.exitServer && (
          <span className={styles.neutralPill}>出口 {node.exitServer.name}</span>
        )}
        {node.exitType === 'SOCKS5' && (
          <span className={styles.neutralPill}>出口 {node.socksExitName ?? 'SOCKS5'}</span>
        )}
        {missingExit && <StatusDotLabel tone="error" label="出口服务器缺失" pill />}
      </div>

      <div className={styles.panelTrafficRow}>
        <div className="min-w-0 flex-1">
          {hasStats ? (
            <>
              <div className="mb-1 truncate">
                ↑ {formatBytes(up)} · ↓ {formatBytes(down)}
              </div>
              <SplitBar
                height={3}
                ariaLabel="上下行流量占比"
                segments={[
                  { key: 'up', value: up, color: 'var(--chart-2)', label: '上传' },
                  { key: 'down', value: down, color: 'var(--chart-1)', label: '下载' },
                ]}
              />
            </>
          ) : (
            <span style={{ color: 'var(--np-text-muted)' }}>无流量统计</span>
          )}
        </div>
        <div className="shrink-0 whitespace-nowrap">
          {isTesting ? (
            <StatusDotLabel tone="info" label="测试中" pulse />
          ) : sessionResult ? (
            sessionResult.reachable ? (
              <LatencyBar ms={sessionResult.latency} maxMs={250} className="whitespace-nowrap" />
            ) : (
              <StatusDotLabel tone="error" label="失败" />
            )
          ) : !node.lastTestedAt ? (
            <span style={{ color: 'var(--np-text-muted)' }}>未测试</span>
          ) : node.lastReachable ? (
            <Tooltip title={formatTimeAgo(node.lastTestedAt)}>
              <span className="inline-flex">
                <LatencyBar ms={node.lastLatency} maxMs={250} className="whitespace-nowrap" />
              </span>
            </Tooltip>
          ) : (
            <Tooltip title={formatTimeAgo(node.lastTestedAt)}>
              <span>
                <StatusDotLabel tone="error" label="失败" />
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      <div className={styles.panelNodeActions}>
        <Switch
          size="sm"
          ariaLabel={`启停 ${node.name}`}
          checked={node.enabled}
          loading={nodeActions.togglingId === node.id}
          onCheckedChange={() => nodeActions.toggleNode(node)}
        />
        <div className={styles.panelPrimaryActions}>
          <Button
            size="sm"
            icon={<Zap size={12} />}
            loading={nodeActions.testingId === node.id}
            onClick={() => nodeActions.testNode(node)}
          >
            测试
          </Button>
          <Button
            size="sm"
            icon={<CloudUpload size={12} />}
            onClick={() => nodeActions.openDeploy(node)}
          >
            部署
          </Button>
          <DropdownMenu
            items={overflowItems}
            trigger={
              <Button
                size="iconSm"
                variant="default"
                aria-label={`更多操作 ${node.name}`}
                icon={<MoreHorizontal size={14} />}
              />
            }
          />
        </div>
      </div>
    </div>
  );
}

function NodeSection({
  title,
  description,
  nodes,
  nodeActions,
  emptyText,
  missingExitIds,
  action,
}: {
  title: string;
  description: string;
  nodes: Node[];
  nodeActions: UseNodeActionsResult;
  emptyText: string;
  missingExitIds?: Set<string>;
  action?: ReactNode;
}) {
  return (
    <section className={styles.panelSection}>
      <div className={styles.panelSectionHeader}>
        <div style={{ minWidth: 0 }}>
          <div className={styles.panelSectionTitle}>
            {title}（{nodes.length}）
          </div>
          <div className={styles.panelSectionDescription}>{description}</div>
        </div>
        {action}
      </div>
      {nodes.length === 0 ? (
        <EmptyState title={emptyText} />
      ) : (
        <div className={styles.panelNodeList}>
          {nodes.map((node) => (
            <NodeRow
              key={node.id}
              node={node}
              nodeActions={nodeActions}
              missingExit={missingExitIds?.has(node.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function TopologyInspectorPanel({
  selection,
  serverNodes,
  edges,
  nodeActions,
  onClose,
  onAddDirectNode,
  onAddChainNode,
}: Props) {
  const { isMobile } = useIsMobile();

  if (!selection) return null;

  let body: ReactNode = null;

  if (selection.type === 'edge') {
    const edge = edges.find((item) => item.id === selection.edgeId);
    if (!edge?.data) return null;
    body = (
      <>
        <div className={styles.panelTopbar}>
          <div style={{ minWidth: 0 }}>
            {isMobile ? (
              <Dialog.Title style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--np-text-primary)' }}>
                链式链路：{edge.data.entryServer.name} → {edge.data.exitServer.name}
              </Dialog.Title>
            ) : (
              <>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--np-text-primary)' }}>
                  链式链路
                </div>
                <div style={{ fontSize: 12, color: 'var(--np-text-secondary)', marginTop: 2 }}>
                  {edge.data.entryServer.name} → {edge.data.exitServer.name}
                </div>
              </>
            )}
          </div>
          <Button
            size="iconSm"
            variant="ghost"
            aria-label="关闭"
            icon={<X size={15} />}
            onClick={onClose}
          />
        </div>
        <NodeSection
          title="链式节点"
          description="共用同一组入口和出口服务器的节点，在画布合并为一条状态连线。"
          nodes={edge.data.chainNodes}
          nodeActions={nodeActions}
          emptyText="暂无链式节点"
        />
      </>
    );
  } else {
    const flowNode = serverNodes.find((item) => item.id === selection.serverId);
    if (!flowNode) return null;
    const { server, directNodes, chainNodes, orphanChainNodes } = flowNode.data;
    const missingExitIds = new Set(orphanChainNodes.map((node) => node.id));
    body = (
      <>
        <div className={styles.panelTopbar}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {server.countryCode && (
                <span
                  className={`fi fi-${server.countryCode.toLowerCase()} fis`}
                  style={{ width: 16, height: 16, borderRadius: '50%', flexShrink: 0 }}
                  aria-hidden="true"
                />
              )}
              {isMobile ? (
                <Dialog.Title style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--np-text-primary)' }}>
                  {server.name}
                </Dialog.Title>
              ) : (
                <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--np-text-primary)' }}>
                  {server.name}
                </span>
              )}
            </div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'var(--np-text-muted)',
                marginTop: 2,
              }}
            >
              {server.ip}
              {server.region ? ` · ${server.region}` : ''}
            </div>
          </div>
          <Button
            size="iconSm"
            variant="ghost"
            aria-label="关闭"
            icon={<X size={15} />}
            onClick={onClose}
          />
        </div>

        <div className={styles.panelGauges}>
          {(
            [
              { label: 'CPU', val: server.cpuUsage },
              { label: '内存', val: server.memUsage },
              { label: '磁盘', val: server.diskUsage },
            ] as const
          ).map((g) => (
            <div key={g.label} className={styles.panelGaugeCell}>
              <ProgressRing value={g.val} size={24} strokeWidth={2.5} label={g.label} />
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--np-text-muted)' }}>{g.label}</div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    fontWeight: 500,
                    color: 'var(--np-text-primary)',
                  }}
                >
                  {g.val != null ? `${Math.round(g.val)}%` : '—'}
                </div>
              </div>
            </div>
          ))}
        </div>

        <NodeSection
          title="服务端"
          description="普通入口节点（未设置出口服务器）。"
          nodes={directNodes}
          nodeActions={nodeActions}
          emptyText="暂无普通入口"
          action={
            <Button
              size="sm"
              icon={<Plus size={12} />}
              onClick={() => onAddDirectNode(server.id)}
            >
              新增入口
            </Button>
          }
        />
        <NodeSection
          title="客户端"
          description="链式入口节点，连接至出口服务器。"
          nodes={chainNodes}
          nodeActions={nodeActions}
          emptyText="暂无链式入口"
          missingExitIds={missingExitIds}
          action={
            <Button
              size="sm"
              icon={<Link2 size={12} />}
              onClick={() => onAddChainNode(server.id)}
            >
              添加连接
            </Button>
          }
        />
      </>
    );
  }

  if (isMobile) {
    return (
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop
            className="fixed inset-0 z-[1000]"
            style={{ background: 'rgba(0, 0, 0, 0.48)' }}
          />
          <Dialog.Popup
            className="fixed inset-x-0 bottom-0 z-[1001] flex max-h-[82vh] flex-col gap-3 overflow-y-auto rounded-t-xl border-t border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-4"
            style={{ boxShadow: 'var(--np-shadow-overlay)' }}
          >
            {body}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <aside className={styles.inspectorDocked} aria-label="拓扑检查器">
      {body}
    </aside>
  );
}
