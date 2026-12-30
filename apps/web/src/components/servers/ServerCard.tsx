'use client';

import dayjs from '@/lib/dayjs';
import { Space, Tag, Typography, Dropdown, Button, Tooltip, theme as antdTheme } from 'antd';
import ServerTagList from './ServerTagList';

function GfwDot({ gfwBlocked }: { gfwBlocked: boolean | null | undefined }) {
  const { token } = antdTheme.useToken();
  const color =
    gfwBlocked === false
      ? statusColors.success
      : gfwBlocked === true
        ? statusColors.error
        : token.colorBorder;
  const label = gfwBlocked === false ? '未被封锁' : gfwBlocked === true ? '已被封锁' : 'GFW 未检测';
  return (
    <Tooltip title={label}>
      <span
        style={{
          display: 'inline-block',
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: color,
          flexShrink: 0,
        }}
      />
    </Tooltip>
  );
}
import {
  CheckCircleOutlined,
  CloudDownloadOutlined,
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  MoreOutlined,
} from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import StatusTag from '@/components/common/StatusTag';
import AppCard from '@/components/common/AppCard';
import UsageBar from '@/components/common/UsageBar';
import { pingColor, heartbeatColor, statusColors } from '@/theme/semantic';
import type { Server } from '@/types/api';

const { Text } = Typography;

interface Props {
  server: Server;
  testingSsh: boolean;
  onEdit: (server: Server) => void;
  onInstall: (server: Server) => void;
  onDelete: (server: Server) => void;
  onForceDelete: (server: Server) => void;
  onTestSsh: (server: Server) => void;
}

export default function ServerCard({
  server,
  testingSsh,
  onEdit,
  onInstall,
  onDelete,
  onForceDelete,
  onTestSsh,
}: Props) {
  const router = useRouter();
  const { token } = antdTheme.useToken();
  const isDeleting = server.status === 'DELETING';
  const hasDeleteError = server.status === 'ERROR' && !!server.deleteError;

  return (
    <AppCard
      size="small"
      hoverable
      style={{ opacity: isDeleting ? 0.6 : 1, cursor: 'pointer', height: '100%' }}
      styles={{ body: { padding: 16 } }}
      onClick={() => router.push(`/servers/${server.id}`)}
    >
      {/* 标题行 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            minWidth: 0,
            flex: 1,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            {server.countryCode && (
              <span
                className={`fi fi-${server.countryCode.toLowerCase()} fis`}
                style={{ width: 16, height: 16, borderRadius: '50%', flexShrink: 0 }}
              />
            )}
            <Text
              strong
              style={{ fontSize: 14, minWidth: 0, flex: '0 1 auto' }}
              ellipsis={{ tooltip: server.name }}
            >
              {server.name}
            </Text>
            {server.notes && (
              <Tooltip title={server.notes}>
                <FileTextOutlined
                  style={{ color: token.colorTextTertiary, fontSize: 11, flexShrink: 0 }}
                />
              </Tooltip>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <Text
              type="secondary"
              style={{
                fontSize: 12,
                fontFamily: 'var(--font-mono)',
                fontVariantNumeric: 'tabular-nums',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {server.ip}
            </Text>
            <GfwDot gfwBlocked={server.ipCheck?.gfwBlocked} />
          </div>
          {(server.region || server.provider) && (
            <Text type="secondary" style={{ fontSize: 11 }} ellipsis>
              {[server.region, server.provider].filter(Boolean).join(' · ')}
            </Text>
          )}
        </div>
        {!isDeleting && !hasDeleteError && (
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'edit',
                  icon: <EditOutlined />,
                  label: '编辑',
                  onClick: () => onEdit(server),
                },
                {
                  key: 'ssh',
                  icon: <CheckCircleOutlined />,
                  label: testingSsh ? '测试中...' : '测试 SSH',
                  disabled: testingSsh,
                  onClick: () => onTestSsh(server),
                },
                {
                  key: 'install',
                  icon: <CloudDownloadOutlined />,
                  label: '安装 / 更新 Agent',
                  onClick: () => onInstall(server),
                },
                { type: 'divider' },
                {
                  key: 'delete',
                  icon: <DeleteOutlined />,
                  label: '删除',
                  danger: true,
                  onClick: () => onDelete(server),
                },
              ],
            }}
          >
            <Button
              size="small"
              type="text"
              icon={<MoreOutlined />}
              style={{ flexShrink: 0 }}
              onClick={(e) => e.stopPropagation()}
            />
          </Dropdown>
        )}
      </div>

      {/* 状态 + 延迟 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <Space size={4}>
          <StatusTag status={server.status} />
          {server.credentialsDestroyed && <Tag color="red">凭证已销毁</Tag>}
        </Space>
        <Space size={8}>
          {server.pingMs != null && (
            <Text style={{ fontSize: 12, color: pingColor(server.pingMs) }}>
              {server.pingMs} ms
            </Text>
          )}
          <Text style={{ fontSize: 11, color: heartbeatColor(server.lastSeenAt) }}>
            {server.lastSeenAt ? dayjs(server.lastSeenAt).fromNow() : '从未连接'}
          </Text>
        </Space>
      </div>

      {/* 资源进度条 */}
      <Space direction="vertical" size={4} style={{ width: '100%' }}>
        <UsageBar label="CPU" percent={server.cpuUsage} />
        <UsageBar label="内存" percent={server.memUsage} />
        <UsageBar label="磁盘" percent={server.diskUsage} />
      </Space>

      {/* 标签 */}
      {(server.tags.length > 0 || (server.autoTags ?? []).length > 0) && (
        <div style={{ marginTop: 10 }}>
          <ServerTagList tags={server.tags} autoTags={server.autoTags ?? []} readonly />
        </div>
      )}

      {/* 删除失败操作区 */}
      {isDeleting && (
        <div style={{ marginTop: 10 }}>
          <Button size="small" onClick={event => { event.stopPropagation(); onForceDelete(server); }}>移出列表</Button>
        </div>
      )}
      {hasDeleteError && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${token.colorBorderSecondary}` }}>
          <Text type="danger" style={{ fontSize: 11, display: 'block', marginBottom: 6 }}>
            节点清理失败，请重试或强制删除
          </Text>
          <Space size={6}>
            <Button size="small" danger onClick={() => onDelete(server)}>重试删除</Button>
            <Button size="small" onClick={() => onForceDelete(server)}>强制删除</Button>
          </Space>
        </div>
      )}
    </AppCard>
  );
}
