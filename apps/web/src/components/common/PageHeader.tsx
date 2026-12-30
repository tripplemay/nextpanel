'use client';

import { Button, Typography } from 'antd';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useIsMobile } from '@/hooks/useIsMobile';

const { Title } = Typography;

interface PageHeaderProps {
  title: string;
  addLabel?: string;
  onAdd?: () => void;
  extra?: ReactNode;
}

/** 页面标题栏：52-56px 吸顶哑光毛玻璃，直铺画布并紧贴 56px 顶栏下方 */
export default function PageHeader({ title, addLabel, onAdd, extra }: PageHeaderProps) {
  const { isMobile } = useIsMobile();
  const pad = isMobile ? 12 : 24;

  return (
    <div
      className="np-page-header"
      style={{
        position: 'sticky',
        top: 56,
        zIndex: 90,
        margin: `-${pad}px -${pad}px 16px`,
        padding: `10px ${pad}px`,
        minHeight: 52,
        display: 'flex',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <Title level={isMobile ? 5 : 4} style={{ margin: 0, lineHeight: 1.3 }}>
          {title}
        </Title>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {extra}
          {onAdd && (
            <Button
              type="primary"
              icon={<Plus size={15} strokeWidth={2} />}
              onClick={() => onAdd()}
            >
              {addLabel ?? '新增'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
