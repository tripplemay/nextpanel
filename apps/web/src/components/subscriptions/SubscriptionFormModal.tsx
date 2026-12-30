'use client';

import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { subscriptionsApi, nodesApi, externalNodesApi } from '@/lib/api';
import { cfEndpointReady } from '@/lib/cf-origin';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { MultiSelect, type SelectOption } from '@/components/ui/select';
import type { CreateSubscriptionDto, Subscription, Node, ExternalNode } from '@/types/api';
import CfAccessFields, { subscriptionError, type SubscriptionFormValues } from './CfAccessFields';

const subscriptionSchema = z.object({
  name: z.string().trim().min(1, '请输入订阅名称'),
  nodeIds: z.array(z.string()),
  externalNodeIds: z.array(z.string()),
  cfOnly: z.boolean(),
  cfAuto: z.boolean(),
  cfPreferredIps: z.array(z.string()).max(3, '最多填写 3 个 CF IP'),
});

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /** When provided, the modal operates in edit mode */
  subscription?: Subscription | null;
}

const DEFAULT_VALUES: SubscriptionFormValues = {
  name: '',
  nodeIds: [],
  externalNodeIds: [],
  cfOnly: false,
  cfAuto: false,
  cfPreferredIps: [],
};

export default function SubscriptionFormModal({
  open,
  onClose,
  onSuccess,
  subscription,
}: Props) {
  const isEdit = !!subscription;

  const form = useForm<SubscriptionFormValues>({
    resolver: zodResolver(subscriptionSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const { data: nodes, isLoading: nodesLoading } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => nodesApi.list().then((r) => r.data),
    enabled: open,
  });

  const { data: externalNodes, isLoading: externalLoading } = useQuery({
    queryKey: ['external-nodes'],
    queryFn: () => externalNodesApi.list().then((r) => r.data),
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    if (isEdit && subscription) {
      form.reset({
        name: subscription.name,
        nodeIds: subscription.nodes.map((sn) => sn.node.id),
        externalNodeIds: (subscription.externalNodes ?? []).map((en) => en.externalNode.id),
        cfOnly: subscription.cfOnly ?? false,
        cfAuto: subscription.cfAuto ?? false,
        cfPreferredIps: subscription.cfPreferredIps ?? [],
      });
    } else {
      form.reset(DEFAULT_VALUES);
    }
  }, [open, isEdit, subscription, form]);

  const createMutation = useMutation({
    mutationFn: (data: CreateSubscriptionDto) => subscriptionsApi.create(data),
    onSuccess: () => {
      toast.success('订阅已创建');
      onSuccess();
    },
    onError: (error) => toast.error(subscriptionError(error)),
  });

  const updateMutation = useMutation({
    mutationFn: (data: CreateSubscriptionDto) =>
      subscriptionsApi.update(subscription!.id, data),
    onSuccess: () => {
      toast.success('订阅已更新');
      onSuccess();
    },
    onError: (error) => toast.error(subscriptionError(error)),
  });

  const onValidSubmit = (values: SubscriptionFormValues) => {
    const allNodes = nodes ?? [];
    const eligible = allNodes.filter(
      (n) =>
        values.nodeIds.includes(n.id) &&
        n.protocol === 'VLESS' &&
        ['WS', 'XHTTP'].includes(n.transport ?? '') &&
        n.tls === 'TLS' &&
        cfEndpointReady(n) &&
        n.domain &&
        n.cfDnsRecordId,
    );
    const incompatible = allNodes.filter(
      (n) => values.nodeIds.includes(n.id) && !eligible.some((e) => e.id === n.id),
    );

    let hasError = false;
    if (values.cfAuto) {
      if (nodesLoading || eligible.length < 1 || eligible.length > 20) {
        form.setError('cfAuto', {
          type: 'validate',
          message: nodesLoading
            ? '正在加载节点，请稍后保存。'
            : `当前有 ${eligible.length} 个兼容 CF 节点；自动优选需要 1–20 个。其他节点可保留。`,
        });
        hasError = true;
      }
    }
    if (values.cfOnly) {
      const strictErrors = [
        ...(values.nodeIds.length < 1 || values.nodeIds.length > 20
          ? ['严格 CF-only 需要选择 1–20 个托管 CF 节点。']
          : []),
        ...(values.externalNodeIds.length
          ? [`严格 CF-only 不能包含 ${values.externalNodeIds.length} 个外部节点；混合订阅请关闭严格模式。`]
          : []),
        ...(incompatible.length
          ? [`不兼容严格 CF-only：${incompatible.map((n) => n.name).join('、')}。`]
          : []),
      ];
      if (nodesLoading || strictErrors.length > 0) {
        form.setError('cfOnly', {
          type: 'validate',
          message: nodesLoading ? '正在加载节点，请稍后保存。' : strictErrors.join(' '),
        });
        hasError = true;
      }
    }
    if (hasError) return;

    const payload: CreateSubscriptionDto = {
      name: values.name,
      nodeIds: values.nodeIds,
      externalNodeIds: values.externalNodeIds,
      cfOnly: values.cfOnly,
      cfAuto: values.cfAuto,
      cfPreferredIps: values.cfPreferredIps,
    };

    if (isEdit) {
      updateMutation.mutate(payload);
    } else {
      createMutation.mutate(payload);
    }
  };

  const nodeOptions: SelectOption[] = (nodes ?? []).map((n: Node) => {
    const tagSummary = [...(n.server?.tags ?? []), ...(n.server?.autoTags ?? [])].slice(0, 2);
    const suffix = tagSummary.length > 0 ? ` · ${tagSummary.join(', ')}` : '';
    return {
      value: n.id,
      label: `${n.name} (${n.protocol}:${n.listenPort}) · ${n.status} · 托管${suffix}`,
    };
  });

  const externalNodeOptions: SelectOption[] = (externalNodes ?? []).map((n: ExternalNode) => ({
    value: n.id,
    label: `${n.name} (${n.protocol}:${n.port}) · 外部`,
  }));

  const isPending = createMutation.isPending || updateMutation.isPending;
  const { errors } = form.formState;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? '编辑订阅' : '新增订阅'}
      width={560}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            取消
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="subscription-form"
            loading={isPending}
          >
            {isEdit ? '保存' : '创建'}
          </Button>
        </>
      }
    >
      <form
        id="subscription-form"
        onSubmit={form.handleSubmit(onValidSubmit)}
        className="flex flex-col gap-4"
        noValidate
      >
        <Field label="订阅名称" htmlFor="subscription-name" required error={errors.name?.message}>
          <Input
            id="subscription-name"
            placeholder="e.g. 我的订阅"
            {...form.register('name')}
          />
        </Field>

        <Field label="托管节点" htmlFor="subscription-nodes" error={errors.nodeIds?.message}>
          <Controller
            control={form.control}
            name="nodeIds"
            render={({ field }) => (
              <MultiSelect
                id="subscription-nodes"
                ariaLabel="托管节点"
                value={field.value}
                onValueChange={field.onChange}
                options={nodeOptions}
                disabled={nodesLoading}
                placeholder={nodesLoading ? '加载托管节点中…' : '选择托管节点'}
              />
            )}
          />
        </Field>

        <Field label="外部节点" htmlFor="subscription-external-nodes" error={errors.externalNodeIds?.message}>
          <Controller
            control={form.control}
            name="externalNodeIds"
            render={({ field }) => (
              <MultiSelect
                id="subscription-external-nodes"
                ariaLabel="外部节点"
                value={field.value}
                onValueChange={field.onChange}
                options={externalNodeOptions}
                disabled={externalLoading}
                placeholder={externalLoading ? '加载外部节点中…' : '选择外部节点'}
              />
            )}
          />
        </Field>

        <CfAccessFields
          key={subscription?.id ?? 'new'}
          form={form}
          nodes={nodes ?? []}
          locked={subscription?.cfOnly === true}
          protectedIds={subscription?.cfProtectedNodeIds ?? []}
          loading={nodesLoading}
        />
      </form>
    </Dialog>
  );
}
