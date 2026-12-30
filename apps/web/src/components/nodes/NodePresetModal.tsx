'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group';
import { Radio as BaseRadio } from '@base-ui/react/radio';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { buildSuggestedNodeName } from '@nextpannel/shared';
import type { AxiosError } from 'axios';
import { nodesApi, serversApi } from '@/lib/api';
import StatusTag from '@/components/common/StatusTag';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tooltip } from '@/components/ui/overlays';
import { Accordion, RadioGroup, Segmented } from '@/components/ui/disclosure';
import { Alert } from '@/components/ui/display';
import { cn } from '@/lib/utils';
import type { CreateChainNodeDto, CreateNodeFromPresetDto, Node, NodePreset, Server } from '@/types/api';

type DeployMode = 'direct' | 'chain';
type ChainExitType = 'MANAGED_SERVER' | 'SOCKS5';

function accessStatus(mode: string | undefined) {
  if (mode === 'CDN') return 'CDN_ACCESS';
  if (mode === 'DIRECT') return 'DIRECT_ACCESS';
  return 'ACCESS_UNCONFIRMED';
}

function presetMetrics(preset: NodePreset): { stealth: number; antiBlock: number; latency: number; compat: number } {
  if (preset.accessMode === 'CDN') {
    const isH3 = preset.value.includes('H3');
    return {
      stealth: 4,
      antiBlock: 4,
      latency: isH3 ? 3 : 2,
      compat: isH3 ? 2 : preset.value.includes('XHTTP') ? 3 : 4,
    };
  }
  if (preset.value.includes('REALITY')) return { stealth: 4, antiBlock: 3, latency: 4, compat: 3 };
  if (preset.value.includes('TUIC') || preset.value.includes('HYSTERIA')) {
    return { stealth: 2, antiBlock: 2, latency: 4, compat: 3 };
  }
  if (preset.value.includes('ANYTLS')) return { stealth: 3, antiBlock: 3, latency: 4, compat: 3 };
  return { stealth: 2, antiBlock: 2, latency: 3, compat: 4 };
}

function MeterRow({ label, score }: { label: string; score: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--np-text-muted)]">
      <span>{label}</span>
      <span className="inline-flex items-center gap-[2px]" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className="inline-block h-[4px] w-[7px] rounded-[1px]"
            style={{
              background: step <= score ? 'var(--np-accent)' : 'var(--np-border-default)',
              opacity: step <= score ? 0.78 : 0.7,
            }}
          />
        ))}
      </span>
    </span>
  );
}

function MiniTrafficPath({
  accessMode,
  deployMode,
  ingressTarget,
}: {
  accessMode: string | undefined;
  deployMode: DeployMode;
  ingressTarget: string;
}) {
  const isCdn = accessMode === 'CDN';
  const isDirect = accessMode === 'DIRECT';
  const accent = isCdn ? 'var(--np-status-info)' : isDirect ? 'var(--np-status-warn)' : 'var(--np-status-idle)';

  const nodes = [
    { key: 'client', label: '客户端', tone: 'var(--np-border-strong)' },
    ...(isCdn ? [{ key: 'cdn', label: 'Cloudflare CDN', tone: 'var(--np-status-info)' }] : []),
    { key: 'ingress', label: ingressTarget, tone: accent },
    ...(deployMode === 'chain' ? [{ key: 'exit', label: '出口', tone: 'var(--np-status-online)' }] : []),
  ];

  const width = 440;
  const height = 44;
  const boxW = nodes.length === 4 ? 86 : nodes.length === 3 ? 108 : 120;
  const gap = nodes.length > 1 ? (width - 16 - boxW * nodes.length) / (nodes.length - 1) : 0;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full select-none" fill="none" aria-hidden="true">
      {nodes.map((node, i) => {
        const x = 8 + i * (boxW + gap);
        const nextX = x + boxW + gap;
        return (
          <g key={node.key}>
            {i < nodes.length - 1 && (
              <>
                <line
                  x1={x + boxW}
                  y1={height / 2}
                  x2={nextX - 5}
                  y2={height / 2}
                  stroke={node.key === 'cdn' || (i === 0 && isCdn) ? 'var(--np-status-info)' : accent}
                  strokeWidth="1.5"
                />
                <polygon
                  points={`${nextX - 6},${height / 2 - 3.5} ${nextX - 1},${height / 2} ${nextX - 6},${height / 2 + 3.5}`}
                  fill={node.key === 'cdn' || (i === 0 && isCdn) ? 'var(--np-status-info)' : accent}
                />
              </>
            )}
            <rect
              x={x}
              y={9}
              width={boxW}
              height={26}
              rx={6}
              fill="var(--np-bg-surface-1)"
              stroke={node.tone}
              strokeWidth="1"
            />
            <text
              x={x + boxW / 2}
              y={25.5}
              textAnchor="middle"
              fill="var(--np-text-primary)"
              fontSize="10.5"
              fontFamily="var(--font-sans)"
              fontWeight="500"
            >
              {node.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

interface PresetCardGroupProps {
  presets: NodePreset[];
  value?: string;
  onChange?: (val: string) => void;
}

function PresetCardGroup({ presets, value, onChange }: PresetCardGroupProps) {
  return (
    <div>
      <BaseRadioGroup
        aria-label="协议预设"
        value={value ?? ''}
        onValueChange={(next) => {
          if (typeof next === 'string' && next) onChange?.(next);
        }}
        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
      >
        {presets.map((p) => {
          const metrics = presetMetrics(p);
          const selected = value === p.value;
          return (
            <BaseRadio.Root
              key={p.value}
              value={p.value}
              disabled={p.disabled}
              className={cn(
                'flex flex-col gap-1.5 rounded-[8px] border p-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
                p.disabled
                  ? 'cursor-not-allowed border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]/60 opacity-60'
                  : 'cursor-pointer bg-[var(--np-bg-surface-1)] hover:border-[var(--np-border-strong)]',
                selected && !p.disabled
                  ? 'border-[var(--np-accent)] bg-[var(--np-accent-subtle)]/40'
                  : 'border-[var(--np-border-default)]',
              )}
            >
              <div className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-full border transition-colors',
                    selected ? 'border-[var(--np-accent)]' : 'border-[var(--np-border-strong)]',
                  )}
                >
                  <BaseRadio.Indicator className="block size-2 rounded-full bg-[var(--np-accent)]" />
                </span>
                <span className="min-w-0 flex-1 text-[12.5px] font-medium leading-snug text-[var(--np-text-primary)]">
                  {p.disabled ? `${p.label} · 尚未开放` : p.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1 pl-5">
                <StatusTag status={accessStatus(p.accessMode)} />
                {p.tags?.slice(0, 2).map((tag) => (
                  <span
                    key={tag.text}
                    className="rounded-[4px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-px text-[11px] text-[var(--np-text-secondary)]"
                  >
                    {tag.text}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-x-2.5 gap-y-1 pl-5">
                <MeterRow label="隐蔽" score={metrics.stealth} />
                <MeterRow label="抗阻" score={metrics.antiBlock} />
                <MeterRow label="延迟" score={metrics.latency} />
                <MeterRow label="兼容" score={metrics.compat} />
              </div>
            </BaseRadio.Root>
          );
        })}
      </BaseRadioGroup>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--np-text-muted)]">
        <span>静态协议参考，非实测值</span>
        <span>使用 CF 域名或 TLS 证书，不代表流量经过 CDN。</span>
      </div>
    </div>
  );
}

interface Props {
  open: boolean;
  title?: string;
  onClose: () => void;
  onSuccess: (node: Node) => void;
  defaultServerId?: string;
  defaultDeployMode?: DeployMode;
  defaultEntryServerId?: string;
  defaultExitServerId?: string;
  lockDeployMode?: boolean;
  lockServerId?: boolean;
  lockEntryServerId?: boolean;
}

interface FormErrors {
  serverId?: string;
  entryServerId?: string;
  exitServerId?: string;
  socksUri?: string;
  preset?: string;
  name?: string;
}

export default function NodePresetModal({
  open,
  title = '新增节点',
  onClose,
  onSuccess,
  defaultServerId,
  defaultDeployMode = 'direct',
  defaultEntryServerId,
  defaultExitServerId,
  lockDeployMode = false,
  lockServerId = false,
  lockEntryServerId = false,
}: Props) {
  const queryClient = useQueryClient();

  const [deployMode, setDeployMode] = useState<DeployMode>('direct');
  const [chainExitType, setChainExitType] = useState<ChainExitType>('MANAGED_SERVER');
  const [serverId, setServerId] = useState<string | undefined>(undefined);
  const [entryServerId, setEntryServerId] = useState<string | undefined>(undefined);
  const [exitServerId, setExitServerId] = useState<string | undefined>(undefined);
  const [socksUri, setSocksUri] = useState('');
  const [selectedPreset, setSelectedPreset] = useState<string | undefined>(undefined);
  const [xhttpMode, setXhttpMode] = useState<'packet-up' | 'stream-up'>('packet-up');
  const [name, setName] = useState('');
  const [isNameEdited, setIsNameEdited] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const isXhttpCdn = !!selectedPreset && ['VLESS_XHTTP_TLS', 'VLESS_XHTTP_H3_TLS'].includes(selectedPreset);

  const { data: presets } = useQuery({
    queryKey: ['node-presets'],
    queryFn: () => nodesApi.listPresets().then((r) => r.data),
    staleTime: 30_000,
  });
  const preset = presets?.find((item) => item.value === selectedPreset);
  const accessMode = preset?.accessMode;
  const ingressTarget = deployMode === 'chain' ? '入口服务器' : '服务器';
  const trafficPath = [
    '客户端',
    ...(accessMode === 'CDN' ? ['Cloudflare CDN'] : []),
    ingressTarget,
    ...(deployMode === 'chain' ? ['出口'] : []),
  ].join(' → ');

  const { data: servers } = useQuery({
    queryKey: ['servers'],
    queryFn: () => serversApi.list().then((r) => r.data as Server[]),
    enabled: open,
  });

  const effectiveServerId = deployMode === 'direct' ? serverId : entryServerId;

  const { data: allNodes } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => nodesApi.list().then((r) => r.data),
    enabled: open && !!effectiveServerId,
    staleTime: 2 * 60 * 1000,
  });

  const selectedServer = useMemo(
    () => servers?.find((s) => s.id === effectiveServerId),
    [servers, effectiveServerId],
  );
  const selectedExitServer = useMemo(
    () => (deployMode === 'chain' && chainExitType === 'MANAGED_SERVER'
      ? servers?.find((s) => s.id === exitServerId)
      : undefined),
    [servers, deployMode, chainExitType, exitServerId],
  );

  const computeSuggestedName = useCallback(() => {
    if (!selectedServer) return '';
    return buildSuggestedNodeName({
      server: selectedServer,
      deployMode,
      exitType: deployMode === 'chain' ? chainExitType : null,
      exitServer: selectedExitServer,
      socksUri: deployMode === 'chain' && chainExitType === 'SOCKS5' ? socksUri : undefined,
      preset: selectedPreset,
      existingNames: allNodes?.map((node) => node.name) ?? [],
    });
  }, [selectedServer, deployMode, chainExitType, selectedExitServer, socksUri, selectedPreset, allNodes]);

  useEffect(() => {
    if (!open || isNameEdited || !selectedServer || allNodes === undefined) return;
    const suggested = computeSuggestedName();
    if (suggested) setName(suggested);
  }, [open, isNameEdited, selectedServer, allNodes, computeSuggestedName]);

  const handleRegenerateName = useCallback(() => {
    const suggested = computeSuggestedName();
    if (!suggested) return;
    setIsNameEdited(false);
    setName(suggested);
    setErrors((prev) => ({ ...prev, name: undefined }));
  }, [computeSuggestedName]);

  useEffect(() => {
    if (open) {
      setErrors({});
      setIsNameEdited(false);
      setDeployMode(defaultDeployMode);
      setChainExitType('MANAGED_SERVER');
      setSelectedPreset(undefined);
      setXhttpMode('packet-up');
      setSocksUri('');
      setName('');
      const safeDefaultServerId = typeof defaultServerId === 'string' ? defaultServerId : undefined;
      const safeDefaultEntryServerId = typeof defaultEntryServerId === 'string' ? defaultEntryServerId : undefined;
      const safeDefaultExitServerId = typeof defaultExitServerId === 'string' ? defaultExitServerId : undefined;
      if (defaultDeployMode === 'chain') {
        setServerId(undefined);
        setEntryServerId(safeDefaultEntryServerId);
        setExitServerId(safeDefaultExitServerId);
      } else {
        setServerId(safeDefaultServerId);
        setEntryServerId(undefined);
        setExitServerId(undefined);
      }
    }
  }, [open, defaultDeployMode, defaultServerId, defaultEntryServerId, defaultExitServerId]);

  const handlePresetChange = (val: string) => {
    setSelectedPreset(val);
    if (val !== 'VLESS_XHTTP_TLS') setXhttpMode('packet-up');
    setErrors((prev) => ({ ...prev, preset: undefined }));
  };

  const directMutation = useMutation({
    mutationFn: (values: CreateNodeFromPresetDto) => nodesApi.createFromPreset(values),
    onSuccess: (res) => onSuccess(res.data),
    onError: (err) => {
      const axiosErr = err as AxiosError<{ message: string | string[] }>;
      const msgs = axiosErr.response?.data?.message;
      const text = Array.isArray(msgs) ? msgs[0] : typeof msgs === 'string' ? msgs : '创建失败';
      toast.error(text);
    },
  });

  const chainMutation = useMutation({
    mutationFn: (values: CreateChainNodeDto) => nodesApi.createChainNode(values),
    onSuccess: (res) => onSuccess(res.data),
    onError: (err) => {
      const axiosErr = err as AxiosError<{ message: string | string[] }>;
      const msgs = axiosErr.response?.data?.message;
      const text = Array.isArray(msgs) ? msgs[0] : typeof msgs === 'string' ? msgs : '创建失败';
      toast.error(text);
    },
  });

  const isPending = directMutation.isPending || chainMutation.isPending;
  useEffect(() => {
    if (directMutation.isError || chainMutation.isError) void queryClient.invalidateQueries({ queryKey: ['nodes'] });
  }, [directMutation.isError, chainMutation.isError, queryClient]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const nextErrors: FormErrors = {};
    if (deployMode === 'direct') {
      if (!serverId) nextErrors.serverId = '请选择服务器';
    } else {
      if (!entryServerId) nextErrors.entryServerId = '请选择入口服务器';
      if (chainExitType === 'MANAGED_SERVER') {
        if (!exitServerId) nextErrors.exitServerId = '请选择出口服务器';
      } else if (!socksUri.trim()) {
        nextErrors.socksUri = '请输入 SOCKS5 地址';
      }
    }
    if (!selectedPreset) nextErrors.preset = '请选择协议预设';
    if (!name.trim()) nextErrors.name = '请输入节点名称';
    else if (name.trim().length > 128) nextErrors.name = '节点名称不能超过 128 个字符';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const modePayload = selectedPreset === 'VLESS_XHTTP_TLS' ? { xhttpMode } : {};
    if (deployMode === 'chain') {
      if (chainExitType === 'MANAGED_SERVER' && entryServerId === exitServerId) {
        toast.error('入口和出口不能是同一台服务器');
        return;
      }
      chainMutation.mutate({
        entryServerId: entryServerId!,
        exitType: chainExitType,
        preset: selectedPreset!,
        name: name.trim(),
        ...modePayload,
        ...(chainExitType === 'MANAGED_SERVER' ? { exitServerId } : { socksUri: socksUri.trim() }),
      });
    } else {
      directMutation.mutate({
        serverId: serverId!,
        preset: selectedPreset!,
        name: name.trim(),
        ...modePayload,
      });
    }
  };

  const serverOptions = (servers ?? []).map((s) => ({ value: s.id, label: s.name }));
  const exitServerOptions = (servers ?? [])
    .filter((s) => s.id !== effectiveServerId)
    .map((s) => ({ value: s.id, label: s.name }));

  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      width={620}
      footer={
        <>
          <Button variant="outline" disabled={isPending} onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" loading={isPending} onClick={() => handleSubmit()}>
            确定
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Field label="部署模式" description="单机 / 链式决定服务器拓扑；是否经过 CDN 由协议预设决定。">
          <RadioGroup
            ariaLabel="部署模式"
            value={deployMode}
            onValueChange={(next) => {
              if (lockDeployMode) return;
              setDeployMode(next as DeployMode);
              setIsNameEdited(false);
              setServerId(undefined);
              setEntryServerId(undefined);
              setExitServerId(undefined);
              setSocksUri('');
              setName('');
              setChainExitType('MANAGED_SERVER');
              setErrors({});
            }}
            options={[
              { label: '单机', value: 'direct', disabled: lockDeployMode },
              { label: '链式', value: 'chain', disabled: lockDeployMode },
            ]}
          />
        </Field>

        {deployMode === 'direct' ? (
          <Field label="服务器" htmlFor="preset-server-id" required error={errors.serverId}>
            <Select
              id="preset-server-id"
              ariaLabel="服务器"
              placeholder="选择服务器"
              value={serverId}
              disabled={lockServerId}
              options={serverOptions}
              onValueChange={(val) => {
                setServerId(val);
                setErrors((prev) => ({ ...prev, serverId: undefined }));
              }}
            />
          </Field>
        ) : (
          <>
            <Field
              label="入口服务器"
              htmlFor="preset-entry-server-id"
              required
              description="客户端经所选接入方式连接此服务器"
              error={errors.entryServerId}
            >
              <Select
                id="preset-entry-server-id"
                ariaLabel="入口服务器"
                placeholder="选择入口服务器"
                value={entryServerId}
                disabled={lockEntryServerId}
                options={serverOptions}
                onValueChange={(val) => {
                  setEntryServerId(val);
                  setErrors((prev) => ({ ...prev, entryServerId: undefined }));
                }}
              />
            </Field>

            <Field label="出口类型">
              <Segmented
                ariaLabel="出口类型"
                value={chainExitType}
                onValueChange={(val) => {
                  setChainExitType(val as ChainExitType);
                  setExitServerId(undefined);
                  setSocksUri('');
                  setErrors((prev) => ({ ...prev, exitServerId: undefined, socksUri: undefined }));
                }}
                options={[
                  { label: '托管服务器', value: 'MANAGED_SERVER' },
                  { label: 'SOCKS5 地址', value: 'SOCKS5' },
                ]}
              />
            </Field>

            {chainExitType === 'MANAGED_SERVER' ? (
              <Field
                label="出口服务器"
                htmlFor="preset-exit-server-id"
                required
                description="流量从此服务器出站"
                error={errors.exitServerId}
              >
                <Select
                  id="preset-exit-server-id"
                  ariaLabel="出口服务器"
                  placeholder="选择出口服务器"
                  value={exitServerId}
                  options={exitServerOptions}
                  onValueChange={(val) => {
                    setExitServerId(val);
                    setErrors((prev) => ({ ...prev, exitServerId: undefined }));
                  }}
                />
              </Field>
            ) : (
              <Field label="SOCKS5 地址" htmlFor="preset-socks-uri" required error={errors.socksUri}>
                <PasswordInput
                  id="preset-socks-uri"
                  placeholder="socks://BASE64(username:password)@host:port#name"
                  autoComplete="off"
                  value={socksUri}
                  onChange={(e) => {
                    setSocksUri(e.target.value);
                    setErrors((prev) => ({ ...prev, socksUri: undefined }));
                  }}
                />
              </Field>
            )}
          </>
        )}

        <Field label="协议预设" required error={errors.preset}>
          <PresetCardGroup presets={presets ?? []} value={selectedPreset} onChange={handlePresetChange} />
        </Field>

        {selectedPreset && (
          <div role="status" aria-live="polite" aria-label="预期接入方式">
            {accessMode === 'DIRECT' || accessMode === 'CDN' ? (
              <Alert
                variant={accessMode === 'CDN' ? 'info' : 'warning'}
                title={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>预期接入方式</span>
                    <StatusTag status={accessStatus(accessMode)} />
                  </div>
                }
                description={
                  <div className="mt-1 flex flex-col gap-2">
                    <MiniTrafficPath
                      accessMode={accessMode}
                      deployMode={deployMode}
                      ingressTarget={ingressTarget}
                    />
                    <div className="font-mono text-[12px] text-[var(--np-text-primary)]">{trafficPath}</div>
                    <div>{preset?.description}</div>
                    {accessMode === 'CDN' ? (
                      <>
                        <div>待部署验证：DNS 代理、证书与回源配置完成后才生效；选择预设不代表已受保护。</div>
                        <div>保护范围仅为此入口。源站 IP 是否隐藏，还取决于同一 IP 上是否存在直连节点或 DNS-only 记录。</div>
                      </>
                    ) : (
                      <div>
                        不提供 CDN 保护，{ingressTarget}公网 IP 对客户端可见。需要 CDN 保护时，请选择 VLESS + WS / XHTTP + TLS 预设。
                      </div>
                    )}
                  </div>
                }
              />
            ) : (
              <Alert
                variant="warning"
                title="接入方式待确认"
                description={
                  <div className="mt-1 flex flex-col gap-1.5">
                    <MiniTrafficPath
                      accessMode={undefined}
                      deployMode={deployMode}
                      ingressTarget={ingressTarget}
                    />
                    <div>未收到此预设的接入方式信息，请刷新页面或联系管理员确认；不要将 CF 域名视为 CDN 保护。</div>
                  </div>
                }
              />
            )}
          </div>
        )}

        {selectedPreset === 'VLESS_XHTTP_TLS' && (
          <Field
            label="XHTTP 上传模式"
            htmlFor="preset-xhttp-mode"
            description="HTTP/2；不修改已有节点。stream-up 需在 Cloudflare → 网络中开启 gRPC；API 无法读取该开关，部署时验证真实 CDN 链路，不自动修改区域设置。"
          >
            <Select
              id="preset-xhttp-mode"
              ariaLabel="XHTTP 上传模式"
              value={xhttpMode}
              onValueChange={(val) => setXhttpMode((val ?? 'packet-up') as 'packet-up' | 'stream-up')}
              options={[
                { value: 'packet-up', label: 'packet-up · 兼容默认' },
                { value: 'stream-up', label: 'stream-up · 持续流式上传' },
              ]}
            />
          </Field>
        )}

        {isXhttpCdn && (selectedPreset === 'VLESS_XHTTP_H3_TLS' || xhttpMode === 'stream-up') && (
          <Alert
            variant="warning"
            title={selectedPreset === 'VLESS_XHTTP_H3_TLS' ? 'HTTP/3 · packet-up' : 'HTTP/2 · stream-up'}
            description={selectedPreset === 'VLESS_XHTTP_H3_TLS'
              ? '需开启 CF HTTP/3、客户端支持 XHTTP/H3 且网络允许 UDP/443。仅客户端到 CDN 使用 H3，回源仍为 TLS/H2，不开放源站 UDP。不自动降级；建议保留 H2 / WS 节点。'
              : '需开启 CF gRPC，并允许对应路径通过 WAF。适合持续上传，但不保证比 packet-up 更快；应先对照拨测。'}
          />
        )}

        {isXhttpCdn && (
          <Accordion
            items={[{
              key: 'xhttp-requirements',
              label: 'XHTTP 部署与客户端要求 · 不替换网站或 WS',
              children: (
                <Alert
                  variant="warning"
                  title="独立 CDN 试点，不替换 WS"
                  description="自动检测端口；443 被网站或 WS 占用时，保留原服务，使用空闲回源端口，客户端仍连接 Cloudflare 443。映射回源需有效 CF 域名、Origin Rules 权限、Full (strict) TLS 及 nftables；新模式预检还需 Zone Settings Read 权限。使用新版 Mihomo / OpenClash 或支持该模式的 Shadowrocket，订阅启用 XHTTP 导出；不支持 XHTTP 的客户端继续使用 WS。两地探针也需发布支持对应模式的版本后才能产生优选结果。"
                />
              ),
            }]}
          />
        )}

        <Field
          label="节点名称"
          htmlFor="preset-node-name"
          required
          description="根据地区与协议自动生成，可随时修改"
          error={errors.name}
        >
          <Input
            id="preset-node-name"
            placeholder="选择服务器与协议后自动生成"
            maxLength={128}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setIsNameEdited(true);
              setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            suffix={
              <Tooltip title="按当前地区与协议生成名称">
                <button
                  type="button"
                  aria-label="按规则重新生成节点名称"
                  disabled={!selectedServer}
                  onClick={handleRegenerateName}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[4px] text-[var(--np-text-muted)] transition-colors hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RefreshCw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </Tooltip>
            }
          />
        </Field>
      </form>
    </Dialog>
  );
}
