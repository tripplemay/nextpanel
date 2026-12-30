'use client';

import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react';
import type { ChainTopologyEdge } from './types';
import styles from './Topology.module.css';

function edgeStroke(
  status: NonNullable<ChainTopologyEdge['data']>['edgeStatus'],
  active: boolean,
): string {
  if (status === 'error') return 'var(--np-status-error)';
  if (status === 'idle') return 'var(--np-status-idle)';
  if (active) return 'var(--np-accent)';
  if (status === 'warn') return 'var(--np-status-warn)';
  return 'var(--np-status-online)';
}

function MultiChainEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<ChainTopologyEdge>) {
  const chainNodes = data?.chainNodes ?? [];
  const status = data?.edgeStatus ?? 'online';
  const highlighted = Boolean(data?.highlighted);
  const dimmed = Boolean(data?.dimmed);
  const minLatency = data?.minLatency ?? null;
  const active = Boolean(selected || highlighted);

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const stroke = edgeStroke(status, active);
  const strokeWidth = active ? 2.5 : 1.75;
  const opacity = dimmed ? 0.25 : status === 'idle' ? 0.55 : active ? 1 : 0.85;
  const dashClass = active ? styles.edgeDashAnimated : undefined;
  const staticDash = !active && status === 'error' ? '5 4' : undefined;

  const pillText =
    minLatency != null
      ? `${chainNodes.length} 条 · ${Math.round(minLatency)}ms`
      : `${chainNodes.length} 条`;

  return (
    <>
      <path d={edgePath} className={styles.edgeHitArea} />
      <BaseEdge
        id={id}
        path={edgePath}
        className={dashClass}
        style={{
          stroke,
          strokeWidth,
          opacity,
          strokeDasharray: staticDash,
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={[
            styles.edgeLabel,
            active ? styles.edgeLabelSelected : '',
            dimmed ? styles.edgeLabelDimmed : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)` }}
        >
          {pillText}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const MultiChainEdge = memo(MultiChainEdgeComponent);
export default MultiChainEdge;
