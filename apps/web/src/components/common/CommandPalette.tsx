'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog } from '@base-ui/react/dialog';
import { Command } from 'cmdk';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Cloud,
  CornerDownLeft,
  Cpu,
  Download,
  KeyRound,
  Link2,
  MessageSquare,
  Network,
  ScrollText,
  Search,
  Server,
  Share2,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import { serversApi, nodesApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { cn } from '@/lib/utils';

interface PalettePageItem {
  key: string;
  title: string;
  path: string;
  keywords?: string[];
  icon: React.ReactNode;
  adminOnly?: boolean;
  hideForViewer?: boolean;
}

const PAGE_ITEMS: PalettePageItem[] = [
  { key: 'p-servers', title: '服务器', path: '/servers', keywords: ['servers', 'vps', 'host'], icon: <Server className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-nodes', title: '节点管理', path: '/nodes', keywords: ['nodes', 'proxy', 'xray'], icon: <Network className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-nodes-v2', title: '节点拓扑', path: '/nodes-v2', keywords: ['topology', 'chain', 'graph'], icon: <Share2 className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-external', title: '外部节点', path: '/external-nodes', keywords: ['external', 'import'], icon: <Download className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-subs', title: '订阅管理', path: '/subscriptions', keywords: ['subscriptions', 'clash', 'singbox'], icon: <Link2 className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-usage', title: '使用观测', path: '/usage', keywords: ['usage', 'observability', 'traffic'], icon: <Activity className="size-4 shrink-0" strokeWidth={1.75} />, hideForViewer: true },
  { key: 'p-recommends', title: '服务器推荐', path: '/recommends', keywords: ['recommends', 'vps'], icon: <Star className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-audit', title: '审计日志', path: '/audit-logs', keywords: ['audit', 'logs'], icon: <ScrollText className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-users', title: '用户管理', path: '/users', keywords: ['users', 'admin'], icon: <Users className="size-4 shrink-0" strokeWidth={1.75} />, adminOnly: true },
  { key: 'p-invite', title: '邀请码', path: '/invite-codes', keywords: ['invite', 'code'], icon: <KeyRound className="size-4 shrink-0" strokeWidth={1.75} />, adminOnly: true },
  { key: 'p-account', title: '账户安全', path: '/settings/account', keywords: ['account', 'password', 'security'], icon: <ShieldCheck className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-cf', title: 'Cloudflare DNS 设置', path: '/settings/cloudflare', keywords: ['cloudflare', 'dns', 'cdn'], icon: <Cloud className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-wx', title: '企业微信设置', path: '/settings/wxwork', keywords: ['wxwork', 'wechat'], icon: <MessageSquare className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-or', title: 'OpenRouter 设置', path: '/settings/openrouter', keywords: ['openrouter', 'ai', 'llm'], icon: <Cpu className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'p-rec-admin', title: '服务器推荐管理', path: '/settings/recommends', keywords: ['recommends', 'settings'], icon: <Star className="size-4 shrink-0" strokeWidth={1.75} /> },
];

const MAX_PER_GROUP = 6;

interface CommandPaletteProps {
  /** Collapsed sidebar rail icon-only trigger */
  compact?: boolean;
  /** Optional extra classes on trigger button */
  triggerClassName?: string;
}

const ITEM_CLASS =
  'group flex cursor-pointer items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[13.5px] text-[var(--np-text-secondary)] outline-none transition-colors duration-100 data-[selected=true]:bg-[var(--np-bg-surface-2)] data-[selected=true]:text-[var(--np-text-primary)]';

/** Cmd/Ctrl+K 命令面板：基于 Base UI Dialog + cmdk，支持页面/服务器/节点快速跳转 */
export default function CommandPalette({ compact = false, triggerClassName }: CommandPaletteProps) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const { data: servers } = useQuery({
    queryKey: ['servers'],
    queryFn: () => serversApi.list().then((r) => r.data),
    staleTime: 30_000,
    enabled: open,
  });
  const { data: nodes } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => nodesApi.list().then((r) => r.data),
    staleTime: 30_000,
    enabled: open,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const visiblePages = PAGE_ITEMS.filter(
    (p) => (!p.adminOnly || user?.role === 'ADMIN') && (!p.hideForViewer || user?.role !== 'VIEWER'),
  );
  const q = query.trim().toLowerCase();
  const serverList = (servers ?? [])
    .filter((s) => !q || `${s.name} ${s.ip} ${s.region ?? ''} ${s.provider ?? ''}`.toLowerCase().includes(q))
    .slice(0, MAX_PER_GROUP);
  const nodeList = q
    ? (nodes ?? [])
        .filter((n) => `${n.name} ${n.protocol} ${n.listenPort}`.toLowerCase().includes(q))
        .slice(0, MAX_PER_GROUP)
    : [];

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery('');
  };

  const navigate = (path: string) => {
    handleOpenChange(false);
    router.push(path);
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger
        aria-label={compact ? '搜索 (⌘K)' : undefined}
        title={compact ? '搜索 (⌘K)' : undefined}
        className={cn(
          'flex cursor-pointer items-center border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[var(--np-text-muted)] transition-colors duration-150 hover:border-[var(--np-border-strong)] hover:text-[var(--np-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
          compact
            ? 'mx-auto size-8 justify-center rounded-[6px]'
            : 'h-8 w-full justify-between rounded-[6px] px-2.5 text-[12.5px]',
          triggerClassName,
        )}
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="size-3.5 shrink-0" strokeWidth={1.75} />
          {!compact && <span>搜索…</span>}
        </span>
        {!compact && <kbd className="np-kbd shrink-0">⌘K</kbd>}
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[1000] bg-black/35 transition-opacity duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 dark:bg-black/60" />
        <Dialog.Popup
          className="np-glass fixed top-[14vh] left-1/2 z-[1001] w-[min(560px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-[12px] border border-[var(--np-border-default)] bg-[color-mix(in_srgb,var(--np-bg-surface-3)_92%,transparent)] backdrop-blur-md backdrop-saturate-[140%] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] outline-none data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0"
          style={{ boxShadow: 'var(--np-shadow-overlay)' }}
        >
          <Dialog.Title className="sr-only">命令面板</Dialog.Title>
          <Command
            label="搜索页面、服务器与节点"
            loop
            className="flex flex-col"
            filter={(value, search, keywords) => {
              const q = search.trim().toLowerCase();
              if (!q) return 1;
              const haystack = `${value} ${(keywords ?? []).join(' ')}`.toLowerCase();
              return haystack.includes(q) ? 1 : 0;
            }}
          >
            <div className="flex h-12 items-center gap-2.5 border-b border-[var(--np-border-subtle)] px-3.5">
              <Search className="size-4 shrink-0 text-[var(--np-text-muted)]" strokeWidth={1.75} />
              <Command.Input
                autoFocus
                value={query}
                onValueChange={setQuery}
                placeholder="搜索页面、服务器、节点…"
                className="h-full w-full bg-transparent text-[14px] text-[var(--np-text-primary)] placeholder:text-[var(--np-text-muted)] focus:outline-none"
                style={{ fontVariantLigatures: 'none' }}
              />
              <kbd className="np-kbd shrink-0 text-[var(--np-text-muted)]">ESC</kbd>
            </div>

            <Command.List className="max-h-[min(420px,56vh)] overflow-y-auto px-1.5 pt-1.5 pb-2.5 [scrollbar-gutter:stable]">
              <Command.Empty className="py-10 text-center text-[13px] text-[var(--np-text-muted)]">
                没有匹配的结果
              </Command.Empty>

              <Command.Group
                heading="页面"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-[var(--np-text-muted)]"
              >
                {visiblePages.map((p) => (
                  <Command.Item
                    key={p.key}
                    value={p.title}
                    keywords={p.keywords}
                    onSelect={() => navigate(p.path)}
                    className={ITEM_CLASS}
                  >
                    <span className="flex text-[var(--np-text-muted)] group-data-[selected=true]:text-[var(--np-text-primary)]">
                      {p.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{p.title}</span>
                    <CornerDownLeft className="size-3.5 shrink-0 text-[var(--np-text-muted)] opacity-0 transition-opacity group-data-[selected=true]:opacity-100" strokeWidth={1.75} />
                  </Command.Item>
                ))}
              </Command.Group>

              {serverList.length > 0 && (
                <>
                  <Command.Separator className="my-1 h-px bg-[var(--np-border-subtle)]" />
                  <Command.Group
                    heading="服务器"
                    className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-[var(--np-text-muted)]"
                  >
                    {serverList.map((s) => (
                      <Command.Item
                        key={`s-${s.id}`}
                        value={`${s.name} ${s.ip}`}
                        keywords={[s.region ?? '', s.provider ?? '']}
                        onSelect={() => navigate(`/servers/${s.id}`)}
                        className={ITEM_CLASS}
                      >
                        <Server className="size-4 shrink-0 text-[var(--np-text-muted)] group-data-[selected=true]:text-[var(--np-text-primary)]" strokeWidth={1.75} />
                        <span className="min-w-0 flex-1 truncate">
                          <span>{s.name}</span>
                          <span className="ml-2 font-mono text-[12px] text-[var(--np-text-muted)] tabular-nums">
                            {s.ip}
                          </span>
                        </span>
                        <CornerDownLeft className="size-3.5 shrink-0 text-[var(--np-text-muted)] opacity-0 transition-opacity group-data-[selected=true]:opacity-100" strokeWidth={1.75} />
                      </Command.Item>
                    ))}
                  </Command.Group>
                </>
              )}

              {q.length > 0 && nodeList.length > 0 && (
                <>
                  <Command.Separator className="my-1 h-px bg-[var(--np-border-subtle)]" />
                  <Command.Group
                    heading="节点"
                    className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-[var(--np-text-muted)]"
                  >
                    {nodeList.map((n) => (
                      <Command.Item
                        key={`n-${n.id}`}
                        value={`${n.name} ${n.protocol}`}
                        keywords={[String(n.listenPort)]}
                        onSelect={() => navigate('/nodes')}
                        className={ITEM_CLASS}
                      >
                        <Network className="size-4 shrink-0 text-[var(--np-text-muted)] group-data-[selected=true]:text-[var(--np-text-primary)]" strokeWidth={1.75} />
                        <span className="min-w-0 flex-1 truncate">
                          <span>{n.name}</span>
                          <span className="ml-2 font-mono text-[12px] text-[var(--np-text-muted)] tabular-nums">
                            {n.protocol} · {n.listenPort}
                          </span>
                        </span>
                        <CornerDownLeft className="size-3.5 shrink-0 text-[var(--np-text-muted)] opacity-0 transition-opacity group-data-[selected=true]:opacity-100" strokeWidth={1.75} />
                      </Command.Item>
                    ))}
                  </Command.Group>
                </>
              )}
            </Command.List>

            <div className="flex items-center justify-between border-t border-[var(--np-border-subtle)] bg-[var(--np-bg-surface-2)]/60 px-3 py-1.5 text-[11.5px] text-[var(--np-text-muted)]">
              <span className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <kbd className="np-kbd">↑</kbd>
                  <kbd className="np-kbd">↓</kbd>
                  选择
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="np-kbd">↵</kbd>
                  打开
                </span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="np-kbd">ESC</kbd>
                关闭
              </span>
            </div>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
