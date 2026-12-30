'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Checkbox,
  Empty,
  Input,
  Modal,
  Segmented,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { RefreshCw } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { buildBatchRenamePlan, type BatchRenamePlanItem } from '@nextpannel/shared';
import type { AxiosError } from 'axios';
import type { ColumnType } from 'antd/es/table';
import { nodesApi } from '@/lib/api';
import { useIsMobile } from '@/hooks/useIsMobile';
import { StatusDotLabel } from '@/components/ui/atoms';
import type { Node, Server } from '@/types/api';

type RowState = {
  status: 'idle' | 'running' | 'success' | 'error';
  error?: string;
};

type ViewMode = 'changed' | 'all';

interface Props {
  open: boolean;
  nodes: Node[];
  servers: Server[];
  onClose: () => void;
}

const RULE_TOKENS = [
  { key: 'region', label: '[地区]', hint: '入口地区 / 国旗' },
  { key: 'protocol', label: '[协议]', hint: 'VLESS / TUIC / AnyTLS' },
  { key: 'transport', label: '[传输]', hint: 'WS / XHTTP / CDN' },
  { key: 'exit', label: '[出口]', hint: '链式出口标识' },
];

function apiErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as AxiosError<{ message?: string | string[] }>;
  const msgs = axiosErr.response?.data?.message;
  if (Array.isArray(msgs)) return msgs[0] ?? fallback;
  return typeof msgs === 'string' ? msgs : fallback;
}

/** 字符级前缀/后缀 diff，零依赖，高对比度语义底色 */
function InlineNameDiff({ current, next }: { current: string; next: string }) {
  const trimmedNext = next.trim();
  if (!trimmedNext || trimmedNext === current) return null;

  let prefix = 0;
  const maxPrefix = Math.min(current.length, trimmedNext.length);
  while (prefix < maxPrefix && current[prefix] === trimmedNext[prefix]) {
    prefix++;
  }

  let suffix = 0;
  const maxSuffix = Math.min(current.length - prefix, trimmedNext.length - prefix);
  while (
    suffix < maxSuffix &&
    current[current.length - 1 - suffix] === trimmedNext[trimmedNext.length - 1 - suffix]
  ) {
    suffix++;
  }

  const head = current.slice(0, prefix);
  const removed = current.slice(prefix, current.length - suffix);
  const added = trimmedNext.slice(prefix, trimmedNext.length - suffix);
  const tail = suffix > 0 ? current.slice(current.length - suffix) : '';

  return (
    <div className="mt-1 flex flex-wrap items-center gap-0.5 rounded-[4px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 font-mono text-[11.5px] leading-snug break-all">
      {head && <span className="text-[var(--np-text-muted)]">{head}</span>}
      {removed && (
        <span
          className="rounded-[2px] px-0.5 text-[var(--np-text-primary)] line-through"
          style={{ background: 'var(--np-heat-timeout)' }}
        >
          {removed}
        </span>
      )}
      {added && (
        <span
          className="rounded-[2px] px-0.5 text-[var(--np-text-primary)]"
          style={{ background: 'var(--np-heat-good)' }}
        >
          {added}
        </span>
      )}
      {tail && <span className="text-[var(--np-text-muted)]">{tail}</span>}
    </div>
  );
}

export default function BatchRenameModal({ open, nodes, servers, onClose }: Props) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();

  const [viewMode, setViewMode] = useState<ViewMode>('changed');
  const [plan, setPlan] = useState<BatchRenamePlanItem[]>([]);
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rowStates, setRowStates] = useState<Record<string, RowState>>({});
  const [submitting, setSubmitting] = useState(false);
  const wasOpenRef = useRef(false);

  const buildCurrentPlan = useCallback(() => {
    const serverById = new Map(servers.map((server) => [server.id, server]));
    return buildBatchRenamePlan(
      nodes.map((node) => {
        const entryFallback = serverById.get(node.serverId);
        const exitFallback = node.exitServerId ? serverById.get(node.exitServerId) : undefined;
        const cachedCreds = qc.getQueryData<Record<string, string>>(['node-credentials', node.id]);
        return {
          id: node.id,
          name: node.name,
          createdAt: node.createdAt,
          server: node.server || entryFallback
            ? {
                name: node.server?.name ?? entryFallback?.name,
                region: node.server?.region ?? entryFallback?.region,
                countryCode: node.server?.countryCode ?? entryFallback?.countryCode,
              }
            : undefined,
          exitType: node.exitType,
          exitServer: node.exitServer || exitFallback
            ? {
                name: node.exitServer?.name ?? exitFallback?.name,
                region: node.exitServer?.region ?? exitFallback?.region,
                countryCode: node.exitServer?.countryCode ?? exitFallback?.countryCode,
              }
            : undefined,
          socksExitName: node.socksExitName,
          protocol: node.protocol,
          transport: node.transport,
          tls: node.tls,
          xhttpAlpn: cachedCreds?.xhttpAlpn,
        };
      }),
    );
  }, [nodes, servers, qc]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    const initialPlan = buildCurrentPlan();
    const initialDrafts: Record<string, string> = {};
    for (const item of initialPlan) {
      initialDrafts[item.id] = item.suggestedName;
    }
    setPlan(initialPlan);
    setDraftNames(initialDrafts);
    setSelectedIds(initialPlan.filter((item) => item.changed).map((item) => item.id));
    setRowStates({});
    setViewMode(initialPlan.some((item) => item.changed) ? 'changed' : 'all');
  }, [open, buildCurrentPlan]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);

  const validationErrors = useMemo(() => {
    const effectiveCounts = new Map<string, number>();
    const effectiveNameById = new Map<string, string>();
    for (const item of plan) {
      const value = selectedSet.has(item.id)
        ? (draftNames[item.id] ?? item.suggestedName).trim()
        : item.currentName.trim();
      effectiveNameById.set(item.id, value);
      if (value) {
        effectiveCounts.set(value, (effectiveCounts.get(value) ?? 0) + 1);
      }
    }

    const errors: Record<string, string> = {};
    for (const id of selectedIds) {
      const raw = draftNames[id] ?? '';
      const trimmed = raw.trim();
      if (!trimmed) {
        errors[id] = '名称不能为空';
      } else if (/[\r\n]/.test(raw)) {
        errors[id] = '名称不能包含换行符';
      } else if (trimmed.length > 128) {
        errors[id] = '名称不能超过 128 个字符';
      } else if ((effectiveCounts.get(effectiveNameById.get(id)!) ?? 0) > 1) {
        errors[id] = '与其他节点名称重复';
      }
    }
    return errors;
  }, [plan, selectedIds, selectedSet, draftNames]);

  const changedCount = useMemo(
    () => plan.filter((item) => item.changed).length,
    [plan],
  );
  const effectiveSelectedCount = useMemo(
    () => selectedIds.filter((id) => {
      const item = plan.find((entry) => entry.id === id);
      if (!item) return false;
      return (draftNames[id] ?? '').trim() !== item.currentName.trim();
    }).length,
    [selectedIds, plan, draftNames],
  );
  const hasValidationError = Object.keys(validationErrors).length > 0;

  const visibleItems = useMemo(
    () => (viewMode === 'changed'
      ? plan.filter((item) => item.changed || selectedSet.has(item.id) || (draftNames[item.id] ?? '').trim() !== item.currentName.trim())
      : plan),
    [viewMode, plan, selectedSet, draftNames],
  );

  const handleResetSuggestions = useCallback(() => {
    const nextDrafts: Record<string, string> = {};
    for (const item of plan) {
      nextDrafts[item.id] = item.suggestedName;
    }
    setDraftNames(nextDrafts);
    setSelectedIds(plan.filter((item) => item.changed).map((item) => item.id));
    setRowStates({});
  }, [plan]);

  const handleApply = useCallback(async () => {
    if (hasValidationError || submitting) return;
    const targets = plan
      .filter((item) => selectedSet.has(item.id))
      .map((item) => ({ id: item.id, currentName: item.currentName, targetName: (draftNames[item.id] ?? '').trim() }))
      .filter((item) => item.targetName && item.targetName !== item.currentName.trim());

    if (targets.length === 0) {
      message.info('没有需要更新名称的节点');
      return;
    }

    setSubmitting(true);
    let okCount = 0;
    const failedIds: string[] = [];
    const succeededNames = new Map<string, string>();

    for (const target of targets) {
      setRowStates((prev) => ({ ...prev, [target.id]: { status: 'running' } }));
      try {
        await nodesApi.rename(target.id, target.targetName);
        okCount++;
        succeededNames.set(target.id, target.targetName);
        setRowStates((prev) => ({ ...prev, [target.id]: { status: 'success' } }));
      } catch (err) {
        failedIds.push(target.id);
        setRowStates((prev) => ({
          ...prev,
          [target.id]: { status: 'error', error: apiErrorMessage(err, '重命名失败') },
        }));
      }
    }

    await qc.invalidateQueries({ queryKey: ['nodes'] });
    setSubmitting(false);

    if (failedIds.length === 0) {
      message.success(`已批量重命名 ${okCount} 个节点`);
      onClose();
      return;
    }

    setPlan((prev) => prev.map((item) => {
      const updated = succeededNames.get(item.id);
      return updated
        ? { ...item, currentName: updated, suggestedName: updated, changed: false }
        : item;
    }));
    setSelectedIds(failedIds);
    message.warning(`成功 ${okCount} 个，失败 ${failedIds.length} 个，请检查失败项后重试`);
  }, [hasValidationError, submitting, plan, selectedSet, draftNames, message, qc, onClose]);

  const toggleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked
      ? (prev.includes(id) ? prev : [...prev, id])
      : prev.filter((itemId) => itemId !== id)));
  }, []);

  const renderStatus = useCallback((item: BatchRenamePlanItem) => {
    const state = rowStates[item.id];
    if (state?.status === 'running') return <StatusDotLabel tone="info" label="更新中" pulse pill />;
    if (state?.status === 'success') return <StatusDotLabel tone="online" label="成功" pill />;
    if (state?.status === 'error') {
      return (
        <span title={state.error}>
          <StatusDotLabel tone="error" label="失败" pill />
        </span>
      );
    }
    const isModified = (draftNames[item.id] ?? '').trim() !== item.currentName.trim();
    if (!isModified) return <Tag style={{ margin: 0 }}>无变更</Tag>;
    return selectedSet.has(item.id)
      ? <StatusDotLabel tone="accent" label="待更新" pill />
      : <Tag style={{ margin: 0 }}>已跳过</Tag>;
  }, [rowStates, draftNames, selectedSet]);

  const columns: ColumnType<BatchRenamePlanItem>[] = useMemo(() => [
    {
      title: '当前名称',
      dataIndex: 'currentName',
      width: '32%',
      render: (_: unknown, item: BatchRenamePlanItem) => {
        const node = nodeById.get(item.id);
        return (
          <div className="min-w-0">
            <Typography.Text ellipsis={{ tooltip: item.currentName }} style={{ display: 'block' }}>
              {item.currentName}
            </Typography.Text>
            {node && (
              <span className="font-mono text-[11.5px] text-[var(--np-text-muted)]">
                {[node.protocol, node.transport, node.tls !== 'NONE' ? node.tls : null].filter(Boolean).join(' · ')}
              </span>
            )}
          </div>
        );
      },
    },
    {
      title: '建议新名称（可编辑）',
      key: 'newName',
      render: (_: unknown, item: BatchRenamePlanItem) => {
        const err = validationErrors[item.id];
        const rowErr = rowStates[item.id]?.error;
        const draft = draftNames[item.id] ?? '';
        return (
          <div>
            <Input
              size="small"
              maxLength={128}
              disabled={submitting || !selectedSet.has(item.id)}
              status={err || rowErr ? 'error' : undefined}
              value={draft}
              aria-label={`${item.currentName} 的新名称`}
              onChange={(e) => {
                const value = e.target.value;
                setDraftNames((prev) => ({ ...prev, [item.id]: value }));
                setRowStates((prev) => (prev[item.id]?.status === 'error'
                  ? { ...prev, [item.id]: { status: 'idle' } }
                  : prev));
              }}
            />
            {selectedSet.has(item.id) && (
              <InlineNameDiff current={item.currentName} next={draft} />
            )}
            {(err || rowErr) && (
              <Typography.Text type="danger" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
                {err ?? rowErr}
              </Typography.Text>
            )}
          </div>
        );
      },
    },
    {
      title: '状态',
      key: 'status',
      width: 100,
      align: 'center',
      render: (_: unknown, item: BatchRenamePlanItem) => renderStatus(item),
    },
  ], [nodeById, validationErrors, rowStates, submitting, selectedSet, draftNames, renderStatus]);

  return (
    <Modal
      open={open}
      destroyOnHidden
      title="批量按规则重命名"
      width={840}
      style={{ maxWidth: '95vw' }}
      onCancel={onClose}
      onOk={() => void handleApply()}
      okText={effectiveSelectedCount > 0 ? `确认重命名 (${effectiveSelectedCount})` : '确认重命名'}
      cancelText="取消"
      confirmLoading={submitting}
      cancelButtonProps={{ disabled: submitting }}
      closable={!submitting}
      mask={{ closable: !submitting }}
      okButtonProps={{ disabled: submitting || hasValidationError || effectiveSelectedCount === 0 }}
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <Alert
          type="info"
          showIcon
          message="仅更新数据库中的节点名称，不触发重新部署或断连"
          description="已符合规则的节点默认保持不变，避免无意义改动。VLESS + XHTTP + TLS 节点在未缓存 ALPN 时保守标注为 VLESS-XHTTP-CDN，可在下方直接修改补充 H2 / H3。启用 CF 自动优选的 Mihomo 客户端会在刷新主订阅前暂保留旧策略组名，不影响连通。"
        />

        {/* Token-structured naming preview */}
        <div className="flex flex-wrap items-center gap-2 rounded-[6px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2 text-[12px]">
          <span className="shrink-0 font-medium text-[var(--np-text-secondary)]">命名模板</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {RULE_TOKENS.map((tok, i) => (
              <span key={tok.key} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-[var(--np-text-muted)]" aria-hidden="true">-</span>}
                <span
                  title={tok.hint}
                  className="rounded-[4px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] px-1.5 py-0.5 font-mono text-[11.5px] font-medium text-[var(--np-text-primary)]"
                >
                  {tok.label}
                </span>
              </span>
            ))}
          </div>
          <span className="ml-auto text-[11.5px] text-[var(--np-text-muted)]">
            实时显示字符级增删对比
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented
            value={viewMode}
            onChange={(val) => setViewMode(val as ViewMode)}
            options={[
              { label: `仅待变更 (${changedCount})`, value: 'changed' },
              { label: `全部节点 (${plan.length})`, value: 'all' },
            ]}
          />
          <Space size={8}>
            <span className="text-[12px] text-[var(--np-text-muted)] tabular-nums">
              已选 {effectiveSelectedCount} 个待更新
            </span>
            <Button
              size="small"
              icon={<RefreshCw className="size-3.5" strokeWidth={1.75} />}
              disabled={submitting}
              onClick={handleResetSuggestions}
            >
              恢复默认建议
            </Button>
          </Space>
        </div>

        {visibleItems.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="所有节点名称已符合当前规则，无需调整"
            style={{ padding: '24px 0' }}
          />
        ) : isMobile ? (
          <div className="flex max-h-[420px] flex-col gap-2 overflow-y-auto">
            {visibleItems.map((item) => {
              const err = validationErrors[item.id];
              const rowErr = rowStates[item.id]?.error;
              const checked = selectedSet.has(item.id);
              const draft = draftNames[item.id] ?? '';
              return (
                <div
                  key={item.id}
                  className="rounded-[6px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-2.5"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <Checkbox
                      checked={checked}
                      disabled={submitting}
                      onChange={(e) => toggleSelect(item.id, e.target.checked)}
                    >
                      <Typography.Text ellipsis style={{ maxWidth: 180 }}>{item.currentName}</Typography.Text>
                    </Checkbox>
                    {renderStatus(item)}
                  </div>
                  <Input
                    size="small"
                    maxLength={128}
                    disabled={submitting || !checked}
                    status={err || rowErr ? 'error' : undefined}
                    value={draft}
                    aria-label={`${item.currentName} 的新名称`}
                    onChange={(e) => {
                      const value = e.target.value;
                      setDraftNames((prev) => ({ ...prev, [item.id]: value }));
                    }}
                  />
                  {checked && <InlineNameDiff current={item.currentName} next={draft} />}
                  {(err || rowErr) && (
                    <Typography.Text type="danger" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
                      {err ?? rowErr}
                    </Typography.Text>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <Table
            rowKey="id"
            size="middle"
            dataSource={visibleItems}
            columns={columns}
            pagination={false}
            scroll={{ x: 'max-content', y: 400 }}
            rowSelection={{
              selectedRowKeys: selectedIds,
              onChange: (keys) => setSelectedIds(keys.map(String)),
              getCheckboxProps: () => ({ disabled: submitting }),
            }}
          />
        )}
      </Space>
    </Modal>
  );
}
