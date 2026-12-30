import { theme, type ThemeConfig } from 'antd';
import type { ResolvedTheme } from './tokens';

/**
 * 由亮/暗模式构建 AntD ConfigProvider 主题。
 *
 * 与根 DESIGN.md / globals.css `--np-*` Token 保持一致：
 * 冷锌灰中性轨道（H=260°）、钴蓝主色（与在线翡翠绿区分）、
 * 发丝边框代替暗色重阴影、6px 控件圆角 / 8px 容器圆角、Inter + 现代中文栈。
 */

const FONT_FAMILY =
  "var(--font-inter), 'PingFang SC', 'HarmonyOS Sans SC', 'MiSans', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export function buildAntdTheme(mode: ResolvedTheme): ThemeConfig {
  const isDark = mode === 'dark';
  return {
    algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: isDark ? '#4c91f5' : '#0162d4',
      colorInfo: isDark ? '#4c91f5' : '#0162d4',
      colorSuccess: isDark ? '#38bd75' : '#027e47',
      colorWarning: isDark ? '#eaaa36' : '#935f01',
      colorError: isDark ? '#f5605b' : '#c3222a',
      fontFamily: FONT_FAMILY,
      fontSize: 14,
      fontWeightStrong: 600,
      borderRadius: 6,
      colorBgLayout: isDark ? '#0b0c0f' : '#f9fafb',
      ...(isDark
        ? {
            // 暗色：冷锌灰阶梯（surface-1 #111316 / surface-2 #181b1e / surface-3 #202327）
            colorBgContainer: '#111316',
            colorBgElevated: '#202327',
            colorBorder: '#242629',
            colorBorderSecondary: '#1d1f22',
            colorText: '#ebedf0',
            colorTextSecondary: '#aaaeb6',
            colorTextTertiary: '#83888f',
            colorTextQuaternary: '#83868c',
            colorFillAlter: '#181b1e',
          }
        : {
            // 亮色：冷锌灰表面（surface-1 #ffffff / surface-2 #f1f2f5）
            colorBgContainer: '#ffffff',
            colorBgElevated: '#ffffff',
            colorBorder: '#e8e8e8',
            colorBorderSecondary: '#f0f0f0',
            colorText: '#12161d',
            colorTextSecondary: '#4b5059',
            colorTextTertiary: '#636870',
            colorTextQuaternary: '#64686d',
            colorFillAlter: '#f1f2f5',
          }),
    },
    components: {
      Card: { borderRadiusLG: 8 },
      Menu: isDark
        ? {
            itemHeight: 36,
            itemBorderRadius: 6,
            darkItemBg: 'transparent',
            darkSubMenuItemBg: 'transparent',
            darkItemColor: '#aaaeb6',
            darkItemHoverBg: 'rgba(255, 255, 255, 0.06)',
            darkItemSelectedBg: 'rgba(76, 145, 245, 0.14)',
            darkItemSelectedColor: '#4c91f5',
          }
        : {
            itemHeight: 36,
            itemBorderRadius: 6,
            itemBg: 'transparent',
            subMenuItemBg: 'transparent',
            itemColor: '#4b5059',
            itemHoverBg: 'rgba(0, 0, 0, 0.04)',
            itemSelectedBg: 'rgba(1, 98, 212, 0.1)',
            itemSelectedColor: '#0162d4',
          },
      Table: isDark
        ? {
            headerBg: '#181b1e',
            headerSplitColor: 'transparent',
            borderColor: '#1d1f22',
            cellPaddingBlock: 10,
          }
        : {
            headerBg: '#f1f2f5',
            headerSplitColor: 'transparent',
            borderColor: '#f0f0f0',
            cellPaddingBlock: 10,
          },
      Button: {
        borderRadius: 6,
        primaryShadow: 'none',
        ...(isDark
          ? {
              // 暗色主按钮采用 --np-accent-solid-bg，确保白字对比度 >= 5.08:1
              colorPrimary: '#186bd9',
              colorPrimaryHover: '#2b7be5',
              colorPrimaryActive: '#1357b3',
              primaryColor: '#ffffff',
            }
          : {}),
      },
      Tabs: {
        horizontalMargin: '0 0 16px 0',
      },
    },
  };
}
