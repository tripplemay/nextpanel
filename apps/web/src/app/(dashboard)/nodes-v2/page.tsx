'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type EdgeMouseHandler,
  type NodeMouseHandler,
} from '@xyflow/react';
import { GitFork, LayoutGrid, Maximize2, Zap } from 'lucide-react';
import { Button } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import '@xyflow/react/dist/style.css';
import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';
import { CardGridSkeleton } from '@/components/common/skeletons';
import NodePresetModal from '@/components/nodes/NodePresetModal';
import ServerFlowNode from '@/components/nodes/topology/ServerFlowNode';
import MultiChainEdge from '@/components/nodes/topology/MultiChainEdge';
import TopologyInspectorPanel from '@/components/nodes/topology/TopologyInspectorPanel';
import { useNodeActions } from '@/hooks/useNodeActions';
import { nodesApi, serversApi } from '@/lib/api';
import type { Node } from '@/types/api';
import type {
  ChainTopologyEdge,
  InspectorSelection,
  ServerTopologyNode,
} from '@/components/nodes/topology/types';
import {
  applyDagreLayout,
  buildTopology,
  getConnectedChain,
  getEdgeNeighborhood,
} from '@/components/nodes/topology/topology-utils';
import styles from '@/components/nodes/topology/Topology.module.css';

const EMPTY_NODES: Node[] = [];
const EMPTY_SERVERS: Awaited<ReturnType<typeof serversApi.list>>['data'] = [];

const nodeTypes = {
  serverTopology: ServerFlowNode,
};

const edgeTypes = {
  multiChain: MultiChainEdge,
};

type PresetContext =
  | { mode: 'direct'; serverId: string }
  | { mode: 'chain'; entryServerId: string }
  | null;

type HoverTarget =
  | { type: 'node'; id: string }
  | { type: 'edge'; id: string }
  | null;

function TopologyWorkspace() {
  const router = useRouter();
  const qc = useQueryClient();
  const { fitView } = useReactFlow();

  const [presetContext, setPresetContext] = useState<PresetContext>(null);
  const [selection, setSelection] = useState<InspectorSelection>(null);
  const [hoverTarget, setHoverTarget] = useState<HoverTarget>(null);
  const [onlyChains, setOnlyChains] = useState(false);

  const [flowNodes, setFlowNodes, onNodesChange] = useNodesState<ServerTopologyNode>([]);
  const [flowEdges, setFlowEdges, onEdgesChange] = useEdgesState<ChainTopologyEdge>([]);

  const { data: allNodesData, isLoading: nodesLoading } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => nodesApi.list().then((r) => r.data),
    staleTime: 2 * 60 * 1000,
  });

  const { data: serversData, isLoading: serversLoading } = useQuery({
    queryKey: ['servers'],
    queryFn: () => serversApi.list().then((r) => r.data),
    refetchInterval: 30_000,
  });

  const allNodes = allNodesData ?? EMPTY_NODES;
  const servers = serversData ?? EMPTY_SERVERS;
  const nodeActions = useNodeActions({ nodes: allNodes });

  const topology = useMemo(() => buildTopology(servers, allNodes), [servers, allNodes]);
  const dataReady = allNodesData !== undefined && serversData !== undefined;

  useEffect(() => {
    if (!dataReady) return;
    setFlowNodes((previous) => {
      const previousById = new Map(previous.map((node) => [node.id, node]));
      return topology.flowNodes.map((node) => {
        const existing = previousById.get(node.id);
        return existing
          ? { ...node, position: existing.position, selected: existing.selected }
          : node;
      });
    });
    setFlowEdges(topology.edges);
  }, [dataReady, setFlowEdges, setFlowNodes, topology]);

  // 停靠式检查器打开/关闭时重新适应视口，防止画布偏心
  const hasSelection = selection !== null;
  useEffect(() => {
    if (!dataReady || flowNodes.length === 0) return;
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.16, duration: 200 });
    }, 60);
    return () => window.clearTimeout(timer);
    // 仅在检查器开闭切换或筛选变化时触发 fitView
  }, [hasSelection, onlyChains, dataReady, fitView, flowNodes.length]);

  useEffect(() => {
    if (!selection) return;
    if (selection.type === 'server' && !flowNodes.some((node) => node.id === selection.serverId)) {
      setSelection(null);
      return;
    }
    if (selection.type === 'edge' && !flowEdges.some((edge) => edge.id === selection.edgeId)) {
      setSelection(null);
    }
  }, [flowEdges, flowNodes, selection]);

  const activeFocus = useMemo(() => {
    if (hoverTarget?.type === 'node') return getConnectedChain(hoverTarget.id, flowEdges);
    if (hoverTarget?.type === 'edge') return getEdgeNeighborhood(hoverTarget.id, flowEdges);
    if (selection?.type === 'server') return getConnectedChain(selection.serverId, flowEdges);
    if (selection?.type === 'edge') return getEdgeNeighborhood(selection.edgeId, flowEdges);
    return null;
  }, [hoverTarget, selection, flowEdges]);

  const visibleNodes = useMemo(() => {
    const connectedIds = new Set<string>();
    for (const e of flowEdges) {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    }
    const base = onlyChains ? flowNodes.filter((n) => connectedIds.has(n.id)) : flowNodes;
    return base.map((n) => ({
      ...n,
      data: {
        ...n.data,
        highlighted: activeFocus ? activeFocus.nodeIds.has(n.id) : false,
        dimmed: activeFocus ? !activeFocus.nodeIds.has(n.id) : false,
      },
    }));
  }, [flowNodes, flowEdges, onlyChains, activeFocus]);

  const visibleEdges = useMemo(() => {
    const visibleIds = new Set(visibleNodes.map((n) => n.id));
    return flowEdges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => ({
        ...e,
        data: e.data
          ? {
              ...e.data,
              highlighted: activeFocus ? activeFocus.edgeIds.has(e.id) : false,
              dimmed: activeFocus ? !activeFocus.edgeIds.has(e.id) : false,
            }
          : e.data,
      }));
  }, [flowEdges, visibleNodes, activeFocus]);

  const handleRelayout = useCallback(() => {
    setFlowNodes((current) => applyDagreLayout(current, flowEdges));
    window.setTimeout(() => {
      void fitView({ padding: 0.16, duration: 200 });
    }, 40);
  }, [fitView, flowEdges, setFlowNodes]);

  const handleFitView = useCallback(() => {
    void fitView({ padding: 0.16, duration: 200 });
  }, [fitView]);

  const handleNodeClick: NodeMouseHandler<ServerTopologyNode> = (_event, node) => {
    setSelection({ type: 'server', serverId: node.id });
  };

  const handleEdgeClick: EdgeMouseHandler<ChainTopologyEdge> = (_event, edge) => {
    setSelection({ type: 'edge', edgeId: edge.id });
  };

  const loading = nodesLoading || serversLoading || !dataReady;

  const batchTestButton = (
    <Button
      icon={<Zap size={14} />}
      aria-label={nodeActions.batchTesting ? '停止接收测试结果' : '批量测试'}
      onClick={() => void nodeActions.startBatchTest()}
    >
      {nodeActions.batchTesting && nodeActions.batchProgress
        ? `停止接收 ${nodeActions.batchProgress.done}/${nodeActions.batchProgress.total}`
        : '批量测试'}
    </Button>
  );

  return (
    <>
      <PageHeader title="节点拓扑" extra={batchTestButton} />

      {loading ? (
        <div className={styles.topologyShell} style={{ padding: 16 }}>
          <CardGridSkeleton count={3} />
        </div>
      ) : servers.length === 0 ? (
        <div className="rounded-lg border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] py-12">
          <EmptyState
            title="暂无服务器"
            description="先添加服务器后再查看拓扑关系"
            actionLabel="前往服务器列表"
            onAction={() => router.push('/servers')}
          />
        </div>
      ) : (
        <div className={styles.topologyShell}>
          <div className={styles.canvasPane}>
            {/* 哑光浮动工具条 */}
            <div className={styles.toolbar} role="toolbar" aria-label="拓扑视图工具">
              <button
                type="button"
                className={styles.toolbarBtn}
                onClick={handleRelayout}
              >
                <LayoutGrid size={13} aria-hidden="true" />
                重排布局
              </button>
              <button
                type="button"
                aria-pressed={onlyChains}
                className={`${styles.toolbarBtn} ${onlyChains ? styles.toolbarBtnActive : ''}`}
                onClick={() => setOnlyChains((v) => !v)}
              >
                <GitFork size={13} aria-hidden="true" />
                仅看链式
              </button>
              <button
                type="button"
                className={styles.toolbarBtn}
                onClick={handleFitView}
              >
                <Maximize2 size={13} aria-hidden="true" />
                适应画布
              </button>
              <span className={styles.toolbarDivider} aria-hidden="true" />
              <span className={styles.toolbarLegend}>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: 'var(--np-status-online)' }}
                  />
                  正常
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: 'var(--np-status-error)' }}
                  />
                  异常
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: 'var(--np-status-idle)' }}
                  />
                  停用
                </span>
              </span>
            </div>

            <ReactFlow
              className={styles.flowCanvas}
              nodes={visibleNodes}
              edges={visibleEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={handleNodeClick}
              onEdgeClick={handleEdgeClick}
              onNodeMouseEnter={(_event, node) => setHoverTarget({ type: 'node', id: node.id })}
              onNodeMouseLeave={() => setHoverTarget(null)}
              onEdgeMouseEnter={(_event, edge) => setHoverTarget({ type: 'edge', id: edge.id })}
              onEdgeMouseLeave={() => setHoverTarget(null)}
              onPaneClick={() => setSelection(null)}
              fitView
              fitViewOptions={{ padding: 0.16 }}
              minZoom={0.3}
              maxZoom={1.6}
              nodesDraggable
              nodesConnectable={false}
              elementsSelectable
            >
              <Background gap={18} size={1} color="var(--np-border-default)" />
              <Controls position="bottom-left" showInteractive={false} />
              <MiniMap
                zoomable
                pannable
                position="bottom-right"
                nodeColor={(node) => {
                  if (node.selected) return 'var(--np-accent)';
                  const status = (node.data as ServerTopologyNode['data'] | undefined)?.server?.status;
                  if (status === 'ONLINE') return 'var(--np-status-online)';
                  if (status === 'OFFLINE' || status === 'ERROR') return 'var(--np-status-error)';
                  return 'var(--np-status-idle)';
                }}
              />
            </ReactFlow>

            {allNodes.length === 0 && (
              <div className={styles.emptyHint}>
                当前还没有节点。可以先在节点管理中创建节点，再回到拓扑视图查看关系。
              </div>
            )}
          </div>

          <TopologyInspectorPanel
            selection={selection}
            serverNodes={flowNodes}
            edges={flowEdges}
            nodeActions={nodeActions}
            onClose={() => setSelection(null)}
            onAddDirectNode={(serverId) => setPresetContext({ mode: 'direct', serverId })}
            onAddChainNode={(entryServerId) => setPresetContext({ mode: 'chain', entryServerId })}
          />
        </div>
      )}

      <NodePresetModal
        open={presetContext !== null}
        title={presetContext?.mode === 'chain' ? '添加连接' : '新增入口'}
        onClose={() => setPresetContext(null)}
        onSuccess={(node: Node) => {
          setPresetContext(null);
          qc.invalidateQueries({ queryKey: ['nodes'] });
          nodeActions.openDeploy(node);
        }}
        defaultDeployMode={presetContext?.mode}
        defaultServerId={presetContext?.mode === 'direct' ? presetContext.serverId : undefined}
        defaultEntryServerId={presetContext?.mode === 'chain' ? presetContext.entryServerId : undefined}
        lockDeployMode
        lockServerId={presetContext?.mode === 'direct'}
        lockEntryServerId={presetContext?.mode === 'chain'}
      />

      {nodeActions.modals}
    </>
  );
}

export default function NodesV2Page() {
  return (
    <ReactFlowProvider>
      <TopologyWorkspace />
    </ReactFlowProvider>
  );
}
