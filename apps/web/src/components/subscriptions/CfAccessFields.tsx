'use client';

import { useState } from 'react';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import { AlertTriangle, FileWarning, GlobeLock, ServerCrash, ShieldAlert, type LucideIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { subscriptionsApi } from '@/lib/api';
import { cfEndpointReady } from '@/lib/cf-origin';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { MultiSelect, Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/disclosure';
import { Alert } from '@/components/ui/display';
import { useConfirm } from '@/components/ui/confirm';
import type { CfAccessCheckResult, Node } from '@/types/api';

export interface SubscriptionFormValues {
  name: string;
  nodeIds: string[];
  externalNodeIds: string[];
  cfOnly: boolean;
  cfAuto: boolean;
  cfPreferredIps: string[];
}

const FINDINGS: Record<string, { text: string; icon: LucideIcon; severity: 'error' | 'warn' }> = {
  ENTRY_IS_EXIT: {
    text: '入口同时作为出口，出口 IP 可能直接暴露入口源站，需要独立入口/出口。',
    icon: ShieldAlert,
    severity: 'error',
  },
  ENTRY_EXIT_SAME_IP: {
    text: '入口和出口使用相同公网 IP，需要分离。',
    icon: ShieldAlert,
    severity: 'error',
  },
  EXTERNAL_EXIT_UNVERIFIED: {
    text: '外部 SOCKS5 出口尚未核验是否与入口共用 IP。',
    icon: GlobeLock,
    severity: 'warn',
  },
  OTHER_DIRECT_NODE_ON_ENTRY: {
    text: '同一入口 IP 上存在其他直连协议节点，可能泄漏源站地址。',
    icon: ServerCrash,
    severity: 'error',
  },
  DNS_HISTORY_AND_FIREWALL_UNVERIFIED: {
    text: '尚未核验历史 DNS、其他 DNS-only 记录和源站回源防火墙。',
    icon: FileWarning,
    severity: 'warn',
  },
  DEFAULT_DNS_NOT_CF_OR_UNAVAILABLE: {
    text: '默认域名未能解析为纯 CF 地址，默认线路将被省略；无候选则拒绝导出。',
    icon: AlertTriangle,
    severity: 'error',
  },
};

function candidateBarColor(ms: number): string {
  if (ms <= 100) return 'var(--np-status-online)';
  if (ms <= 220) return 'var(--np-status-warn)';
  return 'var(--np-status-error)';
}

export function subscriptionError(error: unknown): string {
  const value = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  const known: Record<string, string> = {
    'CF-only subscriptions require 1-20 managed nodes and no external nodes': '严格 CF-only 仅允许 1–20 个托管 CF 节点，不能包含外部节点。混合订阅请仅开启 CF 自动优选。',
    'CF-only requires managed VLESS+WS/XHTTP+TLS nodes on port 443 with a Cloudflare domain': '严格 CF-only 仅支持面板管理的 VLESS+WS/XHTTP+TLS/443 Cloudflare 节点；其他协议请保留在混合订阅中。',
    'Automatic optimization requires 1-20 compatible managed CF nodes; other nodes may remain': '自动优选需要选中 1–20 个支持的托管 CF 节点；其他协议和外部节点可以保留。',
    'CF node selection is not available': '部分所选节点已删除或不属于当前账号，请刷新后重新选择。',
    'At most 20 managed nodes can have CDN protection': '每条订阅最多保护 20 个 CF 节点，请减少 CF 节点数量。',
  };
  if (typeof value === 'string' && known[value]) return known[value];
  return typeof value === 'string' ? value : Array.isArray(value) ? value.join('; ') : '请求失败，请稍后重试';
}

export default function CfAccessFields({
  form,
  nodes,
  locked,
  protectedIds,
  loading,
}: {
  form: UseFormReturn<SubscriptionFormValues>;
  nodes: Node[];
  locked: boolean;
  protectedIds: string[];
  loading: boolean;
}) {
  const enabled = useWatch({ control: form.control, name: 'cfOnly' }) ?? false;
  const automatic = useWatch({ control: form.control, name: 'cfAuto' }) === true;
  const preferredIps = useWatch({ control: form.control, name: 'cfPreferredIps' }) ?? [];
  const selectedIds = useWatch({ control: form.control, name: 'nodeIds' }) ?? [];
  const externalIds = useWatch({ control: form.control, name: 'externalNodeIds' }) ?? [];

  const [nodeId, setNodeId] = useState<string>();
  const [ip, setIp] = useState('');
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<{ key: string; result: CfAccessCheckResult }>();
  const confirm = useConfirm();

  const eligible = nodes.filter(
    (n) =>
      selectedIds.includes(n.id) &&
      n.protocol === 'VLESS' &&
      ['WS', 'XHTTP'].includes(n.transport ?? '') &&
      n.tls === 'TLS' &&
      cfEndpointReady(n) &&
      n.domain &&
      n.cfDnsRecordId,
  );
  const incompatible = nodes.filter(
    (n) => selectedIds.includes(n.id) && !eligible.some((e) => e.id === n.id),
  );
  const protectedSelected = protectedIds.filter((id) => selectedIds.includes(id));
  const unavailableProtected = incompatible.filter((n) => protectedSelected.includes(n.id));
  const strictErrors = [
    ...(selectedIds.length < 1 || selectedIds.length > 20 ? ['严格 CF-only 需要选择 1–20 个托管 CF 节点。'] : []),
    ...(externalIds.length ? [`严格 CF-only 不能包含 ${externalIds.length} 个外部节点；混合订阅请关闭严格模式。`] : []),
    ...(incompatible.length ? [`不兼容严格 CF-only：${incompatible.map((n) => n.name).join('、')}。`] : []),
  ];
  const selectedNode = eligible.find((n) => n.id === nodeId);
  const checkKey = JSON.stringify([nodeId, selectedNode?.domain, ip, preferredIps, selectedIds]);
  const currentResult = check?.key === checkKey ? check.result : undefined;
  const optimization = useQuery({
    queryKey: ['cf-optimization', nodeId],
    queryFn: () => subscriptionsApi.cfOptimization(nodeId!).then((r) => r.data),
    enabled: automatic && !!selectedNode,
    refetchInterval: 30_000,
  });

  function rollback() {
    void confirm({
      title: '回退上一批候选并暂停该节点自动维护？',
      content: '仅恢复仍符合 CF 限制的有效结果，不更改源站。没有安全恢复点时会拒绝。',
      onConfirm: async () => {
        try {
          await subscriptionsApi.rollbackCfOptimization(nodeId!);
          await optimization.refetch();
        } catch (error) {
          toast.error(subscriptionError(error));
          throw error;
        }
      },
    });
  }

  async function runCheck() {
    if (!selectedNode) return;
    setBusy(true);
    try {
      const result = (await subscriptionsApi.checkCfAccess({ nodeId: selectedNode.id, ...(ip ? { ip } : {}) })).data;
      setCheck({ key: checkKey, result });
    } catch (error) {
      setCheck(undefined);
      toast.error(subscriptionError(error));
    } finally {
      setBusy(false);
    }
  }

  const optData = optimization.data;
  const optRegions = optData?.regions ?? [];
  const optMissing = optData?.missingRegions ?? [];
  const { errors } = form.formState;

  return (
    <div className="flex flex-col gap-3.5">
      <Field error={errors.cfAuto?.message}>
        <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2.5">
          <span className="text-[13px] font-medium text-[var(--np-text-primary)]">
            CF 自动优选（支持混合订阅）
          </span>
          <Controller
            control={form.control}
            name="cfAuto"
            render={({ field }) => (
              <Switch
                ariaLabel="CF 自动优选"
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked);
                  form.clearErrors('cfAuto');
                }}
              />
            )}
          />
        </div>
      </Field>

      <Field error={errors.cfOnly?.message}>
        <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)] px-3 py-2.5">
          <span className="text-[13px] font-medium text-[var(--np-text-primary)]">
            严格 CF-only（整条订阅仅允许 CDN 节点）
          </span>
          <Controller
            control={form.control}
            name="cfOnly"
            render={({ field }) => (
              <Switch
                ariaLabel="严格 CF-only"
                disabled={locked}
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked);
                  if (checked) {
                    form.setValue('cfAuto', true, { shouldValidate: false });
                  } else {
                    form.setValue('cfPreferredIps', [], { shouldValidate: false });
                  }
                  form.clearErrors('cfOnly');
                }}
              />
            )}
          />
        </div>
      </Field>

      {enabled && (
        <>
          <Alert
            variant="warning"
            title="全程 CDN；源站隐藏需独立验收"
            description="仅支持 1–20 个托管 VLESS+WS/XHTTP+TLS 节点，不可混入其他协议或外部节点。XHTTP CDN 需使用试点导出。默认线路也固定为已验证的 CF IP；全部不可用则失败，不回退源站。入口/出口共用 IP 仍可能泄漏源站。"
          />
          {!!strictErrors.length && (
            <Alert variant="error" title="当前选择不符合严格 CF-only" description={strictErrors.join(' ')} />
          )}
        </>
      )}

      {(enabled || automatic || protectedSelected.length > 0) && (
        <>
          {!enabled && (
            <Alert
              variant="info"
              title="混合订阅：仅 CF 节点使用 CDN 优选"
              description={`当前 ${eligible.length} 个兼容 CF 节点，其他 ${selectedIds.length - eligible.length} 个托管节点和 ${externalIds.length} 个外部节点保持原样。CF 节点无安全地址时省略，不回退源站。关闭自动优选后，已保护节点仍使用默认 CDN；请刷新客户端完整订阅。非 CF 节点不具备 CDN 隐藏保证。`}
            />
          )}
          {!!unavailableProtected.length && (
            <Alert
              variant="warning"
              title="部分已保护节点配置发生变化"
              description={`这些节点将停止导出，而不会转为直连：${unavailableProtected.map((n) => n.name).join('、')}。`}
            />
          )}
          {automatic && (
            <Alert
              variant="info"
              title="每个节点一个自动入口，无需手选优选 IP"
              description="Clash/Mihomo、Sing-box/HomeProxy 主选择列表每个托管节点只保留一个自动入口。内部每地区最多 1 个首选 IP，加默认 CDN；相同 IP 合并，缺测时保留通用兜底。地区是测点部署地，不是用户所在地或运营商。请刷新完整订阅；Mihomo 随后每 15 分钟更新候选、每 5 分钟测速。普通 Base64 仅支持精简后的线路列表，其他客户端需启用订阅更新。"
            />
          )}
          {enabled && !automatic && (
            <Field
              label="优选 CF IP（按优先顺序，最多 3 个）"
              htmlFor="cfPreferredIps"
              description="只接受 CF 公网 IPv4/IPv6，不接受域名、端口或 URL。SNI、传输 Host 保留原业务域名。留空仅使用默认 CF 线路。"
              error={errors.cfPreferredIps?.message}
            >
              <Controller
                control={form.control}
                name="cfPreferredIps"
                render={({ field }) => (
                  <MultiSelect
                    id="cfPreferredIps"
                    allowCreate
                    value={field.value ?? []}
                    onValueChange={(next) => {
                      field.onChange(next);
                      form.clearErrors('cfPreferredIps');
                    }}
                    placeholder="输入 IP 后按回车；不自动推荐未经实测的 IP"
                  />
                )}
              />
            </Field>
          )}

          <div className="flex flex-col gap-2.5 rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] p-3.5">
            <span className="text-[13px] font-semibold text-[var(--np-text-primary)]">
              面板侧连通性检查（不代表用户网络速度）
            </span>

            <Select
              ariaLabel="检查 CF 节点"
              placeholder="选择本次要检查的节点"
              value={selectedNode?.id}
              onValueChange={setNodeId}
              options={eligible.map((n) => ({ value: n.id, label: `${n.name} — ${n.domain}` }))}
            />

            {automatic && selectedNode && (
              <>
                {optimization.isError && <Alert variant="error" title={subscriptionError(optimization.error)} />}
                {optData && (
                  <Alert
                    variant="warning"
                    title={
                      optData.paused
                        ? '该节点自动维护已暂停，候选仍受过期限制'
                        : optData.enabled
                          ? '后台自动维护已开启'
                          : '后台自动维护未开启，当前仅使用已有安全候选/默认 CDN'
                    }
                    description={
                      <div className="flex flex-col gap-2.5">
                        <div>
                          缺少新鲜候选的地区：
                          {optMissing
                            .map((key) => optRegions.find((r) => r.key === key)?.label ?? key)
                            .join('、') || '无'}
                          ；机房测点不代表当地所有用户。
                        </div>

                        {optRegions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5" aria-label="地区健康状态">
                            {optRegions.map((r) => {
                              const missing = optMissing.includes(r.key);
                              return (
                                <span
                                  key={r.key}
                                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] px-2 py-0.5 text-[11.5px] text-[var(--np-text-primary)]"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{
                                      background: missing
                                        ? 'var(--np-status-warn)'
                                        : 'var(--np-status-online)',
                                    }}
                                  />
                                  <span>{r.label}</span>
                                </span>
                              );
                            })}
                          </div>
                        )}

                        {optData.budget?.lowBudget && (
                          <div>低预算试点：后台每 8 小时复测两轮，并非每 5 分钟持续更新；客户端仍按原周期检查候选。</div>
                        )}
                        {optData.budget?.monthlyLimit != null && (
                          <div className="tabular-nums">
                            全局每月已用 {optData.budget.used ?? '未知'} / {optData.budget.monthlyLimit} 批，达到上限后暂停探测；不是云账单硬限额。
                          </div>
                        )}
                        {optData.budget?.constrained && (
                          <div>当前额度不足以维持此节点全部地区的持续探查；请评估频率和预算。</div>
                        )}
                        {optData.budget?.error && <div>月度预算配置无效，已停止新探测，请联系管理员。</div>}
                        {(optData.registryError || optData.rangeError) && (
                          <div>测点配置或官方网段同步异常，请联系管理员。</div>
                        )}

                        {optData.profiles.map((p) => {
                          const maxMs = Math.max(200, ...p.candidates.map((c) => c.latency));
                          return (
                            <div
                              key={p.probeId}
                              className="rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] p-2.5 text-[12px]"
                              style={{ overflowWrap: 'anywhere' }}
                            >
                              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                                <span className="font-medium text-[var(--np-text-primary)]">
                                  {p.region} / {p.classification === 'REGIONAL' ? '地区云测点' : '兼容通用测点'}
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--np-text-secondary)]">
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{
                                      background: p.error
                                        ? 'var(--np-status-error)'
                                        : p.stale
                                          ? 'var(--np-status-warn)'
                                          : 'var(--np-status-online)',
                                    }}
                                  />
                                  <span>{p.stale ? '未测或结果陈旧' : '近期实测'}</span>
                                </span>
                              </div>
                              <div className="mb-1.5 font-mono text-[11px] text-[var(--np-text-muted)] tabular-nums">
                                {p.checkedAt ?? '无检测时间'}
                                {p.error && `；${p.error}`}
                              </div>
                              {p.candidates.length > 0 && (
                                <div className="flex flex-col gap-1.5">
                                  {p.candidates.map((c) => {
                                    const widthPct = Math.max(8, Math.min(100, (c.latency / maxMs) * 100));
                                    return (
                                      <div
                                        key={c.ip}
                                        className="grid grid-cols-[minmax(96px,1.2fr)_minmax(72px,1.5fr)_auto] items-center gap-2"
                                      >
                                        <code className="truncate font-mono text-[11.5px] text-[var(--np-text-primary)]">
                                          {c.ip}
                                        </code>
                                        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--np-bg-surface-2)]">
                                          <div
                                            className="h-full rounded-full"
                                            style={{
                                              width: `${widthPct}%`,
                                              background: candidateBarColor(c.latency),
                                            }}
                                            aria-hidden="true"
                                          />
                                        </div>
                                        <span className="whitespace-nowrap font-mono text-[11.5px] text-[var(--np-text-primary)] tabular-nums">
                                          {c.latency} ms{c.failed ? '（复查失败）' : ''}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    }
                  />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={rollback}>
                    回退上一批并暂停
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        await subscriptionsApi.resumeCfOptimization(nodeId!);
                        await optimization.refetch();
                      } catch (error) {
                        toast.error(subscriptionError(error));
                      }
                    }}
                  >
                    恢复自动维护
                  </Button>
                </div>
              </>
            )}

            <Select
              ariaLabel="检查 CF 接入地址"
              value={ip}
              onValueChange={(val) => setIp(val ?? '')}
              options={[
                { value: '', label: '默认 CF 地址（解析并验证后固定）' },
                ...preferredIps.map((value) => ({ value, label: value })),
              ]}
            />
            <div>
              <Button
                onClick={runCheck}
                loading={busy}
                disabled={!selectedNode || (!!ip && !preferredIps.includes(ip))}
              >
                检查所选线路与源站风险
              </Button>
            </div>

            {currentResult && (
              <>
                <Alert
                  variant={currentResult.reachable ? 'success' : 'error'}
                  title={`${currentResult.address ?? '无可用 CF 地址'}：${currentResult.message}`}
                  description={`测点：面板服务器；时间：${currentResult.testedAt}。请在实际使用网络更新订阅后，用 Clash 做高峰/非高峰验证。`}
                />
                <Alert
                  variant="warning"
                  title="源站隐藏：未验收"
                  description={
                    <div className="flex flex-col gap-1.5" role="list" aria-label="源站隐藏风险检查项">
                      {currentResult.audit.findings.map((finding) => {
                        const meta = FINDINGS[finding];
                        const Icon = meta?.icon ?? AlertTriangle;
                        const text = meta?.text ?? finding;
                        const iconColor =
                          meta?.severity === 'error'
                            ? 'var(--np-status-error)'
                            : 'var(--np-status-warn)';
                        return (
                          <div
                            key={finding}
                            role="listitem"
                            className="flex items-start gap-2 rounded-md border border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-1)] px-2.5 py-2 text-[12.5px] leading-snug text-[var(--np-text-primary)]"
                          >
                            <Icon
                              size={14}
                              className="mt-0.5 shrink-0"
                              style={{ color: iconColor }}
                              aria-hidden="true"
                            />
                            <span>{text}</span>
                          </div>
                        );
                      })}
                    </div>
                  }
                />
              </>
            )}
          </div>
        </>
      )}
      {loading && <span className="text-[11.5px] text-[var(--np-text-muted)]">正在加载节点列表…</span>}
    </div>
  );
}
