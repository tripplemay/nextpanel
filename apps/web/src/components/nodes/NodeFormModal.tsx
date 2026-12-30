'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useMutation, useQuery } from '@tanstack/react-query';
import { buildSuggestedNodeName } from '@nextpannel/shared';
import type { AxiosError } from 'axios';
import { nodesApi, serversApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, NumberInput, PasswordInput } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/disclosure';
import { Tooltip } from '@/components/ui/overlays';
import { Alert, Divider } from '@/components/ui/display';
import type { Server } from '@/types/api';

const IMPL_MAP: Record<string, string> = { SHADOWSOCKS: 'SS_LIBEV' };

const IMPL_OPTIONS: Record<string, string[]> = {
  VMESS: ['XRAY', 'V2RAY', 'SING_BOX'],
  VLESS: ['XRAY', 'SING_BOX'],
  TROJAN: ['XRAY', 'SING_BOX'],
  SHADOWSOCKS: ['SS_LIBEV', 'SING_BOX'],
  SOCKS5: ['XRAY', 'SING_BOX'],
  HTTP: ['XRAY', 'SING_BOX'],
};

const ALL_IMPLS = ['XRAY', 'V2RAY', 'SING_BOX', 'SS_LIBEV'];

const SS_METHODS = [
  'aes-128-gcm',
  'aes-256-gcm',
  'chacha20-ietf-poly1305',
  'xchacha20-ietf-poly1305',
  '2022-blake3-aes-128-gcm',
  '2022-blake3-aes-256-gcm',
];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function randomPassword(length = 20): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes).map((b) => chars[b % chars.length]).join('');
}

interface Props {
  open: boolean;
  initialValues: Record<string, unknown> | null;
  onClose: () => void;
  onSuccess: () => void;
}

interface FormErrors {
  serverId?: string;
  name?: string;
  protocol?: string;
  listenPort?: string;
  domain?: string;
  uuid?: string;
  password?: string;
}

export default function NodeFormModal({ open, initialValues, onClose, onSuccess }: Props) {
  const isEdit = !!initialValues?.id;
  const isCfXhttpEdit =
    isEdit &&
    initialValues?.protocol === 'VLESS' &&
    initialValues?.transport === 'XHTTP' &&
    initialValues?.tls === 'TLS';

  const [serverId, setServerId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [protocol, setProtocol] = useState<string | undefined>(undefined);
  const [implementation, setImplementation] = useState<string | undefined>('XRAY');
  const [transport, setTransport] = useState<string | undefined>('TCP');
  const [tls, setTls] = useState<string>('NONE');
  const [listenPort, setListenPort] = useState<number | null>(null);
  const [domain, setDomain] = useState('');
  const [uuid, setUuid] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [method, setMethod] = useState<string | undefined>(undefined);
  const [xhttpMode, setXhttpMode] = useState<'packet-up' | 'stream-up'>('packet-up');
  const [isNameEdited, setIsNameEdited] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const showUuid = ['VMESS', 'VLESS'].includes(protocol ?? '');
  const showPassword = ['TROJAN', 'SHADOWSOCKS', 'SOCKS5', 'HTTP'].includes(protocol ?? '');
  const showUsername = ['SOCKS5', 'HTTP'].includes(protocol ?? '');
  const showMethod = protocol === 'SHADOWSOCKS';
  const isReality = tls === 'REALITY';
  const showCreds = showUuid || showUsername || showPassword;
  const passwordRequired = ['TROJAN', 'SHADOWSOCKS'].includes(protocol ?? '');

  const realityAllowed = protocol === 'VLESS';
  const tlsOptions = realityAllowed ? ['NONE', 'TLS', 'REALITY'] : ['NONE', 'TLS'];
  const implOptions = protocol ? (IMPL_OPTIONS[protocol] ?? ALL_IMPLS) : ALL_IMPLS;
  const domainLabel = isReality ? '伪装域名（SNI）' : '域名';

  const { data: servers } = useQuery({
    queryKey: ['servers'],
    queryFn: () => serversApi.list().then((r) => r.data as Server[]),
    enabled: open,
  });

  const { data: allNodes } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => nodesApi.list().then((r) => r.data),
    enabled: open && !isEdit && !!serverId,
    staleTime: 2 * 60 * 1000,
  });

  const { data: serverNodes } = useQuery({
    queryKey: ['nodes', serverId],
    queryFn: () => nodesApi.list(serverId).then((r) => r.data),
    enabled: open && !!serverId,
  });

  const usedPorts = new Set(serverNodes?.map((n) => n.listenPort) ?? []);
  const isCurrentPort = isEdit && listenPort === initialValues?.listenPort;
  const portWarning =
    listenPort != null && usedPorts.has(listenPort) && !isCurrentPort
      ? '该端口已被同服务器其他节点占用'
      : undefined;

  const { data: credentials, isFetching: credentialsLoading, isError: credentialsError } = useQuery({
    queryKey: ['node-credentials', initialValues?.id],
    queryFn: () => nodesApi.credentials(initialValues!.id as string).then((r) => r.data),
    enabled: open && isEdit && !!initialValues?.id,
  });

  useEffect(() => {
    if (!open) {
      setServerId(undefined);
      return;
    }
    setErrors({});
    setIsNameEdited(false);
    setServerId((initialValues?.serverId as string | undefined) ?? undefined);
    setName(String(initialValues?.name ?? ''));
    setEnabled(initialValues?.enabled !== undefined ? Boolean(initialValues.enabled) : true);
    setProtocol((initialValues?.protocol as string | undefined) ?? undefined);
    setImplementation((initialValues?.implementation as string | undefined) ?? 'XRAY');
    setTransport((initialValues?.transport as string | undefined) ?? 'TCP');
    setTls((initialValues?.tls as string | undefined) ?? 'NONE');
    setListenPort(typeof initialValues?.listenPort === 'number' ? initialValues.listenPort : null);
    setDomain(String(initialValues?.domain ?? ''));
    setUuid('');
    setUsername('');
    setPassword('');
    setMethod(undefined);
    setXhttpMode('packet-up');
  }, [open, initialValues]);

  useEffect(() => {
    if (!credentials || !open) return;
    setUuid(credentials.uuid ?? '');
    setPassword(credentials.password ?? '');
    setMethod(credentials.method ?? undefined);
    setUsername(credentials.username ?? '');
    setXhttpMode((credentials.xhttpMode as 'packet-up' | 'stream-up') ?? 'packet-up');
  }, [credentials, open]);

  const selectedServer = servers?.find((s) => s.id === serverId);

  const computeSuggestedName = useCallback(() => {
    if (!selectedServer) return '';
    return buildSuggestedNodeName({
      server: selectedServer,
      protocol,
      transport,
      tls,
      existingNames: (allNodes ?? serverNodes ?? []).map((node) => node.name),
    });
  }, [selectedServer, protocol, transport, tls, allNodes, serverNodes]);

  useEffect(() => {
    if (!open || isEdit || isNameEdited || !selectedServer || (allNodes === undefined && serverNodes === undefined)) {
      return;
    }
    const suggested = computeSuggestedName();
    if (suggested) setName(suggested);
  }, [open, isEdit, isNameEdited, selectedServer, allNodes, serverNodes, computeSuggestedName]);

  const handleRegenerateName = useCallback(() => {
    const suggested = computeSuggestedName();
    if (!suggested) return;
    setIsNameEdited(false);
    setName(suggested);
  }, [computeSuggestedName]);

  const handleProtocolChange = (val: string | undefined) => {
    setProtocol(val);
    setErrors((prev) => ({ ...prev, protocol: undefined }));
    if (!val) return;
    const valid = IMPL_OPTIONS[val] ?? ALL_IMPLS;
    const preferred = IMPL_MAP[val] ?? 'XRAY';
    setImplementation(valid.includes(preferred) ? preferred : valid[0]);
    if (val !== 'VLESS' && tls === 'REALITY') setTls('NONE');
  };

  const handleTlsChange = (val: string | undefined) => {
    const next = val ?? 'NONE';
    setTls(next);
    if (next === 'REALITY') {
      if (transport !== 'TCP') setTransport('TCP');
      if (!domain) setDomain('www.google.com');
    }
  };

  const generatePort = () => {
    const MIN = 10000;
    const MAX = 60000;
    let port: number;
    let attempts = 0;
    do {
      port = Math.floor(Math.random() * (MAX - MIN + 1)) + MIN;
      attempts++;
    } while (usedPorts.has(port) && attempts < 200);
    setListenPort(port);
    setErrors((prev) => ({ ...prev, listenPort: undefined }));
  };

  const mutation = useMutation({
    mutationFn: () => {
      if (isCfXhttpEdit) {
        return nodesApi.update(initialValues!.id as string, {
          name: name.trim(),
          enabled,
          ...(xhttpMode !== (credentials?.xhttpMode ?? 'packet-up') ? { xhttpMode } : {}),
        });
      }
      const creds: Record<string, string> = {};
      if (uuid) creds.uuid = uuid;
      if (password) creds.password = password;
      if (method) creds.method = method;
      if (username) creds.username = username;
      const payload = {
        serverId: serverId!,
        name: name.trim(),
        enabled,
        protocol: protocol!,
        implementation,
        transport,
        tls,
        listenPort: listenPort!,
        domain: domain || undefined,
        credentials: creds,
      };
      return isEdit
        ? nodesApi.update(initialValues!.id as string, payload)
        : nodesApi.create(payload);
    },
    onSuccess: () => {
      toast.success(isEdit ? '节点已更新' : '节点已创建');
      onSuccess();
    },
    onError: (err) => {
      const axiosErr = err as AxiosError<{ message: string | string[] }>;
      const msgs = axiosErr.response?.data?.message;
      const text = Array.isArray(msgs) ? msgs[0] : typeof msgs === 'string' ? msgs : '操作失败';
      toast.error(text);
    },
  });

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const nextErrors: FormErrors = {};
    if (isCfXhttpEdit) {
      if (!name.trim()) nextErrors.name = '请输入节点名称';
      setErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) return;
      mutation.mutate();
      return;
    }

    if (!serverId) nextErrors.serverId = '请选择服务器';
    if (!name.trim()) nextErrors.name = '请输入节点名称';
    else if (name.trim().length > 128) nextErrors.name = '节点名称不能超过 128 个字符';
    if (!protocol) nextErrors.protocol = '请选择协议';
    if (listenPort == null || listenPort < 1 || listenPort > 65535) nextErrors.listenPort = '请输入监听端口';
    if (isReality && !domain.trim()) nextErrors.domain = '请输入伪装域名';
    if (showUuid && uuid && !UUID_PATTERN.test(uuid)) {
      nextErrors.uuid = 'UUID 格式不正确（xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx）';
    }
    if (showPassword && passwordRequired && !password) {
      nextErrors.password = '请输入密码';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    mutation.mutate();
  };

  if (isCfXhttpEdit) {
    const h3 = credentials?.xhttpAlpn === 'h3';
    const xhttpOptions = [
      { value: 'packet-up', label: 'packet-up · 兼容默认' },
      ...(!h3 ? [{ value: 'stream-up', label: 'stream-up · 持续流式上传' }] : []),
    ];
    return (
      <Dialog
        open={open}
        title="编辑 CDN XHTTP 节点"
        onClose={onClose}
        width={580}
        footer={
          <>
            <Button variant="outline" disabled={mutation.isPending} onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={mutation.isPending}
              disabled={!credentials || credentialsLoading || credentialsError}
              onClick={() => handleSubmit()}
            >
              确定
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Alert
            variant={credentialsError ? 'error' : 'info'}
            title={credentialsError ? '无法读取当前模式，请重新打开后重试' : `${h3 ? 'HTTP/3' : 'HTTP/2'} · CDN 接入`}
            description="仅修改名称、启用状态和支持的上传模式；域名、UUID、路径及端口保持不变，不回退源站直连。"
          />
          <Field label="节点名称" htmlFor="xhttp-edit-name" required error={errors.name}>
            <Input
              id="xhttp-edit-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => ({ ...prev, name: undefined }));
              }}
            />
          </Field>
          <Field label="启用" htmlFor="xhttp-edit-enabled">
            <Switch id="xhttp-edit-enabled" checked={enabled} onCheckedChange={setEnabled} ariaLabel="启用" />
          </Field>
          <Field label="XHTTP 上传模式" htmlFor="xhttp-edit-mode" required>
            <Select
              id="xhttp-edit-mode"
              ariaLabel="XHTTP 上传模式"
              value={xhttpMode}
              disabled={h3 || credentialsLoading || credentialsError}
              options={xhttpOptions}
              onValueChange={(val) => setXhttpMode((val ?? 'packet-up') as 'packet-up' | 'stream-up')}
            />
          </Field>
          <Alert
            variant="warning"
            title="保存会重新部署此节点，可能短暂重连"
            description={h3
              ? 'H3 预设固定使用 packet-up；需要 H2 时保留或新建独立 H2 节点。'
              : '切换模式后必须更新客户端订阅；stream-up 需在 Cloudflare → 网络中开启 gRPC，API 无法读取该开关。部署时验证真实 CDN 链路，失败回滚；要恢复旧模式，请改回 packet-up 并再次更新订阅。'}
          />
        </form>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      title={isEdit ? '编辑节点' : '新增节点'}
      onClose={onClose}
      width={580}
      footer={
        <>
          <Button variant="outline" disabled={mutation.isPending} onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={() => handleSubmit()}>
            确定
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
        <div className="flex items-center gap-2 pt-1 text-[12px] font-medium text-[var(--np-text-muted)]">
          <span className="shrink-0">基础信息</span>
          <Divider className="flex-1" />
        </div>

        <Field label="服务器" htmlFor="node-form-server" required error={errors.serverId}>
          <Select
            id="node-form-server"
            ariaLabel="服务器"
            placeholder="选择服务器"
            value={serverId}
            options={(servers ?? []).map((s) => ({ value: s.id, label: s.name }))}
            onValueChange={(val) => {
              setServerId(val);
              setErrors((prev) => ({ ...prev, serverId: undefined }));
            }}
          />
        </Field>

        <Field label="节点名称" htmlFor="node-form-name" required error={errors.name}>
          <Input
            id="node-form-name"
            maxLength={128}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!isEdit) setIsNameEdited(true);
              setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            suffix={!isEdit ? (
              <Tooltip title="按当前地区与协议生成名称">
                <button
                  type="button"
                  aria-label="按规则重新生成节点名称"
                  disabled={!selectedServer}
                  onClick={handleRegenerateName}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[4px] text-[var(--np-text-muted)] hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RefreshCw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </Tooltip>
            ) : undefined}
          />
        </Field>

        <Field label="启用" htmlFor="node-form-enabled">
          <Switch id="node-form-enabled" checked={enabled} onCheckedChange={setEnabled} ariaLabel="启用" />
        </Field>

        <div className="flex items-center gap-2 pt-1 text-[12px] font-medium text-[var(--np-text-muted)]">
          <span className="shrink-0">协议配置</span>
          <Divider className="flex-1" />
        </div>

        <Field label="协议" htmlFor="node-form-protocol" required error={errors.protocol}>
          <Select
            id="node-form-protocol"
            ariaLabel="协议"
            placeholder="选择协议"
            value={protocol}
            options={['VMESS', 'VLESS', 'TROJAN', 'SHADOWSOCKS', 'SOCKS5', 'HTTP'].map((p) => ({
              value: p,
              label: p,
            }))}
            onValueChange={handleProtocolChange}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="实现" htmlFor="node-form-impl">
            <Select
              id="node-form-impl"
              allowClear
              value={implementation}
              options={implOptions.map((i) => ({ value: i, label: i }))}
              onValueChange={setImplementation}
            />
          </Field>
          <Field label="传输" htmlFor="node-form-transport">
            <Select
              id="node-form-transport"
              allowClear
              value={transport}
              options={['TCP', 'WS', 'GRPC'].map((t) => ({ value: t, label: t }))}
              onValueChange={setTransport}
            />
          </Field>
          <Field label="TLS" htmlFor="node-form-tls">
            <Select
              id="node-form-tls"
              value={tls}
              options={tlsOptions.map((t) => ({ value: t, label: t }))}
              onValueChange={handleTlsChange}
            />
          </Field>
        </div>

        <Field
          label="监听端口"
          htmlFor="node-form-port"
          required
          error={errors.listenPort}
          extra={portWarning && !errors.listenPort ? (
            <span className="text-[12px] text-[var(--np-status-warn)]">{portWarning}</span>
          ) : undefined}
        >
          <div className="flex items-center gap-2">
            <NumberInput
              id="node-form-port"
              min={1}
              max={65535}
              value={listenPort}
              onValueChange={(val) => {
                setListenPort(val);
                setErrors((prev) => ({ ...prev, listenPort: undefined }));
              }}
              className="flex-1"
            />
            <Button onClick={generatePort}>生成</Button>
          </div>
        </Field>

        <Field label={domainLabel} htmlFor="node-form-domain" required={isReality} error={errors.domain}>
          <Input
            id="node-form-domain"
            placeholder={isReality ? 'www.google.com' : '可选'}
            value={domain}
            onChange={(e) => {
              setDomain(e.target.value);
              setErrors((prev) => ({ ...prev, domain: undefined }));
            }}
          />
        </Field>

        {isEdit && isReality && credentials?.realityPublicKey && (
          <Field label="REALITY 公钥（客户端填此值）" htmlFor="node-form-reality-pk">
            <div className="flex items-center gap-2">
              <Input id="node-form-reality-pk" value={credentials.realityPublicKey} readOnly className="flex-1 font-mono text-[12px]" />
              <Button onClick={() => void navigator.clipboard.writeText(credentials.realityPublicKey!)}>
                复制
              </Button>
            </div>
          </Field>
        )}

        {showCreds && (
          <div className="flex items-center gap-2 pt-1 text-[12px] font-medium text-[var(--np-text-muted)]">
            <span className="shrink-0">凭证信息</span>
            <Divider className="flex-1" />
          </div>
        )}

        {showUuid && (
          <Field label="UUID" htmlFor="node-form-uuid" error={errors.uuid}>
            <div className="flex items-center gap-2">
              <Input
                id="node-form-uuid"
                placeholder="留空自动生成"
                value={uuid}
                onChange={(e) => {
                  setUuid(e.target.value);
                  setErrors((prev) => ({ ...prev, uuid: undefined }));
                }}
                className="flex-1 font-mono text-[12px]"
              />
              <Button onClick={() => { setUuid(crypto.randomUUID()); setErrors((prev) => ({ ...prev, uuid: undefined })); }}>
                生成
              </Button>
            </div>
          </Field>
        )}

        {showUsername && (
          <Field label="用户名" htmlFor="node-form-username">
            <Input id="node-form-username" placeholder="可选" value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
        )}

        {showPassword && (
          <Field label="密码" htmlFor="node-form-password" required={passwordRequired} error={errors.password}>
            <div className="flex items-center gap-2">
              <PasswordInput
                id="node-form-password"
                placeholder={passwordRequired ? '' : '可选'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                className="flex-1"
              />
              <Button onClick={() => { setPassword(randomPassword()); setErrors((prev) => ({ ...prev, password: undefined })); }}>
                生成
              </Button>
            </div>
          </Field>
        )}

        {showMethod && (
          <Field label="加密方式" htmlFor="node-form-method">
            <Select
              id="node-form-method"
              placeholder="选择加密方式"
              value={method}
              options={SS_METHODS.map((m) => ({ label: m, value: m }))}
              onValueChange={setMethod}
            />
          </Field>
        )}
      </form>
    </Dialog>
  );
}
