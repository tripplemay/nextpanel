'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { toast } from 'sonner';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Cpu,
  Download,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Menu as MenuIcon,
  MessageSquare,
  Monitor,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Server,
  Settings,
  Share2,
  ShieldCheck,
  Star,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { authApi } from '@/lib/api';
import { useThemeMode } from '@/theme/ThemeContext';
import type { ThemeMode } from '@/theme/ThemeContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import { cn } from '@/lib/utils';
import WelcomeModal from '@/components/common/WelcomeModal';
import ServerFormModal from '@/components/servers/ServerFormModal';
import CommandPalette from '@/components/common/CommandPalette';
import 'flag-icons/css/flag-icons.min.css';

interface NavItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  desktopOnly?: boolean;
  hideForViewer?: boolean;
}

const INFRA_ITEMS: NavItem[] = [
  { key: '/servers', label: '服务器', icon: Server },
  { key: '/nodes', label: '节点管理', icon: Network },
  { key: '/nodes-v2', label: '节点拓扑', icon: Share2, desktopOnly: true },
  { key: '/external-nodes', label: '外部节点', icon: Download },
];

const DELIVERY_ITEMS: NavItem[] = [
  { key: '/subscriptions', label: '订阅管理', icon: Link2 },
  { key: '/usage', label: '使用观测', icon: Activity, hideForViewer: true },
  { key: '/recommends', label: '服务器推荐', icon: Star },
  { key: '/audit-logs', label: '审计日志', icon: ScrollText },
];

const SETTINGS_ITEMS: NavItem[] = [
  { key: '/settings/cloudflare', label: 'Cloudflare DNS', icon: Cloud },
  { key: '/settings/wxwork', label: '企业微信', icon: MessageSquare },
  { key: '/settings/openrouter', label: 'OpenRouter', icon: Cpu },
  { key: '/settings/recommends', label: '服务器推荐', icon: Star },
  { key: '/settings/account', label: '账户安全', icon: ShieldCheck },
];

const ADMIN_ITEMS: NavItem[] = [
  { key: '/users', label: '用户管理', icon: Users },
  { key: '/invite-codes', label: '邀请码', icon: KeyRound },
];

const PATH_LABELS: Record<string, string> = {
  '/servers': '服务器',
  '/nodes': '节点管理',
  '/nodes-v2': '节点拓扑',
  '/external-nodes': '外部节点',
  '/subscriptions': '订阅管理',
  '/usage': '使用观测',
  '/recommends': '服务器推荐',
  '/audit-logs': '审计日志',
  '/users': '用户管理',
  '/invite-codes': '邀请码',
  '/settings': '系统设置',
  '/settings/cloudflare': 'Cloudflare DNS',
  '/settings/wxwork': '企业微信',
  '/settings/openrouter': 'OpenRouter',
  '/settings/recommends': '服务器推荐管理',
  '/settings/account': '账户安全',
};

const ROUTE_KEYS = Object.keys(PATH_LABELS).filter((k) => k !== '/settings');

const MOBILE_TABS = [
  { key: '/servers', icon: Server, label: '服务器' },
  { key: '/nodes', icon: Network, label: '节点' },
  { key: '/subscriptions', icon: Link2, label: '订阅' },
  { key: '/settings/account', icon: User, label: '我的' },
];

const THEME_OPTIONS: { key: ThemeMode; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { key: 'light', label: '亮色', icon: Sun },
  { key: 'dark', label: '暗色', icon: Moon },
  { key: 'system', label: '跟随系统', icon: Monitor },
];

const ROLE_LABELS: Record<string, string> = {
  ADMIN: '管理员',
  OPERATOR: '运维',
  VIEWER: '订阅',
};

function BrandMark() {
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-[var(--np-accent-solid-bg)] text-white">
      <svg viewBox="0 0 24 24" className="size-4" fill="none" aria-hidden="true">
        <path d="M5 17L10 7L15 14L19 6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="5" cy="17" r="2" fill="currentColor" />
        <circle cx="19" cy="6" r="2" fill="currentColor" />
      </svg>
    </span>
  );
}

const MENU_POPUP_CLASS =
  'z-[1100] min-w-[168px] overflow-hidden rounded-[8px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] p-1 transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] outline-none data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0';

const MENU_ITEM_CLASS =
  'flex cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-[var(--np-text-secondary)] outline-none transition-colors duration-100 data-[highlighted]:bg-[var(--np-bg-surface-2)] data-[highlighted]:text-[var(--np-text-primary)]';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, token, logout } = useAuthStore();
  const { mode, resolvedMode, setMode } = useThemeMode();
  const { isMobile } = useIsMobile();

  const [hydrated, setHydrated] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(() => pathname?.startsWith('/settings') ?? false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [addServerOpen, setAddServerOpen] = useState(false);

  useEffect(() => {
    setHydrated(true);
    if (localStorage.getItem('showWelcome') === '1') {
      localStorage.removeItem('showWelcome');
      setWelcomeOpen(true);
    }
  }, []);

  useEffect(() => {
    if (hydrated && !token) router.replace('/login');
  }, [hydrated, token, router]);

  useEffect(() => {
    if (pathname?.startsWith('/settings')) {
      setSettingsOpen(true);
    }
  }, [pathname]);

  if (!hydrated || !token) return null;

  // 选中态取最长前缀匹配（详情页高亮列表菜单）
  const selectedKey =
    ROUTE_KEYS
      .filter((k) => pathname === k || pathname.startsWith(k + '/'))
      .sort((a, b) => b.length - a.length)[0] ?? pathname;

  const isSettingsActive = selectedKey.startsWith('/settings');

  // 面包屑
  const segments = pathname.split('/').filter(Boolean);
  const breadcrumbs = segments.map((_, i) => {
    const path = '/' + segments.slice(0, i + 1).join('/');
    return {
      path,
      label: PATH_LABELS[path] ?? '详情',
      isLast: i === segments.length - 1,
    };
  });

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      /* 本地状态仍需清除 */
    }
    logout();
    toast.success('已退出登录');
    router.push('/login');
  };

  const filterNav = (items: NavItem[]) =>
    items.filter(
      (item) => (!isMobile || !item.desktopOnly) && (user?.role !== 'VIEWER' || !item.hideForViewer),
    );

  const visibleInfra = filterNav(INFRA_ITEMS);
  const visibleDelivery = filterNav(DELIVERY_ITEMS);
  const roleLabel = user?.role ? ROLE_LABELS[user.role] ?? user.role : '';
  const ActiveThemeIcon = mode === 'system' ? Monitor : resolvedMode === 'dark' ? Moon : Sun;
  const themeLabel = THEME_OPTIONS.find((t) => t.key === mode)?.label ?? '主题';

  const renderNavLink = (item: NavItem, isCollapsed: boolean, nested = false) => {
    const Icon = item.icon;
    const active = selectedKey === item.key;
    return (
      <Link
        key={item.key}
        href={item.key}
        role="menuitem"
        aria-label={isCollapsed ? item.label : undefined}
        aria-current={active ? 'page' : undefined}
        title={isCollapsed ? item.label : undefined}
        onClick={() => setDrawerOpen(false)}
        className={cn(
          'relative flex h-8 items-center rounded-[6px] text-[13px] font-medium no-underline transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
          isCollapsed ? 'mx-auto w-9 justify-center' : nested ? 'pl-8 pr-2.5 gap-2.5' : 'px-2.5 gap-2.5',
          active
            ? 'bg-[var(--np-bg-surface-2)] text-[var(--np-text-primary)]'
            : 'text-[var(--np-text-secondary)] hover:bg-[var(--np-bg-surface-2)]/70 hover:text-[var(--np-text-primary)]',
        )}
      >
        {active && !isCollapsed && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 bottom-1.5 left-0 w-[2px] rounded-full bg-[var(--np-accent)]"
          />
        )}
        <Icon
          className={cn(
            'size-4 shrink-0',
            active ? 'text-[var(--np-accent)]' : 'text-[var(--np-text-muted)]',
          )}
          strokeWidth={1.75}
        />
        {!isCollapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  const renderRailContent = (isCollapsed: boolean, showCmdk: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand row: matches 56px top bar */}
      <div
        className={cn(
          'flex h-[56px] shrink-0 items-center border-b border-[var(--np-border-subtle)]',
          isCollapsed ? 'justify-center px-2' : 'justify-between px-3.5',
        )}
      >
        <Link
          href="/servers"
          onClick={() => setDrawerOpen(false)}
          className="flex min-w-0 items-center gap-2.5 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]"
        >
          <BrandMark />
          {!isCollapsed && (
            <span className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[var(--np-text-primary)]">
              NextPanel
            </span>
          )}
        </Link>
        {isMobile && (
          <button
            type="button"
            aria-label="关闭导航菜单"
            onClick={() => setDrawerOpen(false)}
            className="flex size-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--np-text-muted)] transition-colors hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)]"
          >
            <X className="size-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Rail Cmd+K trigger (exactly one mounted instance across desktop/mobile) */}
      {showCmdk && (
        <div className={cn('shrink-0 pt-2.5 pb-1', isCollapsed ? 'px-2' : 'px-2.5')}>
          <CommandPalette compact={isCollapsed} />
        </div>
      )}

      {/* Navigation groups */}
      <nav
        aria-label="主导航"
        className="flex-1 overflow-y-auto px-2 py-2"
      >
        <div role="menu" aria-label="主导航菜单" className="flex flex-col gap-3">
          {/* Group 1: Infrastructure */}
          <div className="flex flex-col gap-0.5">
            {!isCollapsed && (
              <div className="px-2.5 pb-1 text-[11.5px] font-medium tracking-[0.01em] text-[var(--np-text-muted)]">
                基础设施
              </div>
            )}
            {visibleInfra.map((item) => renderNavLink(item, isCollapsed))}
          </div>

          {/* Group 2: Delivery & Observability */}
          <div className="flex flex-col gap-0.5">
            {!isCollapsed && (
              <div className="px-2.5 pb-1 text-[11.5px] font-medium tracking-[0.01em] text-[var(--np-text-muted)]">
                分发与观测
              </div>
            )}
            {visibleDelivery.map((item) => renderNavLink(item, isCollapsed))}
          </div>

          {/* Group 3: System Settings */}
          <div className="flex flex-col gap-0.5">
            {!isCollapsed && (
              <div className="px-2.5 pb-1 text-[11.5px] font-medium tracking-[0.01em] text-[var(--np-text-muted)]">
                配置
              </div>
            )}
            {isCollapsed ? (
              <Menu.Root>
                <Menu.Trigger
                  aria-label="系统设置"
                  title="系统设置"
                  className={cn(
                    'mx-auto flex h-8 w-9 cursor-pointer items-center justify-center rounded-[6px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
                    isSettingsActive
                      ? 'bg-[var(--np-bg-surface-2)] text-[var(--np-accent)]'
                      : 'text-[var(--np-text-muted)] hover:bg-[var(--np-bg-surface-2)]/70 hover:text-[var(--np-text-primary)]',
                  )}
                >
                  <Settings className="size-4" strokeWidth={1.75} />
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner side="right" align="start" sideOffset={8} className="z-[1100]">
                    <Menu.Popup className={MENU_POPUP_CLASS} style={{ boxShadow: 'var(--np-shadow-overlay)' }}>
                      <div className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-medium text-[var(--np-text-muted)]">
                        系统设置
                      </div>
                      {SETTINGS_ITEMS.map((sub) => {
                        const SubIcon = sub.icon;
                        return (
                          <Menu.Item
                            key={sub.key}
                            onClick={() => router.push(sub.key)}
                            className={cn(
                              MENU_ITEM_CLASS,
                              selectedKey === sub.key && 'bg-[var(--np-bg-surface-2)] text-[var(--np-text-primary)]',
                            )}
                          >
                            <SubIcon className="size-3.5 shrink-0 text-[var(--np-text-muted)]" strokeWidth={1.75} />
                            <span>{sub.label}</span>
                          </Menu.Item>
                        );
                      })}
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            ) : (
              <>
                <button
                  type="button"
                  aria-expanded={settingsOpen}
                  onClick={() => setSettingsOpen((prev) => !prev)}
                  className={cn(
                    'flex h-8 w-full cursor-pointer items-center justify-between rounded-[6px] px-2.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
                    isSettingsActive && !settingsOpen
                      ? 'bg-[var(--np-bg-surface-2)] text-[var(--np-text-primary)]'
                      : 'text-[var(--np-text-secondary)] hover:bg-[var(--np-bg-surface-2)]/70 hover:text-[var(--np-text-primary)]',
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Settings
                      className={cn(
                        'size-4 shrink-0',
                        isSettingsActive ? 'text-[var(--np-accent)]' : 'text-[var(--np-text-muted)]',
                      )}
                      strokeWidth={1.75}
                    />
                    <span>系统设置</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'size-3.5 text-[var(--np-text-muted)] transition-transform duration-150',
                      settingsOpen ? 'rotate-0' : '-rotate-90',
                    )}
                    strokeWidth={1.75}
                  />
                </button>
                {settingsOpen && (
                  <div className="mt-0.5 flex flex-col gap-0.5">
                    {SETTINGS_ITEMS.map((item) => renderNavLink(item, false, true))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Group 4: Admin */}
          {user?.role === 'ADMIN' && (
            <div className="flex flex-col gap-0.5 border-t border-[var(--np-border-subtle)] pt-3">
              {!isCollapsed && (
                <div className="px-2.5 pb-1 text-[11.5px] font-medium tracking-[0.01em] text-[var(--np-text-muted)]">
                  管理员
                </div>
              )}
              {ADMIN_ITEMS.map((item) => renderNavLink(item, isCollapsed))}
            </div>
          )}
        </div>
      </nav>

      {/* Bottom-docked Theme Switcher & User/Role Menu */}
      <div className="shrink-0 border-t border-[var(--np-border-subtle)] p-2">
        <div className="flex flex-col gap-1">
          <Menu.Root>
            <Menu.Trigger
              aria-label="切换主题"
              title={isCollapsed ? `主题：${themeLabel}` : undefined}
              className={cn(
                'flex h-8 cursor-pointer items-center rounded-[6px] text-[12.5px] font-medium text-[var(--np-text-secondary)] transition-colors duration-150 hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
                isCollapsed ? 'mx-auto w-9 justify-center' : 'w-full justify-between px-2.5',
              )}
            >
              <span className="flex items-center gap-2.5 truncate">
                <ActiveThemeIcon className="size-4 shrink-0 text-[var(--np-text-muted)]" strokeWidth={1.75} />
                {!isCollapsed && <span className="truncate">主题 · {themeLabel}</span>}
              </span>
              {!isCollapsed && <ChevronRight className="size-3.5 shrink-0 text-[var(--np-text-muted)]" strokeWidth={1.75} />}
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner
                side={isMobile ? 'top' : 'right'}
                align="end"
                sideOffset={8}
                className="z-[1100]"
              >
                <Menu.Popup className={MENU_POPUP_CLASS} style={{ boxShadow: 'var(--np-shadow-overlay)' }}>
                  <Menu.RadioGroup value={mode} onValueChange={(v) => setMode(v as ThemeMode)}>
                    {THEME_OPTIONS.map((opt) => {
                      const OptIcon = opt.icon;
                      return (
                        <Menu.RadioItem
                          key={opt.key}
                          value={opt.key}
                          closeOnClick
                          className={cn(MENU_ITEM_CLASS, 'justify-between')}
                        >
                          <span className="flex items-center gap-2">
                            <OptIcon className="size-3.5 shrink-0 text-[var(--np-text-muted)]" strokeWidth={1.75} />
                            <span>{opt.label}</span>
                          </span>
                          <Menu.RadioItemIndicator className="text-[var(--np-accent)]">
                            <Check className="size-3.5" strokeWidth={2} />
                          </Menu.RadioItemIndicator>
                        </Menu.RadioItem>
                      );
                    })}
                  </Menu.RadioGroup>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>

          <Menu.Root>
            <Menu.Trigger
              aria-label="账户菜单"
              title={isCollapsed ? user?.username ?? '账户' : undefined}
              className={cn(
                'flex cursor-pointer items-center rounded-[6px] transition-colors duration-150 hover:bg-[var(--np-bg-surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]',
                isCollapsed ? 'mx-auto size-9 justify-center' : 'w-full gap-2.5 px-2 py-1.5 text-left',
              )}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[var(--np-border-default)] bg-[var(--np-bg-surface-1)] text-[12px] font-semibold text-[var(--np-text-primary)]">
                {user?.username?.[0]?.toUpperCase() ?? <User className="size-3.5" strokeWidth={1.75} />}
              </span>
              {!isCollapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium leading-tight text-[var(--np-text-primary)]">
                    {user?.username}
                  </span>
                  {roleLabel && (
                    <span className="mt-0.5 block truncate text-[11.5px] leading-tight text-[var(--np-text-muted)]">
                      {roleLabel}
                    </span>
                  )}
                </span>
              )}
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner
                side={isMobile ? 'top' : 'right'}
                align="end"
                sideOffset={8}
                className="z-[1100]"
              >
                <Menu.Popup className={MENU_POPUP_CLASS} style={{ boxShadow: 'var(--np-shadow-overlay)' }}>
                  <Menu.Item
                    onClick={() => {
                      setDrawerOpen(false);
                      router.push('/settings/account');
                    }}
                    className={MENU_ITEM_CLASS}
                  >
                    <Lock className="size-3.5 shrink-0 text-[var(--np-text-muted)]" strokeWidth={1.75} />
                    <span>账户安全</span>
                  </Menu.Item>
                  <Menu.Separator className="my-1 h-px bg-[var(--np-border-subtle)]" />
                  <Menu.Item
                    onClick={() => void handleLogout()}
                    className={cn(MENU_ITEM_CLASS, 'text-[var(--np-status-error)] data-[highlighted]:text-[var(--np-status-error)]')}
                  >
                    <LogOut className="size-3.5 shrink-0" strokeWidth={1.75} />
                    <span>退出登录</span>
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--np-bg-canvas)] text-[var(--np-text-primary)]">
      {/* Desktop Collapsible Dimmed Rail (228px / 56px) */}
      {!isMobile && (
        <aside
          className={cn(
            'sticky top-0 z-[95] h-screen shrink-0 border-r border-[var(--np-border-default)] bg-[var(--np-bg-shell)] transition-[width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]',
            collapsed ? 'w-[56px]' : 'w-[228px]',
          )}
        >
          {renderRailContent(collapsed, true)}
        </aside>
      )}

      {/* Mobile Navigation Drawer (Base UI Dialog) */}
      <Dialog.Root open={isMobile && drawerOpen} onOpenChange={setDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[1000] bg-black/40 transition-opacity duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
          <Dialog.Popup className="fixed inset-y-0 left-0 z-[1001] w-[260px] max-w-[82vw] border-r border-[var(--np-border-default)] bg-[var(--np-bg-shell)] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] outline-none data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full">
            <Dialog.Title className="sr-only">导航菜单</Dialog.Title>
            {renderRailContent(false, false)}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact 56px Sticky Top Header (locked contract with PageHeader top: 56) */}
        <header className="np-page-header sticky top-0 z-[100] flex h-[56px] shrink-0 items-center justify-between gap-3 px-3 md:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {isMobile ? (
              <button
                type="button"
                aria-label="打开导航菜单"
                onClick={() => setDrawerOpen(true)}
                className="flex size-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--np-text-secondary)] transition-colors hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]"
              >
                <MenuIcon className="size-4.5" strokeWidth={1.75} />
              </button>
            ) : (
              <button
                type="button"
                aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
                title={collapsed ? '展开侧栏' : '收起侧栏'}
                onClick={() => setCollapsed((prev) => !prev)}
                className="flex size-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--np-text-secondary)] transition-colors hover:bg-[var(--np-bg-surface-2)] hover:text-[var(--np-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--np-accent)]"
              >
                {collapsed ? (
                  <PanelLeftOpen className="size-4" strokeWidth={1.75} />
                ) : (
                  <PanelLeftClose className="size-4" strokeWidth={1.75} />
                )}
              </button>
            )}

            {isMobile ? (
              <span className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--np-text-primary)]">
                {breadcrumbs[breadcrumbs.length - 1]?.label ?? 'NextPanel'}
              </span>
            ) : (
              <nav aria-label="面包屑" className="flex min-w-0 items-center gap-1.5 text-[13px]">
                {breadcrumbs.map((crumb, idx) => (
                  <span key={crumb.path} className="flex min-w-0 items-center gap-1.5">
                    {idx > 0 && (
                      <ChevronRight className="size-3.5 shrink-0 text-[var(--np-text-muted)]" strokeWidth={1.75} />
                    )}
                    {crumb.isLast || crumb.path === '/settings' ? (
                      <span
                        className={cn(
                          'truncate',
                          crumb.isLast
                            ? 'font-medium text-[var(--np-text-primary)]'
                            : 'text-[var(--np-text-muted)]',
                        )}
                      >
                        {crumb.label}
                      </span>
                    ) : (
                      <Link
                        href={crumb.path}
                        className="truncate text-[var(--np-text-muted)] no-underline transition-colors hover:text-[var(--np-text-primary)]"
                      >
                        {crumb.label}
                      </Link>
                    )}
                  </span>
                ))}
              </nav>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isMobile && <CommandPalette compact />}
          </div>
        </header>

        {/* Main Content Canvas (padding matches PageHeader negative margins: 12px mobile / 24px desktop) */}
        <main className="flex-1 bg-[var(--np-bg-canvas)]">
          <div className="mx-auto max-w-[1600px] p-3 pb-[88px] md:p-6 md:pb-6">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      {isMobile && (
        <nav
          aria-label="快捷导航"
          className="np-page-header fixed inset-x-0 bottom-0 z-[100] flex border-t border-b-0 border-[var(--np-border-subtle)] pb-[env(safe-area-inset-bottom)]"
        >
          {MOBILE_TABS.map((tab) => {
            const TabIcon = tab.icon;
            const active = selectedKey === tab.key;
            return (
              <Link
                key={tab.key}
                href={tab.key}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 no-underline transition-colors duration-150',
                  active ? 'text-[var(--np-accent)]' : 'text-[var(--np-text-muted)]',
                )}
              >
                <TabIcon className="size-5" strokeWidth={active ? 2 : 1.75} />
                <span className="text-[11.5px] font-medium leading-tight">{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      )}

      <WelcomeModal
        open={welcomeOpen}
        onClose={() => setWelcomeOpen(false)}
        onAddServer={() => setAddServerOpen(true)}
      />
      <ServerFormModal
        open={addServerOpen}
        initialValues={null}
        onClose={() => setAddServerOpen(false)}
        onSuccess={(server) => {
          setAddServerOpen(false);
          if (server?.id) {
            router.push(`/servers?install=${server.id}`);
          }
        }}
      />
    </div>
  );
}
