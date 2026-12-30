# NextPanel 设计系统与前端规范（DESIGN.md）

> **权威契约**：本文件是 NextPanel 前端所有人工与 AI Agent PR 的唯一视觉与交互约束。修改 `apps/web/src/**` 前必须先遵守本文；背景调研与实测依据见 [docs/frontend-redesign-2026/README.md](./docs/frontend-redesign-2026/README.md)。
>
> **品牌定位**：面向长时间运维值守的 **中文优先、亮暗双主题** 多协议代理与服务器基础设施控制面——追求 Linear / Vercel Geist / Cloudflare Kumo 的精密克制与高信噪比，而非消费级营销页的炫光装饰。

---

## 1. 已拍板的架构与技术栈决策（Stages 0–6）

1. **演进路线（C → B 渐进迁移）**：Tailwind CSS v4 + shadcn/ui + TanStack Table + Lucide + 保留 **Recharts 3.7** 与 **`@xyflow/react` 12** + 新增 **`@dagrejs/dagre`**；Stage 5 彻底卸载 Ant Design。
2. **无头组件底座**：采用 **Base UI**（`shadcn/ui` 2026 默认底座，配合按需精选 `coss ui` / `Kibo UI`），**不使用 Radix 默认模板**。
3. **框架升级隔离**：Next.js 15 → 16 与 React 19.3 升级严格隔离在 **Stage 6** 独立 PR；在此之前（当前 `react ^19.0.0`）**严禁使用 `<ViewTransition>` 或 `motion/react` `AnimateView`**。
4. **统一视觉契约**：以本仓库根目录 `DESIGN.md` 为最高规范，配合 `shadcn` MCP 与 Playwright `toHaveScreenshot`（1440×900 & 390×844 亮/暗双主题）防回归。
5. **地理地图组件**：`/servers` 可选「地图视图」采用懒加载 **`cobe` v2**（`next/dynamic`、`ssr: false`，支持球面 ↔ `flatten` 平面双态与链路弧线，`prefers-reduced-motion` 下暂停旋转并支持 WebGL 不可用 2D 降级），并搭配零运行时预编译 **`dotted-map`** 静态点阵 SVG（用于轻量展示与降级）。

### 明确反模式（Non-Goals / 禁止清单）

- **禁止全站毛玻璃 / Liquid Glass**：表格、KPI 卡、图表、`LogTerminal`、表单与拓扑节点必须 **100% 不透明**；哑光磨砂仅限吸顶 `<PageHeader>`、拓扑悬浮小工具条与 `Cmd+K` 弹层。
- **禁止霓虹光晕 / 营销炫技**：禁止 Magic UI 流光边框、Aceternity 3D 卡片、持续闪烁的常驻「在线」圆点、无休止爬行虚线或粒子背景。
- **禁止彩虹标签噪音（Tag Soup）**：停用 11 色高饱和哈希药丸；普通标签统一中性发丝边或低饱和浅底，单行最多展示 2–3 个并折叠 `+N`。
- **禁止外链 Favicon CDN 与系统 Emoji 状态**：禁止请求 Google `s2/favicons` 等外链；禁止在解锁矩阵或提示中使用 `✅/⚠️/❌/🚫` OS Emoji，统一改用矢量图标。
- **禁止过度图表化**：`/audit-logs`（审计与 SSH 输出）、`/users`（角色权限）、`/external-nodes`（URI 列表）必须保持高密度可扫描表格 + 等宽终端，仅允许顶部轻量筛选/汇总条。
- **禁止纯黑 `#000000` 暗底与纯白 `#FFFFFF` 正文**；禁止硬编码 Hex/RGBA 绕过 `--np-*` Token；禁止品牌主色（钴蓝）与「在线」（翡翠绿）撞色。
- **禁止在表格行内挂载多个 Recharts `<ResponsiveContainer>`**；单元格微图一律用 `<1 KB` 纯 CSS 或裸内联 SVG。

---

## 2. CSS 共存契约（Stages 0–4 过渡期）

在 Stage 5 卸载 Ant Design 之前，`apps/web/src/app/globals.css` **严禁**使用裸 `@import "tailwindcss";`，必须显式锁定层序，把 AntD 夹在 Preflight (`base`) 与工具类 (`utilities`) 之间：

```css
@layer theme, base, antd, components, utilities;

@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/preflight.css" layer(base);
@import "tailwindcss/utilities.css" layer(utilities);
```

- 在 `apps/web/src/app/layout.tsx` 使用 `@ant-design/nextjs-registry` 提供的 **`<AntdRegistry layer>`**（或对应 `@ant-design/cssinjs` `<StyleProvider layer>`，**二选一，避免双重嵌套**），保证 AntD v6 样式全部进入 `@layer antd`。
- Stage 5 移除 `antd` / `@ant-design/icons` / `@ant-design/nextjs-registry` 后，删除 `@layer antd` 并恢复标准 `@import "tailwindcss";`。
- 根滚动修复：`html, body` 仅设 `min-height: 100%; overflow-x: clip;`——**严禁** `height: 100%; overflow-x: hidden;`，避免撕裂文档滚动根导致 sticky `<PageHeader>` 失效。

---

## 3. 色彩与表面阶梯（OKLCH + 已验证 sRGB Hex 回退）

冷锌灰轨道（`H=260°`），暗色每层抬升 `ΔL ≈ +0.03–0.04`；亮色独立精调，非简单反相。以下全部 `--np-*` Token 与 `apps/web/src/app/globals.css` 逐字对齐，均已通过 sRGB 色域映射与 WCAG 2.2 AA 校验（**`surface-1` ≥ `5.12:1`，`surface-2` ≥ `4.64:1`，正文最高 `18.10:1`**）。

> 标注 `†` 者表示原始设计色值相对 sRGB 边界收拢过色度（Gamut-Mapped），或为满足 `surface-2` AA 对比度微调了明度；若未来调整 `L`/`C`/`H`，须同步更新 `globals.css` 并重跑对比度校验。

| Token | Light（OKLCH → Hex） | Dark（OKLCH → Hex） | 用途 / 实测对比度（`s1` / `s2`） |
| :--- | :--- | :--- | :--- |
| `--np-bg-shell` | `oklch(0.968 0.003 260)` · `#f3f4f6` | `oklch(0.135 0.006 260)` · `#07080b` | 降权侧栏轨道 / 外框 |
| `--np-bg-canvas` | `oklch(0.985 0.002 260)` · `#f9fafb` | `oklch(0.155 0.006 260)` · `#0b0c0f` | 主工作区画布 / 拓扑哑光底 |
| `--np-bg-surface-1` | `oklch(1.000 0.000 0)` · `#ffffff` | `oklch(0.185 0.007 260)` · `#111316` | **100% 不透明**：卡片、表格、输入框、拓扑节点 |
| `--np-bg-surface-2` | `oklch(0.962 0.004 260)` · `#f1f2f5` | `oklch(0.220 0.008 260)` · `#181b1e` | 表头、悬停行、内凹区、连线延迟胶囊 |
| `--np-bg-surface-3` | `oklch(1.000 0.000 0)` · `#ffffff` | `oklch(0.255 0.009 260)` · `#202327` | 浮层、Tooltip、`Cmd+K`、检查器 |
| `--np-bg-terminal` | `oklch(0.145 0.006 260)` · `#090a0d` | `oklch(0.115 0.006 260)` · `#040507` | `LogTerminal`（亮暗双主题均维持深底） |
| `--np-bg-chrome-glass` | `oklch(0.985 0.002 260 / 0.84)` | `oklch(0.155 0.006 260 / 0.82)` | 仅吸顶 `<PageHeader>` 与画布浮条（`blur(12px) saturate(140%)`） |
| `--np-border-subtle` | `oklch(0 0 0 / 0.06)` | `oklch(1 0 0 / 0.05)` | 行内分隔线、微分割 |
| `--np-border-default` | `oklch(0 0 0 / 0.09)` | `oklch(1 0 0 / 0.08)` | 卡片/输入框/侧栏/节点发丝边框 |
| `--np-border-strong` | `oklch(0 0 0 / 0.16)` | `oklch(1 0 0 / 0.15)` | 悬停边框、次级按钮 |
| `--np-text-primary` | `oklch(0.200 0.015 260)` · `#12161d` | `oklch(0.945 0.005 260)` · `#ebedf0` | 主文字（`18.10:1` / `15.87:1` `s1`） |
| `--np-text-secondary` | `oklch(0.430 0.016 260)` · `#4b5059` | `oklch(0.750 0.012 260)` · `#aaaeb6` | 正文与单元格（`8.10:1` / `8.38:1` `s1`） |
| `--np-text-muted` | `oklch(0.515 0.014 260)` · `#636870` | `oklch(0.625 0.012 260)` · `#83888f` | 时间戳/元信息（Light `5.63:1`/`5.04:1`；Dark `5.22:1`/`4.85:1`） |
| `--np-accent` | `oklch(0.52 0.192 258)` · `#0162d4` `†` | `oklch(0.66 0.165 258)` · `#4c91f5` | 钴蓝链接/焦点/选中（Light `5.67:1`/`5.08:1`；Dark `5.92:1`/`5.50:1`） |
| `--np-accent-solid-bg` | `oklch(0.52 0.192 258)` · `#0162d4` `†` | `oklch(0.545 0.185 258)` · `#186bd9` | 主 CTA 底色（配 `#ffffff` 实测 Light `5.67:1` / Dark `5.08:1`） |
| `--np-status-online` | `oklch(0.52 0.128 155)` · `#027e47` `†` | `oklch(0.71 0.155 155)` · `#38bd75` | 在线/健康/成功（Light `5.18:1`/`4.64:1`；Dark `7.73:1`/`7.18:1`） |
| `--np-status-warn` | `oklch(0.53 0.113 72)` · `#935f01` `†` | `oklch(0.78 0.145 78)` · `#eaaa36` | 降级/高延迟（Light `5.40:1`/`4.84:1`；Dark `9.15:1`/`8.50:1`） |
| `--np-status-error` | `oklch(0.53 0.195 25)` · `#c3222a` | `oklch(0.68 0.185 25)` · `#f5605b` | 离线/失败/超阈（Light `5.84:1`/`5.23:1`；Dark `5.95:1`/`5.52:1`） |
| `--np-status-info` | `oklch(0.52 0.11 235)` · `#01729f` `†` | `oklch(0.71 0.145 235)` · `#1caeee` | 部署中/同步中（Light `5.40:1`/`4.83:1`；Dark `7.41:1`/`6.89:1`，贴近 sRGB 边界） |
| `--np-status-idle` | `oklch(0.515 0.01 260)` · `#64686d` `†` | `oklch(0.62 0.01 260)` · `#83868c` | 停用/未知（Light `5.63:1`/`5.04:1`；Dark `5.12:1`/`4.76:1`） |
| `--np-shadow-card` | `0 1px 2px oklch(0 0 0 / 0.04)` | `none`（仅靠发丝边） | 基础卡片层级 |
| `--np-shadow-overlay` | `0 8px 24px -4px oklch(0 0 0 / 0.10), 0 0 0 1px oklch(0 0 0 / 0.06)` | `0 16px 36px -6px oklch(0 0 0 / 0.55), inset 0 1px 0 oklch(1 0 0 / 0.06)` | 弹窗、浮层、`Cmd+K` |

> **Stage 0 过渡保留值（待 Stage 1 迁完 `tokens.ts` 后切换）**：`globals.css` 现阶段刻意保留 `body` 背景 `#fafafa` / `#0a0a0b` 以及 `::selection` / `.np-sidebar` 激活条的 `#1677ff`，以确保未迁移 AntD 页面平滑衔接。

### 图表色板（`--chart-1..5`，色盲友好顺序）与热力延迟色阶

| Token | Light（OKLCH → Hex） | Dark（OKLCH → Hex） | 语义顺序 |
| :--- | :--- | :--- | :--- |
| `--chart-1` | `oklch(0.52 0.18 258)` · `#1364ce` | `oklch(0.67 0.155 258)` · `#5595f3` | 钴蓝（主指标 / 下行） |
| `--chart-2` | `oklch(0.53 0.099 175)` · `#047e68` `†` | `oklch(0.71 0.133 175)` · `#07bc9d` | 青绿（次指标 / 上行） |
| `--chart-3` | `oklch(0.53 0.111 75)` · `#916102` `†` | `oklch(0.78 0.145 78)` · `#eaaa36` | 琥珀（预警 / p95） |
| `--chart-4` | `oklch(0.52 0.175 305)` · `#8146b8` | `oklch(0.69 0.165 305)` · `#b37dec` | 紫（辅助序列） |
| `--chart-5` | `oklch(0.54 0.185 25)` · `#c32f32` | `oklch(0.68 0.185 25)` · `#f5605b` | 玫红（异常 / p99） |

**热力延迟单元格（`3×3` 运营商延迟 & `24h×7d` 流量矩阵）**：使用 **`color-mix(in srgb, var(--np-bg-surface-1), <状态色> <比例>)`**——Light 底色混入 `12%`（超时 `16%`）、Dark 混入 `16%`（超时 `22%`）。**严禁改用 `color-mix(in oklch, var(--np-bg-surface-1), ...)`**：Light `oklch(1 0 0)` 带隐式红相 `0°`、Dark `oklch(0.185 0.007 260)` 带蓝相 `260°`，按 `oklch` 插值会把绿/琥珀/钴蓝拉偏成粉红或紫色。**格内数字强制使用 `--np-text-primary`**（实测对比度 **`12.04:1–15.38:1`**），禁止用彩色文字叠在彩色浅底上：

| Token | Light（Hex 回退 / `color-mix` / 对比度） | Dark（Hex 回退 / `color-mix` / 对比度） | 含义 |
| :--- | :--- | :--- | :--- |
| `--np-heat-good` | `#e4efe7` / `var(--np-status-online) 12%`（`15.38:1`） | `#1a2a24` / `var(--np-status-online) 16%`（`12.75:1`） | `< 50ms` |
| `--np-heat-warn` | `#f2ebe3` / `var(--np-status-warn) 12%`（`15.33:1`） | `#2e281f` / `var(--np-status-warn) 16%`（`12.43:1`） | `50–150ms` |
| `--np-heat-high` | `#fce7e4` / `var(--np-status-error) 12%`（`15.23:1`） | `#312021` / `var(--np-status-error) 16%`（`13.19:1`） | `> 150ms` |
| `--np-heat-timeout` | `#fbdfdc` / `var(--np-status-error) 16%`（`14.35:1`） | `#3d2425` / `var(--np-status-error) 22%`（`12.04:1`） | 超时 / 丢包 |
| `24h×7d` 流量强度 | 5 级钴蓝阶梯（空观测槽位用 `--np-bg-surface-2` 留白区分，不代表零流量） | 同左 | 观测热力格 |

---

## 4. 排版系统（Latin + CJK 混排）

```css
--font-sans: var(--font-inter), "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Hiragino Sans GB", "Microsoft YaHei UI", "Noto Sans SC", system-ui, sans-serif;
--font-mono: var(--font-mono-latin, "Geist Mono", "JetBrains Mono"), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
```

- **绑定要求**：`body` 必须显式设置 `font-family: var(--font-sans);` 与 `font-variant-numeric: tabular-nums;`，杜绝回退至 `Times`。`Inter` 启用 `font-feature-settings: "cv01" 1, "ss03" 1, "tnum" 1;`。
- **中文墨量与底线**：中文标题字重上限 **`600`**（禁 `700/800`）；字号硬底线 **`11.5–12px`**；`12px` 中文表头字距 `+0.01em`（禁负字距）；正文行高 `1.5–1.6`。
- **`text-autospace`**：正文/标题/描述启用 `text-autospace: normal;`（Chrome 140+ / Firefox 145+ / Safari 18.4+ 渐进增强）；`code`、`pre`、`kbd`、`samp`、IP、域名、输入框与 `LogTerminal` 强制 `text-autospace: no-autospace; font-variant-ligatures: none;`。
- **等宽强制场景**：IP、端口、延迟 `ms`、速率、字节、UUID、`correlationId`、时间戳与 KPI 大数字全部 `tabular-nums`。
- **字体体积护栏**：继续复用自托管 `InterVariable.woff2`（352 KB）；`Maple Mono SC`（2:1 中西对齐）**仅限 `LogTerminal` 按需懒加载评估**，禁入主包。

---

## 5. 布局、圆角、状态语法与检查器

- **壳层骨架**：可折叠降权侧栏（`228px` 展开 / `56px` 收起，`1px` 右发丝线）+ `52–56px` 吸顶哑光 `<PageHeader>`。**`<PageHeader>` 必须直铺画布，严禁包裹进 `<AppCard>` / `<Card>`**（对齐 `/usage`）。
- **圆角统一刻度（4px 基准栅格）**：微元件 `4px`（进度条、`<kbd>`）· 控件 `6px`（按钮、输入框、Nav 项）· 容器 `8px`（卡片、表格框、拓扑节点、`LogTerminal`）· 弹层 `10–12px`（Modal、`Cmd+K`）· 药丸 `9999px`（仅状态点、短状态徽章、头像）。废弃 `14px` / `18px` 臃肿圆角。
- **表格与卡片密度**：运维表行高 `40–44px`（日志表 `36px`）；数值列右对齐、文本列左对齐；1440×900 视口下 `/servers` 与 `/nodes` 的 `操作` 列**严禁溢出裁切**；卡片网格一律 `height: 100%` 等高对齐。
- **统一状态语法**：**`6px` 圆点 + 简洁中文标签**（严禁纯色无文案）。**脉冲动画仅限进行中态（`部署中` / `卸载中` / `检测中`）**，常驻 `在线` 严禁闪烁。
- **右侧检查器抽屉**：节点详情、SSE `DeployDrawer`（`520–720px` 可调宽）、`ConfigSnapshot` 差异、`AuditLog ↔ OperationLog`（`correlationId`）统一用停靠式右侧抽屉，禁止浮在 `/nodes-v2` 拓扑画布中央遮挡节点。

---

## 6. 动效与无障碍护栏

- **时长与曲线**：悬停/按压 `100–150ms`、浮层/复制反馈 `125–200ms`、抽屉/弹层进入 `200–240ms` / 退出 `160–180ms`；统一 `cubic-bezier(0.23, 1, 0.32, 1)` 或 `cubic-bezier(0.16, 1, 0.3, 1)`（禁 `ease-in` 入场，弹层自 `scale(0.96)` 起跳，禁 `scale(0)`）。
- **Motion 封装**：交互动画采用 CSS 过渡 + `motion/react` `LazyMotion`（`<MotionConfig reducedMotion="user">`）；禁止轮询刷新时数值从 `0` 递增滚动。
- **React 19.3 门控**：在 Stage 6 确认升级至 React ≥ 19.3 前，**禁止引入 `<ViewTransition>` 或 `AnimateView`**；启用后必须同步在 `@media (prefers-reduced-motion: reduce)` 中将 `::view-transition-old/new/group(*)` 时长清零。
- **系统偏好兜底**：全局必须提供 `@media (prefers-reduced-motion: reduce)`（覆盖状态脉冲、页切换、过渡、地图旋转）与 `@media (prefers-reduced-transparency: reduce)`（将所有 `backdrop-filter` 吸顶/浮条退化为 100% 不透明实底）。
- **合规门槛**：WCAG 2.2 AA 为硬约束（正文 ≥ `4.5:1`，大字/非文本 UI/焦点环 ≥ `3:1`）；APCA `|Lc| ≥ 75` 作暗色正文感知复核参考。

---

## 7. 图形化控件与 API 边界护栏

1. **图表（Recharts 3.7 + shadcn `chart.tsx`）**：仅保留水平虚线网格（opacity `0.08–0.12`），删纵向网格；Y 轴预留 `56px` 防单位裁切，自动 `KB/s → MB/s`；X 轴配 `minTickGap`；同页多图共享 `syncId` 十字准星。
2. **拓扑（`@xyflow/react` 12 + `@dagrejs/dagre`）**：LR 自动层级布局；节点为 `220–260px` 不透明锌灰 3 行卡（旗帜+角色+状态点 / 名称+协议 / 等宽 `host:port`+延迟+微环）；悬停整链高亮、无关节点/边淡出至 `~30%`；仅选中/测速链路开启动态虚线。
3. **地图（`cobe` v2 + `dotted-map`）**：`cobe` v2 必须 `next/dynamic(..., { ssr: false })` 懒加载；`prefers-reduced-motion` 下暂停旋转或切 `flatten: 1`；WebGL 不可用时降级为预编译 `dotted-map` 2D SVG / 列表；`countryCode === null` 的未定位服务器须在底部药丸汇总展示（如「未定位 N 台」），禁止静默丢弃。
4. **解锁图标矩阵**：AI 服务（OpenAI / Claude / Gemini）用 **`@lobehub/icons`**；流媒体等用 **`simple-icons`**（注意：`simple-icons` 已移除 OpenAI，且须遵循商标规范）+ **Lucide** 回退。
5. **真实 API 边界（严禁造假指标）**：
   - `NodePreset.accessMode` 为**可选字段**（`apps/web/src/types/api.ts:44-45`，禁止凭域名推断保护态）——迷你 SVG 路径在 `undefined` 时渲染中性未知态；预设 4 维属性条必须标注「静态协议参考，非实测值」。
   - `CfOptimizationStatus.budget` 可空/可选——仪表须优雅显示「未配置」，禁止 `NaN`。
   - `UsageHistoryPoint.{upBytes,downBytes}` 为 **`string`（BigInt 序列化）**——安全转换 `Number(...)`，保留业务口径「空缺时段表示无已观测记录，不代表零流量；不用于计费」。
   - `UsageRow.actualEdgeIp` 在 `evidence: 'SERVER_CREDENTIAL'` 时为 `null`——禁止捏造边缘 IP 路径图。
   - 城市经纬度、历史 Ping 曲线、30 天 Uptime 心跳条、全局跨订阅 7 天流量总览当前**后端未提供**，不得用假数据填充。
   - 若参考 OpenStatus 视觉样式（AGPL-3.0），**只实现自有极简 CSS 药丸条**，严禁大段搬运源码。

---

## 8. Stage 0–6 执行总览契约

| 阶段 | 核心范围 | 退出门槛 |
| :--- | :--- | :--- |
| **Stage 0** | 本 `DESIGN.md`、Tailwind v4 `@layer` 隔离 + `<AntdRegistry layer>`、`globals.css` 滚动根/`body` 字体/OKLCH Token、11 页 `<PageHeader>` 上提、`ServerCard` 碰撞与 `dayjs` 修复、`AgentTokenModal`、`CommandPalette` `/usage`、渲染期 `message.error`、共享微原子准备 | `eslint` 0 警告、`pnpm build` 与 9 浏览器冒烟脚本全绿，未迁移页零视觉回归 |
| **Stage 1** | 壳层（侧栏/吸顶 Header/`cmdk`/`Sonner`）、双主题 `/login` + 极简拓扑插画、安装 `@number-flow/react`、修 `Grid.useBreakpoint()` SSR 闪烁 | 双主题 AA 对比度达标、移动端首屏无闪烁 |
| **Stage 2** | `/usage`（Recharts 堆叠柱/`24h×7d` 热力格）、`/servers/[id]`（`syncId` 双图/Sparkline/硬件瓦片/`IpCheckCard` 解锁矩阵+3×3 热力格+回程瀑布图）、`/recommends`（去外链 favicon） | 图表零重叠、离线无破图外发请求 |
| **Stage 3** | `/servers`（KPI Bento/三轨条/圆环 `ServerCard`/可选懒加载 `cobe` v2 + `dotted-map`）、`/nodes`（`DataTable`/预设 RadioCard/流量条/`NodePort` 映射/命名 Token 预览）、`/external-nodes`、`/subscriptions`（国旗聚类/CF 占比/额度仪表/`qrcode.react`） | 1440×900 表格 `操作` 列 100% 可见、0 横向溢出 |
| **Stage 4** | `/nodes-v2`（`@dagrejs/dagre` LR 布局、带迷你环不透明节点卡、悬停整链高亮、停靠式检查器、语义 MiniMap） | 无穿卡/无 S 弯、检查器不挡节点 |
| **Stage 5** | `/settings/*`、`/users`、`/invite-codes`、`/audit-logs`（动作筛选条+`LogTerminal`）、Base UI `ToggleGroup`/`Slider` 收口、迁移剩余 Playwright `ant-*` 行、**卸载 AntD 与 `@layer antd`** | `antd` 与 `.ant-` 引用归零、9/9 E2E 全绿、`@next/bundle-analyzer` 体积显著下降 |
| **Stage 6** | **独立 PR**：Next.js 15 → 16（Turbopack 默认）+ React 19.2/19.3，对齐 `@next/bundle-analyzer ^16.2.10`，按需试点 `<ViewTransition>` | Node ≥ 20.9、Turbopack 构建与全量回归全绿 |
