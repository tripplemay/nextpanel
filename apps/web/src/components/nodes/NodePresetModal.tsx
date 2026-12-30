'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, App, Button, Collapse, Modal, Form, Input, Select, Space, Radio, Segmented, Tooltip } from 'antd';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Radio as BaseRadio } from '@base-ui/react/radio';
import { RefreshCw } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { buildSuggestedNodeName } from '@nextpannel/shared';
import { nodesApi, serversApi } from '@/lib/api';
import StatusTag from '@/components/common/StatusTag';
import { cn } from '@/lib/utils';
import type { CreateChainNodeDto, CreateNodeFromPresetDto, Node, NodePreset, Server } from '@/types/api';
import type { AxiosError } from 'axios';

const { Option } = Select;

type DeployMode = 'direct' | 'chain';
type ChainExitType = 'MANAGED_SERVER' | 'SOCKS5';

function accessStatus(mode: string | undefined) {
  if (mode === 'CDN') return 'CDN_ACCESS';
  if (mode === 'DIRECT') return 'DIRECT_ACCESS';
  return 'ACCESS_UNCONFIRMED';
}

/** 静态协议参考评分（1–4 格），仅供对比，非实测值 */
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

/** 内联 SVG 迷你流量路径图 */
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
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full select-none"
      fill="none"
      aria-hidden="true"
    >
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
      <RadioGroup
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
      </RadioGroup>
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
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const selectedPreset = Form.useWatch('preset', form) as string | undefined;
  const xhttpMode = Form.useWatch('xhttpMode', form) as string | undefined;
  const watchedEntryServerId = Form.useWatch('entryServerId', form) as string | undefined;
  const watchedExitServerId = Form.useWatch('exitServerId', form) as string | undefined;
  const watchedSocksUri = Form.useWatch('socksUri', form) as string | undefined;
  const isXhttpCdn = !!selectedPreset && ['VLESS_XHTTP_TLS', 'VLESS_XHTTP_H3_TLS'].includes(selectedPreset);
  const [deployMode, setDeployMode] = useState<DeployMode>('direct');
  const [chainExitType, setChainExitType] = useState<ChainExitType>('MANAGED_SERVER');
  const [serverId, setServerId] = useState<string | undefined>(undefined);
  const [isNameEdited, setIsNameEdited] = useState(false);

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

  const effectiveServerId = deployMode === 'direct' ? serverId : (watchedEntryServerId ?? serverId);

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
      ? servers?.find((s) => s.id === watchedExitServerId)
      : undefined),
    [servers, deployMode, chainExitType, watchedExitServerId],
  );

  const computeSuggestedName = useCallback(() => {
    if (!selectedServer) return '';
    return buildSuggestedNodeName({
      server: selectedServer,
      deployMode,
      exitType: deployMode === 'chain' ? chainExitType : null,
      exitServer: selectedExitServer,
      socksUri: deployMode === 'chain' && chainExitType === 'SOCKS5' ? watchedSocksUri : undefined,
      preset: selectedPreset,
      existingNames: allNodes?.map((node) => node.name) ?? [],
    });
  }, [selectedServer, deployMode, chainExitType, selectedExitServer, watchedSocksUri, selectedPreset, allNodes]);

  useEffect(() => {
    if (!open || isNameEdited || !selectedServer || allNodes === undefined) return;
    const suggested = computeSuggestedName();
    if (suggested) form.setFieldsValue({ name: suggested });
  }, [open, isNameEdited, selectedServer, allNodes, computeSuggestedName, form]);

  const handleRegenerateName = useCallback(() => {
    const suggested = computeSuggestedName();
    if (!suggested) return;
    setIsNameEdited(false);
    form.setFieldsValue({ name: suggested });
  }, [computeSuggestedName, form]);

  useEffect(() => {
    if (open) {
      form.resetFields();
      setIsNameEdited(false);
      setDeployMode(defaultDeployMode);
      setChainExitType('MANAGED_SERVER');
      const safeDefaultServerId = typeof defaultServerId === 'string' ? defaultServerId : undefined;
      const safeDefaultEntryServerId = typeof defaultEntryServerId === 'string' ? defaultEntryServerId : undefined;
      const safeDefaultExitServerId = typeof defaultExitServerId === 'string' ? defaultExitServerId : undefined;

      if (defaultDeployMode === 'chain') {
        form.setFieldsValue({
          entryServerId: safeDefaultEntryServerId,
          exitServerId: safeDefaultExitServerId,
        });
        setServerId(safeDefaultEntryServerId);
      } else if (safeDefaultServerId) {
        form.setFieldsValue({
          serverId: safeDefaultServerId,
        });
        setServerId(safeDefaultServerId);
      } else {
        setServerId(undefined);
      }
    }
  }, [open, form, defaultDeployMode, defaultServerId, defaultEntryServerId, defaultExitServerId]);

  const directMutation = useMutation({
    mutationFn: (values: CreateNodeFromPresetDto) =>
      nodesApi.createFromPreset(values),
    onSuccess: (res) => {
      onSuccess(res.data);
    },
    onError: (err) => {
      const axiosErr = err as AxiosError<{ message: string | string[] }>;
      const msgs = axiosErr.response?.data?.message;
      const text = Array.isArray(msgs) ? msgs[0] : typeof msgs === 'string' ? msgs : '创建失败';
      message.error(text);
    },
  });

  const chainMutation = useMutation({
    mutationFn: (values: CreateChainNodeDto) =>
      nodesApi.createChainNode(values),
    onSuccess: (res) => {
      onSuccess(res.data);
    },
    onError: (err) => {
      const axiosErr = err as AxiosError<{ message: string | string[] }>;
      const msgs = axiosErr.response?.data?.message;
      const text = Array.isArray(msgs) ? msgs[0] : typeof msgs === 'string' ? msgs : '创建失败';
      message.error(text);
    },
  });

  const isPending = directMutation.isPending || chainMutation.isPending;
  useEffect(() => {
    if (directMutation.isError || chainMutation.isError) void queryClient.invalidateQueries({ queryKey: ['nodes'] });
  }, [directMutation.isError, chainMutation.isError, queryClient]);

  function handleFinish(values: Record<string, unknown>) {
    const mode = values.preset === 'VLESS_XHTTP_TLS'
      ? { xhttpMode: (values.xhttpMode ?? 'packet-up') as 'packet-up' | 'stream-up' } : {};
    if (deployMode === 'chain') {
      const { entryServerId, exitServerId, socksUri, preset: chosenPreset, name } = values as {
        entryServerId: string; exitServerId?: string; socksUri?: string; preset: string; name: string;
      };
      if (chainExitType === 'MANAGED_SERVER' && entryServerId === exitServerId) {
        message.error('入口和出口不能是同一台服务器');
        return;
      }
      chainMutation.mutate({
        entryServerId,
        exitType: chainExitType,
        preset: chosenPreset,
        name,
        ...mode,
        ...(chainExitType === 'MANAGED_SERVER' ? { exitServerId } : { socksUri }),
      });
    } else {
      directMutation.mutate({ serverId: String(values.serverId), preset: String(values.preset), name: String(values.name), ...mode });
    }
  }

  return (
    <Modal
      open={open}
      title={title}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={isPending}
      width={620}
      style={{ maxWidth: '95vw' }}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        onValuesChange={(changed) => {
          if ('serverId' in changed) setServerId(changed.serverId as string | undefined);
          if ('entryServerId' in changed) setServerId(changed.entryServerId as string | undefined);
        }}
      >
        <Form.Item label="部署模式" extra="单机 / 链式决定服务器拓扑；是否经过 CDN 由协议预设决定。">
          <Radio.Group
            value={deployMode}
            disabled={lockDeployMode}
            onChange={(e) => {
              setDeployMode(e.target.value as DeployMode);
              setIsNameEdited(false);
              form.resetFields(['serverId', 'entryServerId', 'exitServerId', 'socksUri', 'name']);
              setChainExitType('MANAGED_SERVER');
              setServerId(undefined);
            }}
            optionType="button"
            buttonStyle="solid"
            options={[
              { label: '单机', value: 'direct' },
              { label: '链式', value: 'chain' },
            ]}
          />
        </Form.Item>

        {deployMode === 'direct' ? (
          <Form.Item name="serverId" label="服务器" rules={[{ required: true, message: '请选择服务器' }]}>
            <Select placeholder="选择服务器" disabled={lockServerId}>
              {servers?.map((s) => <Option key={s.id} value={s.id}>{s.name}</Option>)}
            </Select>
          </Form.Item>
        ) : (
          <>
            <Form.Item
              name="entryServerId"
              label="入口服务器"
              rules={[{ required: true, message: '请选择入口服务器' }]}
              extra="客户端经所选接入方式连接此服务器"
            >
              <Select placeholder="选择入口服务器" disabled={lockEntryServerId}>
                {servers?.map((s) => <Option key={s.id} value={s.id}>{s.name}</Option>)}
              </Select>
            </Form.Item>
            <Form.Item label="出口类型">
              <Segmented
                block
                value={chainExitType}
                onChange={(value) => {
                  setChainExitType(value as ChainExitType);
                  form.resetFields(['exitServerId', 'socksUri']);
                }}
                options={[
                  { label: '托管服务器', value: 'MANAGED_SERVER' },
                  { label: 'SOCKS5 地址', value: 'SOCKS5' },
                ]}
              />
            </Form.Item>
            {chainExitType === 'MANAGED_SERVER' ? (
              <Form.Item
                name="exitServerId"
                label="出口服务器"
                rules={[{ required: true, message: '请选择出口服务器' }]}
                extra="流量从此服务器出站"
              >
                <Select placeholder="选择出口服务器">
                  {servers
                    ?.filter((s) => s.id !== effectiveServerId)
                    .map((s) => <Option key={s.id} value={s.id}>{s.name}</Option>)}
                </Select>
              </Form.Item>
            ) : (
              <Form.Item name="socksUri" label="SOCKS5 地址" rules={[{ required: true, message: '请输入 SOCKS5 地址' }]}>
                <Input.Password
                  placeholder="socks://BASE64(username:password)@host:port#name"
                  autoComplete="off"
                />
              </Form.Item>
            )}
          </>
        )}

        <Form.Item
          name="preset"
          label="协议预设"
          rules={[{ required: true, message: '请选择协议预设' }]}
        >
          <PresetCardGroup presets={presets ?? []} />
        </Form.Item>

        {selectedPreset && (
          <div role="status" aria-live="polite" aria-label="预期接入方式" className="mb-4">
            {accessMode === 'DIRECT' || accessMode === 'CDN' ? (
              <Alert
                type={accessMode === 'CDN' ? 'info' : 'warning'}
                showIcon
                message={
                  <Space size={6} wrap>
                    <span>预期接入方式</span>
                    <StatusTag status={accessStatus(accessMode)} />
                  </Space>
                }
                description={
                  <Space orientation="vertical" size={8} style={{ width: '100%' }}>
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
                      <div>不提供 CDN 保护，{ingressTarget}公网 IP 对客户端可见。需要 CDN 保护时，请选择 VLESS + WS / XHTTP + TLS 预设。</div>
                    )}
                  </Space>
                }
              />
            ) : (
              <Alert
                type="warning"
                showIcon
                message="接入方式待确认"
                description={
                  <Space orientation="vertical" size={6} style={{ width: '100%' }}>
                    <MiniTrafficPath
                      accessMode={undefined}
                      deployMode={deployMode}
                      ingressTarget={ingressTarget}
                    />
                    <div>未收到此预设的接入方式信息，请刷新页面或联系管理员确认；不要将 CF 域名视为 CDN 保护。</div>
                  </Space>
                }
              />
            )}
          </div>
        )}

        {selectedPreset === 'VLESS_XHTTP_TLS' && (
          <Form.Item
            name="xhttpMode"
            label="XHTTP 上传模式"
            initialValue="packet-up"
            preserve={false}
            extra="HTTP/2；不修改已有节点。stream-up 需在 Cloudflare → 网络中开启 gRPC；API 无法读取该开关，部署时验证真实 CDN 链路，不自动修改区域设置。"
          >
            <Select
              options={[
                { value: 'packet-up', label: 'packet-up · 兼容默认' },
                { value: 'stream-up', label: 'stream-up · 持续流式上传' },
              ]}
            />
          </Form.Item>
        )}
        {isXhttpCdn && (selectedPreset === 'VLESS_XHTTP_H3_TLS' || xhttpMode === 'stream-up') && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message={selectedPreset === 'VLESS_XHTTP_H3_TLS' ? 'HTTP/3 · packet-up' : 'HTTP/2 · stream-up'}
            description={selectedPreset === 'VLESS_XHTTP_H3_TLS'
              ? '需开启 CF HTTP/3、客户端支持 XHTTP/H3 且网络允许 UDP/443。仅客户端到 CDN 使用 H3，回源仍为 TLS/H2，不开放源站 UDP。不自动降级；建议保留 H2 / WS 节点。'
              : '需开启 CF gRPC，并允许对应路径通过 WAF。适合持续上传，但不保证比 packet-up 更快；应先对照拨测。'}
          />
        )}
        {isXhttpCdn && (
          <Collapse
            size="small"
            style={{ marginBottom: 16 }}
            items={[{
              key: 'xhttp-requirements',
              label: 'XHTTP 部署与客户端要求 · 不替换网站或 WS',
              children: (
                <Alert
                  type="warning"
                  showIcon
                  message="独立 CDN 试点，不替换 WS"
                  description="自动检测端口；443 被网站或 WS 占用时，保留原服务，使用空闲回源端口，客户端仍连接 Cloudflare 443。映射回源需有效 CF 域名、Origin Rules 权限、Full (strict) TLS 及 nftables；新模式预检还需 Zone Settings Read 权限。使用新版 Mihomo / OpenClash 或支持该模式的 Shadowrocket，订阅启用 XHTTP 导出；不支持 XHTTP 的客户端继续使用 WS。两地探针也需发布支持对应模式的版本后才能产生优选结果。"
                />
              ),
            }]}
          />
        )}

        <Form.Item
          name="name"
          label="节点名称"
          extra="根据地区与协议自动生成，可随时修改"
          rules={[
            { required: true, message: '请输入节点名称' },
            { max: 128, message: '节点名称不能超过 128 个字符' },
          ]}
        >
          <Input
            placeholder="选择服务器与协议后自动生成"
            maxLength={128}
            onChange={() => setIsNameEdited(true)}
            suffix={
              <Tooltip title="按当前地区与协议生成名称">
                <Button
                  type="text"
                  size="small"
                  icon={<RefreshCw className="size-3.5" strokeWidth={1.75} />}
                  aria-label="按规则重新生成节点名称"
                  disabled={!selectedServer}
                  onClick={handleRegenerateName}
                />
              </Tooltip>
            }
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
