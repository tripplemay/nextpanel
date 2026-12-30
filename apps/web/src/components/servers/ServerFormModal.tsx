'use client';

import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { serversApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, NumberInput, Textarea } from '@/components/ui/input';
import { MultiSelect, Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/display';
import type { CreateServerDto, UpdateServerDto, Server } from '@/types/api';

interface GeoResult {
  country_name?: string;
  country_code?: string;
  city?: string;
  org?: string;
}

async function fetchGeoIp(ip: string): Promise<GeoResult | null> {
  try {
    const res = await fetch(`https://ipapi.co/${ip}/json/`);
    if (!res.ok) return null;
    return (await res.json()) as GeoResult;
  } catch {
    return null;
  }
}

const serverSchema = z.object({
  ip: z.string().trim().min(1, '请输入 IP 地址'),
  name: z.string().trim().min(1, '请输入服务器名称'),
  region: z.string().trim().min(1, '请输入区域'),
  countryCode: z.string().optional(),
  provider: z.string().trim().min(1, '请输入提供商'),
  sshPort: z.number().int().min(1).max(65535),
  sshUser: z.string().trim().min(1, '请输入 SSH 用户名'),
  sshAuthType: z.enum(['PASSWORD', 'KEY']),
  sshAuth: z.string().optional(),
  tags: z.array(z.string()),
  notes: z.string().optional(),
});

type ServerFormValues = z.infer<typeof serverSchema>;

interface Props {
  open: boolean;
  initialValues: Record<string, unknown> | null;
  onClose: () => void;
  onSuccess: (server?: Server, templateIds?: string[]) => void;
}

export default function ServerFormModal({
  open,
  initialValues,
  onClose,
  onSuccess,
}: Props) {
  const qc = useQueryClient();
  const isEdit = !!initialValues?.id;
  const [geoLoading, setGeoLoading] = useState(false);
  const [ipError, setIpError] = useState<string | undefined>(undefined);

  const {
    control,
    register,
    handleSubmit,
    reset,
    getValues,
    setValue,
    setError,
    formState: { errors },
  } = useForm<ServerFormValues>({
    resolver: zodResolver(serverSchema),
    defaultValues: {
      ip: '',
      name: '',
      region: '',
      countryCode: '',
      provider: '',
      sshPort: 22,
      sshUser: 'root',
      sshAuthType: 'PASSWORD',
      sshAuth: '',
      tags: [],
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setIpError(undefined);
    if (initialValues) {
      reset({
        ip: String(initialValues.ip ?? ''),
        name: String(initialValues.name ?? ''),
        region: String(initialValues.region ?? ''),
        countryCode: String(initialValues.countryCode ?? ''),
        provider: String(initialValues.provider ?? ''),
        sshPort: Number(initialValues.sshPort ?? 22),
        sshUser: String(initialValues.sshUser ?? 'root'),
        sshAuthType: initialValues.sshAuthType === 'KEY' ? 'KEY' : 'PASSWORD',
        sshAuth: '',
        tags: Array.isArray(initialValues.tags) ? (initialValues.tags as string[]) : [],
        notes: String(initialValues.notes ?? ''),
      });
    } else {
      reset({
        ip: '',
        name: '',
        region: '',
        countryCode: '',
        provider: '',
        sshPort: 22,
        sshUser: 'root',
        sshAuthType: 'PASSWORD',
        sshAuth: '',
        tags: [],
        notes: '',
      });
    }
  }, [open, initialValues, reset]);

  const handleIpBlur = async () => {
    const ip = getValues('ip').trim();
    if (!ip) return;

    try {
      const res = await serversApi.checkIp(ip);
      if (res.data.exists && (!isEdit || initialValues?.ip !== ip)) {
        setIpError('该 IP 已存在，请勿重复添加');
        return;
      }
    } catch {
      // 检测失败不阻断，继续
    }
    setIpError(undefined);

    if (isEdit) {
      if (!getValues('countryCode')) {
        setGeoLoading(true);
        const geo = await fetchGeoIp(ip);
        setGeoLoading(false);
        if (geo?.country_code) {
          setValue('countryCode', geo.country_code.toUpperCase());
        }
      }
      return;
    }

    const region = getValues('region');
    const provider = getValues('provider');
    if (region && provider) return;

    setGeoLoading(true);
    const geo = await fetchGeoIp(ip);
    setGeoLoading(false);
    if (!geo) return;

    if (!region && geo.country_code) setValue('region', geo.country_code.toUpperCase());
    if (geo.country_code) setValue('countryCode', geo.country_code.toUpperCase());
    if (!provider && geo.org) setValue('provider', geo.org.replace(/^AS\d+\s+/, ''));

    if (!getValues('name') && geo.country_name) {
      const base = geo.city ? `${geo.country_name} · ${geo.city}` : geo.country_name;
      const existingNames = new Set(
        (qc.getQueryData<{ name: string }[]>(['servers']) ?? []).map((s) => s.name),
      );
      let candidate = base;
      let i = 2;
      while (existingNames.has(candidate)) {
        candidate = `${base}-${i++}`;
      }
      setValue('name', candidate);
    }
  };

  const mutation = useMutation({
    mutationFn: async (values: ServerFormValues) => {
      const payload = {
        ...values,
        sshAuth: values.sshAuth || undefined,
        tags: Array.isArray(values.tags) ? values.tags : [],
      };
      if (isEdit) {
        return serversApi.update(initialValues!.id as string, payload as UpdateServerDto);
      }
      return serversApi.create({ ...payload, sshAuth: values.sshAuth ?? '' } as CreateServerDto);
    },
    onSuccess: (res) => {
      toast.success(isEdit ? '服务器已更新' : '服务器已添加');
      onSuccess(res.data as Server, []);
    },
    onError: () => toast.error('操作失败'),
  });

  const onSubmit = handleSubmit((values) => {
    if (ipError) return;
    if (!isEdit && !values.sshAuth?.trim()) {
      setError('sshAuth', { message: '请输入 SSH 凭证' });
      return;
    }
    mutation.mutate(values);
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? '编辑服务器' : '新增服务器'}
      width={560}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            onClick={() => void onSubmit()}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="relative">
        {geoLoading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-[8px] bg-[var(--np-bg-surface-3)]/80">
            <Spinner label="正在查询 IP 归属地..." />
          </div>
        )}
        <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3.5">
          <Field label="IP 地址" htmlFor="srv-ip" required error={ipError ?? errors.ip?.message}>
            <Input
              id="srv-ip"
              className="font-mono tabular-nums"
              {...register('ip', { onBlur: () => void handleIpBlur() })}
            />
          </Field>

          <Field label="名称" htmlFor="srv-name" required error={errors.name?.message}>
            <Input
              id="srv-name"
              placeholder="填写 IP 后自动识别，可手动修改"
              {...register('name')}
            />
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="区域" htmlFor="srv-region" required error={errors.region?.message}>
              <Input
                id="srv-region"
                placeholder="填写 IP 后自动识别，可手动修改"
                {...register('region')}
              />
            </Field>
            <Field label="提供商" htmlFor="srv-provider" required error={errors.provider?.message}>
              <Input
                id="srv-provider"
                placeholder="填写 IP 后自动识别，可手动修改"
                {...register('provider')}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="SSH 端口" htmlFor="srv-ssh-port" error={errors.sshPort?.message}>
              <Controller
                name="sshPort"
                control={control}
                render={({ field }) => (
                  <NumberInput
                    id="srv-ssh-port"
                    min={1}
                    max={65535}
                    value={field.value}
                    onValueChange={(v) => field.onChange(v ?? 22)}
                  />
                )}
              />
            </Field>
            <Field label="SSH 用户名" htmlFor="srv-ssh-user" error={errors.sshUser?.message}>
              <Input id="srv-ssh-user" className="font-mono" {...register('sshUser')} />
            </Field>
            <Field label="认证方式" htmlFor="srv-ssh-auth-type">
              <Controller
                name="sshAuthType"
                control={control}
                render={({ field }) => (
                  <Select
                    id="srv-ssh-auth-type"
                    value={field.value}
                    onValueChange={(v) => field.onChange(v === 'KEY' ? 'KEY' : 'PASSWORD')}
                    options={[
                      { value: 'PASSWORD', label: '密码' },
                      { value: 'KEY', label: '私钥' },
                    ]}
                  />
                )}
              />
            </Field>
          </div>

          <Field
            label="SSH 凭证"
            htmlFor="srv-ssh-auth"
            required={!isEdit}
            description={isEdit ? '留空保持不变' : undefined}
            error={errors.sshAuth?.message}
          >
            <Textarea
              id="srv-ssh-auth"
              rows={4}
              className="font-mono text-[12px]"
              placeholder="PEM 私钥内容或登录密码"
              {...register('sshAuth')}
            />
          </Field>

          <Field label="标签" htmlFor="srv-tags">
            <Controller
              name="tags"
              control={control}
              render={({ field }) => (
                <MultiSelect
                  id="srv-tags"
                  value={field.value}
                  onValueChange={field.onChange}
                  allowCreate
                  placeholder="输入后按回车添加标签"
                />
              )}
            />
          </Field>

          <Field label="备注" htmlFor="srv-notes">
            <Textarea id="srv-notes" rows={2} {...register('notes')} />
          </Field>
        </form>
      </div>
    </Dialog>
  );
}
