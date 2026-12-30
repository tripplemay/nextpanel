'use client';

import { useMemo, useState } from 'react';
import { Collapse } from 'antd';
import {
  BadgeDollarSign,
  ExternalLink,
  Globe,
  Play,
  Shield,
  Star,
  Zap,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { recommendsApi } from '@/lib/api';
import { useIsMobile } from '@/hooks/useIsMobile';
import PageHeader from '@/components/common/PageHeader';
import { CardGridSkeleton } from '@/components/common/skeletons';
import EmptyState from '@/components/common/EmptyState';
import { cn } from '@/lib/utils';

type CategoryTheme = { accent: string; icon: React.ReactNode };

const CATEGORY_THEMES: Record<string, CategoryTheme> = {
  'AI': { accent: 'var(--chart-4)', icon: <Zap className="size-3.5" strokeWidth={1.75} /> },
  'ai': { accent: 'var(--chart-4)', icon: <Zap className="size-3.5" strokeWidth={1.75} /> },
  'AI友好': { accent: 'var(--chart-4)', icon: <Zap className="size-3.5" strokeWidth={1.75} /> },
  'AI 友好': { accent: 'var(--chart-4)', icon: <Zap className="size-3.5" strokeWidth={1.75} /> },
  '流媒体': { accent: 'var(--np-accent)', icon: <Play className="size-3.5" strokeWidth={1.75} /> },
  '流媒体友好': { accent: 'var(--np-accent)', icon: <Play className="size-3.5" strokeWidth={1.75} /> },
  '高性价比': { accent: 'var(--np-status-online)', icon: <BadgeDollarSign className="size-3.5" strokeWidth={1.75} /> },
  '性价比': { accent: 'var(--np-status-online)', icon: <BadgeDollarSign className="size-3.5" strokeWidth={1.75} /> },
  '安全': { accent: 'var(--np-status-warn)', icon: <Shield className="size-3.5" strokeWidth={1.75} /> },
  '稳定': { accent: 'var(--np-status-warn)', icon: <Shield className="size-3.5" strokeWidth={1.75} /> },
};

const FALLBACK_ACCENTS = [
  'var(--np-accent)',
  'var(--chart-2)',
  'var(--chart-4)',
  'var(--np-status-warn)',
  'var(--np-status-info)',
];

function getCategoryIcon(name: string): React.ReactNode {
  if (CATEGORY_THEMES[name]) return CATEGORY_THEMES[name].icon;
  for (const [key, theme] of Object.entries(CATEGORY_THEMES)) {
    if (name.includes(key)) return theme.icon;
  }
  if (name.includes('全球') || name.includes('线路')) {
    return <Globe className="size-3.5" strokeWidth={1.75} />;
  }
  return <Star className="size-3.5" strokeWidth={1.75} />;
}

function getCategoryTheme(name: string, index: number, customColor?: string | null): CategoryTheme {
  const icon = getCategoryIcon(name);
  if (customColor) return { accent: customColor, icon };
  if (CATEGORY_THEMES[name]) return CATEGORY_THEMES[name];
  for (const [key, theme] of Object.entries(CATEGORY_THEMES)) {
    if (name.includes(key)) return theme;
  }
  return { accent: FALLBACK_ACCENTS[index % FALLBACK_ACCENTS.length], icon };
}

function getProviderInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  return trimmed[0].toUpperCase();
}

function normalizeRegions(regions: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of regions) {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export default function RecommendsPage() {
  const { isMobile } = useIsMobile();
  const [regionFilter, setRegionFilter] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<string[]>([]);

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['recommends'],
    queryFn: () => recommendsApi.list().then((r) => r.data),
  });

  const nonEmptyCategories = useMemo(
    () => categories.filter((cat) => cat.recommends.length > 0),
    [categories],
  );

  const allRegions = useMemo(() => {
    const set = new Set<string>();
    for (const cat of nonEmptyCategories) {
      for (const rel of cat.recommends) {
        for (const r of normalizeRegions(rel.recommend.regions)) {
          set.add(r);
        }
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }, [nonEmptyCategories]);

  const visibleCategories = useMemo(() => {
    if (!regionFilter) return nonEmptyCategories;
    return nonEmptyCategories
      .map((cat) => ({
        ...cat,
        recommends: cat.recommends.filter((r) => normalizeRegions(r.recommend.regions).includes(regionFilter)),
      }))
      .filter((cat) => cat.recommends.length > 0);
  }, [nonEmptyCategories, regionFilter]);

  const activeKeys = useMemo(
    () => visibleCategories.map((c) => c.id).filter((id) => !collapsedIds.includes(id)),
    [visibleCategories, collapsedIds],
  );

  const collapseItems = visibleCategories.map((cat, index) => {
    const recommends = cat.recommends
      .map((r) => r.recommend)
      .sort((a, b) => {
        if (cat.featuredId === a.id) return -1;
        if (cat.featuredId === b.id) return 1;
        return 0;
      });
    const theme = getCategoryTheme(cat.name, index, cat.color);
    const softTint = `color-mix(in srgb, ${theme.accent} 13%, var(--np-bg-surface-1))`;

    return {
      key: cat.id,
      label: (
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--np-border-subtle)]"
            style={{ background: softTint, color: 'var(--np-text-primary)' }}
          >
            {theme.icon}
          </span>
          <span className="truncate text-[14px] font-semibold text-[var(--np-text-primary)]">{cat.name}</span>
          {cat.description && !isMobile && (
            <span className="truncate text-[12px] text-[var(--np-text-muted)]">{cat.description}</span>
          )}
          <span className="ml-auto shrink-0 rounded-full border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--np-text-secondary)] tabular-nums">
            {recommends.length} 个推荐
          </span>
        </div>
      ),
      children: (
        <div className="grid grid-cols-1 gap-4 py-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {recommends.map((rec) => {
            const isFeatured = cat.featuredId === rec.id;
            return (
              <article
                key={rec.id}
                className="flex h-full flex-col overflow-hidden rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] transition-colors duration-150 hover:border-[var(--np-border-strong)]"
                style={{ boxShadow: 'var(--np-shadow-card)' }}
              >
                {/* Clean top accent stripe clipped safely by overflow-hidden */}
                <div className="h-[2px] w-full shrink-0" style={{ background: theme.accent }} aria-hidden="true" />
                <div className="flex flex-1 flex-col p-4">
                  <div className="mb-3 flex items-center gap-2.5">
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--np-border-default)] text-[12.5px] font-semibold text-[var(--np-text-primary)]"
                      style={{ background: softTint }}
                      aria-hidden="true"
                    >
                      {getProviderInitial(rec.name)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[var(--np-text-primary)]">
                      {rec.name}
                    </span>
                    {isFeatured && (
                      <span className="shrink-0 rounded-full bg-[var(--np-accent-subtle)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--np-accent)]">
                        推荐
                      </span>
                    )}
                  </div>

                  <div className="mb-3 font-mono text-[16px] font-semibold text-[var(--np-text-primary)] tabular-nums">
                    {rec.price}
                  </div>

                  <div className="mb-4 flex flex-1 flex-wrap content-start gap-1.5">
                    {normalizeRegions(rec.regions).map((region) => (
                      <span
                        key={region}
                        className="rounded-[4px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-2)] px-1.5 py-0.5 text-[11.5px] text-[var(--np-text-secondary)]"
                      >
                        {region}
                      </span>
                    ))}
                  </div>

                  <a
                    href={rec.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[6px] bg-[var(--np-accent-solid-bg)] px-3 text-[13px] font-medium text-white no-underline transition-opacity duration-150 hover:opacity-92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]"
                  >
                    <span>购买</span>
                    <ExternalLink className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      ),
    };
  });

  return (
    <>
      <PageHeader title="服务器推荐" />

      {!isLoading && allRegions.length > 0 && (
        <div
          role="group"
          aria-label="按地区筛选"
          className="mb-4 flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={regionFilter === null}
            onClick={() => setRegionFilter(null)}
            className={cn(
              'cursor-pointer rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors duration-150',
              regionFilter === null
                ? 'border-[var(--np-accent)] bg-[var(--np-accent-subtle)] text-[var(--np-accent)]'
                : 'border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)]',
            )}
          >
            全部地区
          </button>
          {allRegions.map((region) => {
            const active = regionFilter === region;
            return (
              <button
                key={region}
                type="button"
                aria-pressed={active}
                onClick={() => setRegionFilter(active ? null : region)}
                className={cn(
                  'cursor-pointer rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors duration-150',
                  active
                    ? 'border-[var(--np-accent)] bg-[var(--np-accent-subtle)] text-[var(--np-accent)]'
                    : 'border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-secondary)] hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)]',
                )}
              >
                {region}
              </button>
            );
          })}
        </div>
      )}

      {isLoading ? (
        <CardGridSkeleton />
      ) : visibleCategories.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)]">
          <EmptyState
            title={regionFilter ? '该地区暂无推荐' : '暂无推荐'}
            description={regionFilter ? '试试切换其他地区或清除筛选' : '管理员还没有配置服务器推荐，稍后再来看看吧'}
            actionLabel={regionFilter ? '查看全部地区' : undefined}
            onAction={regionFilter ? () => setRegionFilter(null) : undefined}
          />
        </div>
      ) : (
        <Collapse
          activeKey={activeKeys}
          onChange={(keys) => {
            const activeSet = new Set(Array.isArray(keys) ? keys : [keys]);
            setCollapsedIds(visibleCategories.map((c) => c.id).filter((id) => !activeSet.has(id)));
          }}
          items={collapseItems}
          style={{ background: 'transparent', borderColor: 'var(--np-border-default)' }}
        />
      )}
    </>
  );
}
