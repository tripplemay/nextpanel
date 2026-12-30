/**
 * NextPanel 自定义语义 token —— 用于 AntD 组件之外的场景：
 * 日志终端、图表、拓扑画布、侧边栏/头部布局、卡片阴影。
 *
 * 与根 DESIGN.md / globals.css `--np-*` 保持一致；
 * AntD 组件自身的颜色优先使用 `theme.useToken()`。
 *
 * CSS 场景（如 Topology.module.css）通过 `:global([data-theme='dark'])`
 * 选择器适配暗色，取值需与本文件保持一致。
 */

export type ResolvedTheme = 'light' | 'dark';

export interface NpTokens {
  /** 日志终端 */
  logBg: string;
  logText: string;
  logMuted: string;
  logError: string;
  logSuccess: string;
  /** 图表（recharts 网格线/坐标轴文字） */
  chartGrid: string;
  chartText: string;
  /** 节点拓扑画布与节点卡 */
  topologyBg: string;
  topologyNodeBg: string;
  topologyNodeBorder: string;
  /** 仪表盘布局表面 */
  sidebarBg: string;
  sidebarBorder: string;
  headerBg: string;
  contentBg: string;
  /** 卡片阴影（静态 / hover 抬升） */
  cardShadow: string;
  cardShadowHover: string;
}

export const lightTokens: NpTokens = {
  logBg: '#090a0d',
  logText: '#c9d1d9',
  logMuted: '#8b949e',
  logError: '#f85149',
  logSuccess: '#3fb950',
  chartGrid: '#f1f2f5',
  chartText: '#636870',
  topologyBg: '#f9fafb',
  topologyNodeBg: '#ffffff',
  topologyNodeBorder: 'rgba(0, 0, 0, 0.09)',
  sidebarBg: '#f3f4f6',
  sidebarBorder: 'rgba(0, 0, 0, 0.09)',
  headerBg: 'rgba(249, 250, 251, 0.84)',
  contentBg: '#f9fafb',
  cardShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
  cardShadowHover: '0 8px 24px -4px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(0, 0, 0, 0.06)',
};

export const darkTokens: NpTokens = {
  logBg: '#040507',
  logText: '#c9d1d9',
  logMuted: '#8b949e',
  logError: '#ff7b72',
  logSuccess: '#56d364',
  chartGrid: '#181b1e',
  chartText: '#83888f',
  topologyBg: '#0b0c0f',
  topologyNodeBg: '#111316',
  topologyNodeBorder: 'rgba(255, 255, 255, 0.08)',
  sidebarBg: '#07080b',
  sidebarBorder: 'rgba(255, 255, 255, 0.08)',
  headerBg: 'rgba(11, 12, 15, 0.82)',
  contentBg: '#0b0c0f',
  cardShadow: 'none',
  cardShadowHover: '0 16px 36px -6px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
};

export function getTokens(mode: ResolvedTheme): NpTokens {
  return mode === 'dark' ? darkTokens : lightTokens;
}
