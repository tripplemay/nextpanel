import { Graph, layout } from '@dagrejs/dagre';
import type { Node, Server } from '@/types/api';
import type { ChainTopologyEdge, EdgeHealthStatus, ServerTopologyNode } from './types';

export const TOPOLOGY_NODE_WIDTH = 248;
export const TOPOLOGY_NODE_HEIGHT = 148;
const ORPHAN_EXTRA_HEIGHT = 24;

/** 语义图表色序（替代原 21 处硬编码双主题 Hex 色板） */
const CHAIN_CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const;

export function stableNodeColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return CHAIN_CHART_COLORS[hash % CHAIN_CHART_COLORS.length];
}

function computeEdgeHealth(chainNodes: Node[]): EdgeHealthStatus {
  if (chainNodes.length === 0) return 'idle';
  if (chainNodes.every((n) => !n.enabled)) return 'idle';
  const hasError = chainNodes.some(
    (n) =>
      n.enabled &&
      (n.status === 'ERROR' ||
        n.status === 'OFFLINE' ||
        (n.lastTestedAt != null && n.lastReachable === false)),
  );
  if (hasError) return 'error';
  const hasWarn = chainNodes.some(
    (n) => n.enabled && (n.status === 'STOPPED' || n.status === 'PENDING' || !n.lastTestedAt),
  );
  if (hasWarn) return 'warn';
  return 'online';
}

function computeMinLatency(chainNodes: Node[]): number | null {
  let best: number | null = null;
  for (const n of chainNodes) {
    if (n.lastReachable && n.lastLatency != null && n.lastLatency >= 0) {
      if (best === null || n.lastLatency < best) best = n.lastLatency;
    }
  }
  return best;
}

/**
 * 使用 @dagrejs/dagre 进行 LR 分层自动布局：
 * - 有链式连接关系的服务器按 Entry → Relay → Exit 自左向右排列，杜绝连线穿卡回折
 * - 无链式连接关系的孤立服务器统一整齐排在下方独立架层，不干扰主链路层次
 */
export function applyDagreLayout(
  nodes: ServerTopologyNode[],
  edges: ChainTopologyEdge[],
): ServerTopologyNode[] {
  if (nodes.length === 0) return [];

  const connectedIds = new Set<string>();
  for (const edge of edges) {
    connectedIds.add(edge.source);
    connectedIds.add(edge.target);
  }

  const connected = nodes.filter((n) => connectedIds.has(n.id));
  const isolated = nodes.filter((n) => !connectedIds.has(n.id));

  const positions = new Map<string, { x: number; y: number }>();
  let shelfY = 0;

  if (connected.length > 0) {
    const g = new Graph({ multigraph: false, compound: false });
    g.setGraph({
      rankdir: 'LR',
      nodesep: 56,
      ranksep: 132,
      edgesep: 28,
      marginx: 24,
      marginy: 24,
    });
    g.setDefaultEdgeLabel(() => ({}));

    for (const node of connected) {
      const h =
        TOPOLOGY_NODE_HEIGHT +
        (node.data.orphanChainNodes.length > 0 ? ORPHAN_EXTRA_HEIGHT : 0);
      g.setNode(node.id, { width: TOPOLOGY_NODE_WIDTH, height: h });
    }
    for (const edge of edges) {
      if (connectedIds.has(edge.source) && connectedIds.has(edge.target) && edge.source !== edge.target) {
        g.setEdge(edge.source, edge.target);
      }
    }

    layout(g);

    let maxBottom = 0;
    for (const node of connected) {
      const placed = g.node(node.id);
      if (!placed) continue;
      const h =
        TOPOLOGY_NODE_HEIGHT +
        (node.data.orphanChainNodes.length > 0 ? ORPHAN_EXTRA_HEIGHT : 0);
      const x = Math.round(placed.x - TOPOLOGY_NODE_WIDTH / 2);
      const y = Math.round(placed.y - h / 2);
      positions.set(node.id, { x, y });
      maxBottom = Math.max(maxBottom, y + h);
    }
    shelfY = maxBottom + 76;
  }

  const perRow = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(Math.max(1, isolated.length)))));
  isolated.forEach((node, idx) => {
    const col = idx % perRow;
    const row = Math.floor(idx / perRow);
    positions.set(node.id, {
      x: 24 + col * (TOPOLOGY_NODE_WIDTH + 36),
      y: shelfY + row * (TOPOLOGY_NODE_HEIGHT + 36),
    });
  });

  return nodes.map((node) => ({
    ...node,
    position: positions.get(node.id) ?? node.position,
  }));
}

/** 计算某个服务器节点的完整上下游链路集合（用于悬停/选中高亮降噪） */
export function getConnectedChain(
  startServerId: string,
  edges: ChainTopologyEdge[],
): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const nodeIds = new Set<string>([startServerId]);
  const edgeIds = new Set<string>();

  // 向下游 BFS
  const downQueue = [startServerId];
  const downVisited = new Set([startServerId]);
  while (downQueue.length > 0) {
    const current = downQueue.shift()!;
    for (const e of edges) {
      if (e.source === current) {
        edgeIds.add(e.id);
        nodeIds.add(e.target);
        if (!downVisited.has(e.target)) {
          downVisited.add(e.target);
          downQueue.push(e.target);
        }
      }
    }
  }

  // 向上游 BFS
  const upQueue = [startServerId];
  const upVisited = new Set([startServerId]);
  while (upQueue.length > 0) {
    const current = upQueue.shift()!;
    for (const e of edges) {
      if (e.target === current) {
        edgeIds.add(e.id);
        nodeIds.add(e.source);
        if (!upVisited.has(e.source)) {
          upVisited.add(e.source);
          upQueue.push(e.source);
        }
      }
    }
  }

  return { nodeIds, edgeIds };
}

/** 计算某条边关联的上下游整条链路 */
export function getEdgeNeighborhood(
  edgeId: string,
  edges: ChainTopologyEdge[],
): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const target = edges.find((e) => e.id === edgeId);
  if (!target) return { nodeIds: new Set(), edgeIds: new Set() };
  const fromChain = getConnectedChain(target.source, edges);
  const toChain = getConnectedChain(target.target, edges);
  return {
    nodeIds: new Set([...fromChain.nodeIds, ...toChain.nodeIds]),
    edgeIds: new Set([target.id, ...fromChain.edgeIds, ...toChain.edgeIds]),
  };
}

export function buildTopology(servers: Server[], nodes: Node[]) {
  const serversById = new Map(servers.map((server) => [server.id, server]));
  const directByServer = new Map<string, Node[]>();
  const chainByEntryServer = new Map<string, Node[]>();
  const orphanChainByEntryServer = new Map<string, Node[]>();
  const chainGroups = new Map<string, Node[]>();

  for (const node of nodes) {
    if (!serversById.has(node.serverId)) continue;

    const isChainNode = node.exitType != null || !!node.exitServerId;
    if (!isChainNode) {
      const group = directByServer.get(node.serverId) ?? [];
      group.push(node);
      directByServer.set(node.serverId, group);
      continue;
    }

    const entryGroup = chainByEntryServer.get(node.serverId) ?? [];
    entryGroup.push(node);
    chainByEntryServer.set(node.serverId, entryGroup);

    if (node.exitType === 'SOCKS5') continue;

    if (!node.exitServerId || !serversById.has(node.exitServerId)) {
      const orphanGroup = orphanChainByEntryServer.get(node.serverId) ?? [];
      orphanGroup.push(node);
      orphanChainByEntryServer.set(node.serverId, orphanGroup);
      continue;
    }

    const key = `${node.serverId}->${node.exitServerId}`;
    const group = chainGroups.get(key) ?? [];
    group.push(node);
    chainGroups.set(key, group);
  }

  const incomingIds = new Set<string>();
  const outgoingIds = new Set<string>();

  const edges: ChainTopologyEdge[] = Array.from(chainGroups.entries()).flatMap(
    ([key, chainNodes]) => {
      const [source, target] = key.split('->');
      const entryServer = serversById.get(source);
      const exitServer = serversById.get(target);
      if (!entryServer || !exitServer) return [];
      outgoingIds.add(source);
      incomingIds.add(target);

      return [
        {
          id: `chain:${key}`,
          type: 'multiChain',
          source,
          target,
          data: {
            entryServer,
            exitServer,
            chainNodes,
            colors: chainNodes.map((node) => stableNodeColor(node.id)),
            minLatency: computeMinLatency(chainNodes),
            edgeStatus: computeEdgeHealth(chainNodes),
          },
        },
      ];
    },
  );

  const rawNodes: ServerTopologyNode[] = servers.map((server) => ({
    id: server.id,
    type: 'serverTopology',
    position: { x: 0, y: 0 },
    data: {
      server,
      directNodes: directByServer.get(server.id) ?? [],
      chainNodes: chainByEntryServer.get(server.id) ?? [],
      orphanChainNodes: orphanChainByEntryServer.get(server.id) ?? [],
      selected: false,
      hasIncoming: incomingIds.has(server.id),
      hasOutgoing: outgoingIds.has(server.id),
    },
  }));

  const flowNodes = applyDagreLayout(rawNodes, edges);
  return { flowNodes, edges };
}
