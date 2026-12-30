'use client';

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { ProgressRing, StatusDotLabel, type StatusTone } from '@/components/ui/atoms';
import { pingColor } from '@/theme/semantic';
import type { ServerTopologyNode } from './types';
import styles from './Topology.module.css';

function serverTone(status: string): { tone: StatusTone; label: string; stripeClass: string } {
  switch (status) {
    case 'ONLINE':
      return { tone: 'online', label: '在线', stripeClass: styles.nodeToneOnline };
    case 'OFFLINE':
    case 'ERROR':
      return { tone: 'error', label: status === 'OFFLINE' ? '离线' : '异常', stripeClass: styles.nodeToneError };
    case 'DELETING':
      return { tone: 'info', label: '删除中', stripeClass: styles.nodeToneWarn };
    default:
      return { tone: 'idle', label: '未知', stripeClass: '' };
  }
}

function ServerFlowNodeComponent({ data, selected }: NodeProps<ServerTopologyNode>) {
  const {
    server,
    directNodes,
    chainNodes,
    orphanChainNodes,
    hasIncoming = false,
    hasOutgoing = false,
    highlighted = false,
    dimmed = false,
  } = data;

  const { tone, label, stripeClass } = serverTone(server.status);

  const className = [
    styles.serverNode,
    stripeClass,
    selected ? styles.serverNodeSelected : '',
    highlighted ? styles.serverNodeHighlighted : '',
    dimmed ? styles.serverNodeDimmed : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={className}>
      <Handle
        type="target"
        position={Position.Left}
        className={hasIncoming ? styles.flowHandle : styles.flowHandleMuted}
        isConnectable={false}
      />
      <Handle
        type="source"
        position={Position.Right}
        className={hasOutgoing ? styles.flowHandle : styles.flowHandleMuted}
        isConnectable={false}
      />

      {/* Row 1: 旗帜 + 服务器名称 + 状态点文案 */}
      <div className={styles.nodeRowTop}>
        <div className={styles.nodeTitleGroup}>
          {server.countryCode && (
            <span
              className={`fi fi-${server.countryCode.toLowerCase()} fis`}
              style={{ width: 16, height: 16, borderRadius: '50%', flexShrink: 0 }}
              aria-hidden="true"
            />
          )}
          <span className={styles.nodeName} title={server.name}>
            {server.name}
          </span>
        </div>
        <StatusDotLabel tone={tone} label={label} pulse={server.status === 'DELETING'} />
      </div>

      {/* Row 2: 等宽 IP + 地区 + 延迟 */}
      <div className={styles.nodeRowMeta}>
        <span className={styles.nodeIp} title={server.ip}>
          {server.ip}
        </span>
        <span className={styles.nodeMetaRight}>
          {server.region && <span>{server.region}</span>}
          {server.pingMs != null && (
            <span style={{ color: pingColor(server.pingMs) }}>{server.pingMs}ms</span>
          )}
        </span>
      </div>

      {/* Row 3: 3 枚迷你资源圆环 + 节点计数 */}
      <div className={styles.nodeRowMetrics}>
        <div className={styles.gaugeStrip} aria-label="CPU / 内存 / 磁盘使用率">
          {(
            [
              { key: 'C', val: server.cpuUsage, title: 'CPU' },
              { key: 'M', val: server.memUsage, title: '内存' },
              { key: 'D', val: server.diskUsage, title: '磁盘' },
            ] as const
          ).map((g) => (
            <span key={g.key} className={styles.miniGauge} title={`${g.title}: ${g.val != null ? `${Math.round(g.val)}%` : '—'}`}>
              <ProgressRing value={g.val} size={18} strokeWidth={2.25} label={g.title} />
              <span>{g.val != null ? Math.round(g.val) : '—'}</span>
            </span>
          ))}
        </div>
        <span className={styles.nodeCounts}>
          {directNodes.length} 直 · {chainNodes.length} 链
        </span>
      </div>

      {orphanChainNodes.length > 0 && (
        <div className={styles.orphanWarning}>
          {orphanChainNodes.length} 条出口服务器缺失
        </div>
      )}
    </div>
  );
}

const ServerFlowNode = memo(ServerFlowNodeComponent);
export default ServerFlowNode;
