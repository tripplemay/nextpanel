# NextPanel 前端视觉审核、2026 设计规范与架构重构总方案

> **编制说明**：本报告汇总并交叉核验了三份只读专项研究（现状视觉与代码审核、2026 年底前沿视觉设计语言调研、开源技术栈与 AI 设计工作流选型），所有指标、行号、对比度与渲染截图均经独立复核。**本次全程严格只读，未修改 NextPanel 仓库任何源码。**
>
> - **目标仓库**：`/Users/yixingzhou/project/nextpanel`（重点范围：`apps/web/src/`、`scripts/tests/`）
> - **配套专项文档**：[ui-audit.md](./ui-audit.md)（现状审核） · [design-language-2026.md](./design-language-2026.md)（2026 视觉规范） · [stack-and-oss-scout.md](./stack-and-oss-scout.md)（基础栈选型） · [graphical-upgrade-map.md](./graphical-upgrade-map.md)（图形化替换清单） · [graphical-controls-scout.md](./graphical-controls-scout.md)（图形化控件库调研） · [audit-screenshots/](./audit-screenshots/)（21 张实测截图）
> - **当前基线**：`next ^15.1.3` / `react ^19.0.0` / `antd ^6.5.1` / `@xyflow/react ^12.10.2` / `recharts ^3.7.0` / `@tanstack/react-query ^5.62.16` / `zustand ^5.0.2` / `@next/bundle-analyzer ^16.2.10`（版本漂移待独立 PR 对齐）
> - **数据诚实性**：开源仓库 Star 数为 **2026 年底搜索快照近似值**（随时间波动，未直接核实处明确标注为“未核实”）；WCAG 2.x 对比度为精确相对亮度计算值。

---

## 执行摘要与现状核心结论

NextPanel 的前端并非“从零拼凑”，仓库已具备良好骨架（`ThemeContext`、`antd-theme.ts` 锌灰基调、`PageHeader`、`AppCard`、`LogTerminal`、`CommandPalette`、`EmptyState` 以及视觉上相当克制的 `/usage` 页面）。但**实时渲染截图与静态扫描同时暴露了 6 个 P0 级功能/可访问性缺陷，以及三套相互冲突的视觉方言**。

另一方面，静态基线盘点推翻了“因历史包袱太重而被迫锁死 Ant Design”的常规判断：**`apps/web/src/` 仅 14,031 行代码、0 个重型日期/级联/上传选择器、仅 2 处 `QRCode`、Playwright 浏览器测试仅 22 行依赖 `ant-*` 类名**。因此，**最优路线是执行“C → B”分阶段渐进迁移**：保留 AntD v6 过渡隔离，分 7 个可验证 PR（Stage 0–6）演进至 **Tailwind CSS v4 + shadcn/ui（Base UI）+ TanStack Table + Lucide + 保留 Recharts 3.7 与 `@xyflow/react` 12**，同时将 Next.js 15 → 16 与 React 升级隔离为独立 PR。

### 已核对量化基线（`apps/web/src/` 与 `scripts/tests/`）

| 指标 | 核定数值 | 口径与说明 |
| :--- | ---: | :--- |
| 前端源码文件 | **85 个代码文件** | **82 个 `.ts`/`.tsx`（14,031 LOC）+ 3 个 `.css`**；磁盘总计 90 个文件（另含 `InterVariable.woff2`、`icon.svg`、`apple-icon.png` 及 2 个 `.DS_Store`） |
| 依赖 `antd` / `@ant-design/*` 文件 | **62 / 82** | 集中于 `Typography`(40)、`Button`(37)、`Space`(29)、`Tag`(21)、`Select`(11)、`Modal`(11)、`Table`(8)、`Form`(8)、`Drawer`(5)；**`DatePicker`/`RangePicker`/`Calendar`/`Cascader`/`Transfer`/`TreeSelect`/`Upload` 均为 0**（仅 `CloudUploadOutlined` 图标名命中） |
| `QRCode` 使用处 | **2 处** | `subscriptions/page.tsx:116`、`NodeShareModal.tsx:64`（可直换 `qrcode.react`） |
| 内联 `style={{ ... }}` | **602 处** | 高发：`IpCheckCard.tsx`(59)、`subscriptions/page.tsx`(58)、`nodes/page.tsx`(39)、`servers/page.tsx`(35)、`AuthLayout.tsx`(25) |
| 硬编码颜色（`theme/` 之外） | **157 hex + 50 rgb/rgba** | 含 `theme/` 总计 216 hex + 62 rgb/rgba；重灾区：`Topology.module.css`(103)、`topology-utils.ts`(21)、`AuthLayout.tsx`(20)、`recommends/page.tsx`(18) |
| 裸 `<Card>` vs `<AppCard>` | **18 裸 / 31 `AppCard`** | `skeletons.tsx`(4)、`IpCheckCard.tsx`(3)、`settings/account`(3)、`AppCard.tsx`(2 封装)、`nodes-v2`(2)、`subscriptions`/`wxwork`/`openrouter`/`cloudflare`(各 1) |
| `<PageHeader>` 被关进 `<AppCard>`/`<Card>` | **11 个页面** | 吸顶失效、双重内边距、套娃边框（唯独 `/usage` 正确直铺画布） |
| 不同 `borderRadius` 取值 | **18+ 种** | 从 `0`、`2px`、`4px`、`6px`、`8px`、`10px !important`、`12px`、`14px` 到 `18px`、`999px` |
| 自定义 `boxShadow`（除 `tokens.cardShadow`） | **15 处** | 拓扑占 10 处（重阴影高达 `0 24px 70px`），`IpCheckCard`(3)，`layout`(1)，`AuthLayout`(1) |
| 裸 `<Empty>` / `<Spin>` | **14 文件 / 7 文件** | `<EmptyState>` 仅 9 处采用 |
| `prefers-reduced-motion` 规则 | **1 处** | 仅覆盖 `globals.css:111-115` 的 `.np-page-enter`，遗漏状态脉冲、过渡、图表与拓扑 |
| Playwright `ant-*` 选择器耦合 | **7/9 脚本、22 行、29 处命中** | `.ant-select-dropdown`×9、`.ant-select-item-option`×7、`.ant-collapse-header`×2、`.ant-modal-confirm-title`×2 及 9 个单项（含 `cf-xhttp-browser.py:129` 无前导点的 `ant-select-item-option-disabled`） |
| 自托管字体与静态 CSS | `InterVariable.woff2` 352 KB / CSS 66.8 KB | 字体已本地托管，但 `globals.css` 未将其绑定至 `body` |

> [!TIP]
> **速览结论**：即便暂不更换组件库，Stage 0–1 的基础修复（滚动根、`body` 字体、移动端卡片碰撞、11 页 `PageHeader` 上提、Recharts 边距与对比度、拓扑自动布局）即可消除当前几乎全部 P0 故障。

---

## 第一部分：当前前端视觉与架构全面审核

审核方法：全量静态扫描（85 代码文件）+ 精确 WCAG 2.x 相对亮度计算 + Playwright Chromium 在 `127.0.0.1:3418` 真实渲染预构建 `.next` 产物（合成 `/api/*` fixture，零控制台报错、零页面报错、审计结束已确认 3418 端口关闭），覆盖 1440×900 桌面与 390×844 移动双主题共 21 张截图。

### 1.1 P0 阻断级问题（布局裁切、渲染崩溃与严重对比度失效）

| 编号 | 问题 | 实测数据与源码位置 | 影响 |
| :--- | :--- | :--- | :--- |
| **P0-1** | **桌面 1440×900 主表格严重溢出，隐藏 `操作` 列** | [servers/page.tsx](../../apps/web/src/app/%28dashboard%29/servers/page.tsx#L693)（`scroll={{ x: 'max-content' }}`）：容器 `1122 px`，表格 `1240 px`（**+118 px**，`操作` 列完全消失）；[nodes/page.tsx](../../apps/web/src/app/%28dashboard%29/nodes/page.tsx#L576)：容器 `1088 px`，各分组表格 `1334 / 1262 / 1249 px`（**+246 / +174 / +161 px**，`连通性` 被截成 `连` / `3分` / `10:`，`操作` 完全不可见） | 核心增删改查入口不可达 |
| **P0-2** | **移动端 390×844 `ServerCard` 名称与 IP 零间距碰撞** | [ServerCard.tsx](../../apps/web/src/components/servers/ServerCard.tsx#L84-L103)：名称与 IP 两个 inline-flex `<Space>` 直接塞进普通 `<div>`，无纵向 flex 分隔。实测 `JP-Tokyo-Edge-02`：`nameRect.right = 210.45 px`，`ipRect.left = 210.45 px`，渲染为 `JP-Tokyo-Edge-0245.77.22.189 ●` | 移动端完全无法辨读 IP |
| **P0-3** | **滚动根容器被 `globals.css` 撕裂** | [globals.css](../../apps/web/src/app/globals.css#L7-L12)：`html, body { max-width: 100vw; overflow-x: hidden; height: 100%; }`。`/servers/srv-sg-1` 实测 `documentElement.scrollHeight = 900`，`body.scrollHeight = 2691` | 破坏 sticky 吸顶、滚屏截图与滚动锚定 |
| **P0-4** | **多处核心控件与状态文本 WCAG 2.x AA 失格** | 见下表 1.2（白字绿底 `2.27:1`、亮色警告文字 `1.90:1`、图表刻度暗色 `2.38:1`、亮色 `#a1a1aa` `2.56:1`、拓扑空态文字 `2.51:1`） | 弱光/强光与色弱用户均难辨读 |
| **P0-5** | **拓扑连线直接穿过中间服务器卡片背面** | [topology-utils.ts](../../apps/web/src/components/nodes/topology/topology-utils.ts#L96-L109) 采用朴素 3 列网格定位（`x: (index % 3) * 500`）。实测 `SG-BGP-Core-01 → US-Lax-CN2-GIA-03` 消失在 `JP-Tokyo-Edge-02` 下方；`JP → DE` 右侧出线斜穿 `DE` 背面并反折 S 弯进入左侧锚点 | 拓扑图失去可读性与排障价值 |
| **P0-6** | **Recharts Y 轴单位裁切重叠与 X 轴刻度碰撞** | [MetricsChart.tsx](../../apps/web/src/components/servers/MetricsChart.tsx#L99-L112)（`margin={{ left: -16 }}`、`unit=" KB/s"`）：`14000 / KB/s` 撞上子标题 `网络流量 (KB/s)`；X 轴时间戳无间距挤成 `20:0720:1120:14...`；垂直虚线网格冗余且刻度对比度仅 `2.38:1` | 监控图表不可读 |

#### 关键渲染证据（已归档至本报告同级 `audit-screenshots/`）

````carousel
![暗色 /servers 桌面端 1440×900：操作列完全溢出裁切，标签彩虹杂乱，多层卡片套娃](./audit-screenshots/servers-dark.png)
<!-- slide -->
![亮色 /nodes 桌面端 1440×900：连通性列被腰斩截断，操作列隐藏，套娃边框明显](./audit-screenshots/nodes-light.png)
<!-- slide -->
![暗色 /servers 移动端 390×844：JP-Tokyo-Edge-02 与 IP 零间距碰撞，顶部筛选占满首屏](./audit-screenshots/servers-mobile-dark.png)
<!-- slide -->
![暗色 /servers/srv-sg-1 详情：scrollHeight 被撕裂导致下半部大片空白](./audit-screenshots/server-detail-dark.png)
<!-- slide -->
![暗色 /servers/srv-sg-1 图表与 IpCheckCard：Y 轴 14000/KB/s 撞标题、X 轴时间戳粘连、OS emoji 混排](./audit-screenshots/server-detail-charts-dark.png)
<!-- slide -->
![暗色 /nodes-v2 拓扑：SG→US 连线穿 JP 背面，JP→DE 反折 S 弯，GitHub-navy 18px 重阴影卡片](./audit-screenshots/nodes-v2-dark.png)
````

### 1.2 WCAG 2.x 实测对比度表（精确亮度比）

| 场景 / 元素 | 前景 / 背景色值 | 源码位置 | 对比度 | AA 结论（正文 ≥ 4.5:1 / 大字·非文本 ≥ 3:1） |
| :--- | :--- | :--- | ---: | :--- |
| 亮色警告状态文本 | `#faad14` / `#ffffff` | [semantic.ts](../../apps/web/src/theme/semantic.ts#L9) | **1.90:1** | ❌ 严重失格 |
| 白字绿底主按钮（Hiddify / 购买） | `#ffffff` / `#52c41a` | [subscriptions/page.tsx](../../apps/web/src/app/%28dashboard%29/subscriptions/page.tsx#L135)、[NodeShareModal.tsx](../../apps/web/src/components/nodes/NodeShareModal.tsx#L83)、[recommends/page.tsx](../../apps/web/src/app/%28dashboard%29/recommends/page.tsx#L30) | **2.27:1** | ❌ 严重失格 |
| 亮色成功状态文本 | `#52c41a` / `#ffffff` | [semantic.ts](../../apps/web/src/theme/semantic.ts#L8) | **2.27:1** | ❌ 严重失格 |
| 登录页左侧版权文字 | `rgba(255,255,255,0.4)` / `#722ed1` | [AuthLayout.tsx](../../apps/web/src/components/auth/AuthLayout.tsx#L151) | **~2.32:1** | ❌ 严重失格 |
| 暗色图表刻度 / 四级文字 | `#52525b` / `#141416` | `tokens.ts` / `antd-theme.ts` | **2.38:1** | ❌ 严重失格 |
| 拓扑亮色空态文字 `.emptyText` | `#94a3b8` / `#fbfdff` | [Topology.module.css](../../apps/web/src/components/nodes/topology/Topology.module.css#L218) | **2.51:1** | ❌ 严重失格 |
| 亮色图表刻度 / 四级文字 | `#a1a1aa` / `#ffffff` | `tokens.ts` / `antd-theme.ts` | **2.56:1** | ❌ 严重失格 |
| 亮色错误状态文本 | `#ff4d4f` / `#ffffff` | [semantic.ts](../../apps/web/src/theme/semantic.ts#L10) | **3.27:1** | ⚠️ 仅大字达标 |
| 暗色三级文字 | `#71717a` / `#141416` | `antd-theme.ts` | **3.81:1** | ⚠️ 仅大字达标 |
| 亮色主按钮 / 链接 | `#ffffff` ↔ `#1677ff` | `antd-theme.ts` | **4.10:1** | ⚠️ 仅大字达标 |
| 暗色链接文字 | `#1677ff` / `#141416` | `antd-theme.ts` | **4.48:1** | ⚠️ 边缘未达 4.5:1 |

### 1.3 三套冲突的视觉方言（产品割裂感根源）

| 方言体系 | 代表页面 / 文件 | 表面色与阴影 | 圆角 | 布局特征与冲突 |
| :--- | :--- | :--- | :--- | :--- |
| **A. 主站 AntD 锌灰体系** | `/servers`、`/nodes`、`/subscriptions` | 锌灰 `#0a0a0b` / `#141416` + 亮蓝 `#1677ff` | `6–8px`（折叠项 `10px !important`） | **11 个页面**将 `<PageHeader>` 套在 `<AppCard>` 内，叠加 `Layout → AppCard → Collapse → Table/Card` **3–4 层边框套娃** |
| **B. 拓扑独立 CSS 体系** | `/nodes-v2`（[Topology.module.css](../../apps/web/src/components/nodes/topology/Topology.module.css)） | 暗色 GitHub-navy `rgba(22,27,34,0.94)` + 亮色蓝绿酸橙渐变 + `0 24px 70px` 重阴影 + `#2563eb`/`#58a6ff` | `10 / 12 / 14 / 18px` | **103 处硬编码色值**，与主站完全割裂；[inspectorPanel](../../apps/web/src/components/nodes/topology/Topology.module.css#L346-L360) 宽 `560px` 直接覆盖半张画布 |
| **C. `/usage` 独立 Bento 体系** | `/usage`（`usage.module.css`） | 扁平描边 + 自定义 `--usage-*` 变量 | `10 / 12px` | **`PageHeader` 正确直铺画布**，是全站最清爽、最接近 2026 审美的页面（仅英文眉标 `SERVER-SIDE OBSERVABILITY` 与过窄列截断需微调） |

````carousel
![暗色 /usage 桌面端：PageHeader 直铺画布、层级克制，反衬出其余 11 页套娃边框的冗余](./audit-screenshots/usage-dark.png)
<!-- slide -->
![暗色 /nodes-v2 检查器打开态：悬浮面板遮挡一半拓扑节点，标签与 9 个按钮拥挤换行](./audit-screenshots/nodes-v2-inspector-dark.png)
<!-- slide -->
![亮色 /subscriptions：每行节点重复渲染相同 4 枚彩虹服务器标签（单订阅 20 个高饱和药丸）](./audit-screenshots/subscriptions-light.png)
<!-- slide -->
![暗色 /recommends：borderTop 3px 在 10px 圆角处被生硬裁切，绿底白字低对比，Google favicon 外链失败](./audit-screenshots/recommends-dark.png)
<!-- slide -->
![暗色 /login：蓝紫斜向渐变 + 4 张毛玻璃卡与暗黑主题严重违和，年份仍停在 2025，无主题切换](./audit-screenshots/login-dark.png)
````

### 1.4 P1 / P2 问题完整矩阵

| 等级 | 编号 | 问题摘要 | 核验位置 |
| :--- | :--- | :--- | :--- |
| **P1** | P1-1 | **`body` 无 `font-family` 声明，实测计算为衬线字体 `Times`**（AntD 树外回退失效） | [layout.tsx](../../apps/web/src/app/layout.tsx#L7-L17)、[globals.css](../../apps/web/src/app/globals.css#L15-L19) |
| **P1** | P1-2 | **11 个页面将 `<PageHeader>` 裹进 `<AppCard>`/`<Card>`**（`audit-logs`、`external-nodes`、`nodes`、`nodes-v2`、`recommends`、`settings/*`×5、`subscriptions`） | [PageHeader.tsx](../../apps/web/src/components/common/PageHeader.tsx#L28-L30)、[nodes/page.tsx](../../apps/web/src/app/%28dashboard%29/nodes/page.tsx#L604-L606) |
| **P1** | P1-3 | **彩虹标签噪音（Tag Soup）**：11 色哈希标签在订阅列表与检查器内高度重复，稀释异常状态预注意力 | `lib/tag-color.ts`、`subscriptions/page.tsx`、`nodes-v2` |
| **P1** | P1-4 | **拓扑检查器遮挡画布 + 无链路聚焦降噪 + 裸 `<Card>` + 未样式化 MiniMap/React Flow 水印** | [nodes-v2/page.tsx](../../apps/web/src/app/%28dashboard%29/nodes-v2/page.tsx#L133)、[Topology.module.css](../../apps/web/src/components/nodes/topology/Topology.module.css#L346-L360) |
| **P1** | P1-5 | **`/login` 过时蓝紫渐变、`© 2025 NextPanel`、登录前无主题切换** | [AuthLayout.tsx](../../apps/web/src/components/auth/AuthLayout.tsx#L55)、[AuthLayout.tsx](../../apps/web/src/components/auth/AuthLayout.tsx#L158) |
| **P1** | P1-6 | **`AgentTokenModal` 暗色模式硬编码浅灰底框**（`#f5f5f5` / `#d9d9d9`） | [AgentTokenModal.tsx](../../apps/web/src/components/servers/AgentTokenModal.tsx#L32-L33) |
| **P1** | P1-7 | **`IpCheckCard` 绕开 `AppCard`、59 处内联样式、使用系统 emoji（`✅`/`⚠️`/`❌`/`🚫`）** | [IpCheckCard.tsx](../../apps/web/src/components/servers/IpCheckCard.tsx#L25-L55)、[IpCheckCard.tsx](../../apps/web/src/components/servers/IpCheckCard.tsx#L225-L254) |
| **P1** | P1-8 | **`/recommends` 依赖 Google Favicon CDN（离线失败+隐私域名外泄）及圆角顶边裁切** | [recommends/page.tsx](../../apps/web/src/app/%28dashboard%29/recommends/page.tsx#L125)、[recommends/page.tsx](../../apps/web/src/app/%28dashboard%29/recommends/page.tsx#L135) |
| **P1** | P1-9 | **移动端 390px 筛选区与 Alert 占 ~330px 首屏，`/nodes` 达 4 层嵌套圆角边框** | `servers/page.tsx`、`nodes/page.tsx` |
| **P1** | P1-10 | **`ServerCard` 网格底边不齐**（缺 `height: '100%'`）+ 外部冗余 `<AppCard>` | [ServerCard.tsx](../../apps/web/src/components/servers/ServerCard.tsx#L76) |
| **P1** | P1-11 | **`CommandPalette` 漏掉 `/usage`（使用观测）**；**`Grid.useBreakpoint()` 首屏 SSR 闪烁** | [CommandPalette.tsx](../../apps/web/src/components/common/CommandPalette.tsx#L25-L40)、[useIsMobile.ts](../../apps/web/src/hooks/useIsMobile.ts#L6) |
| **P2** | P2-1 | **渲染期副作用调用 `message.error()`**（应移入 `useEffect`） | [servers/page.tsx](../../apps/web/src/app/%28dashboard%29/servers/page.tsx#L166)、[nodes/page.tsx](../../apps/web/src/app/%28dashboard%29/nodes/page.tsx#L111)、[audit-logs/page.tsx](../../apps/web/src/app/%28dashboard%29/audit-logs/page.tsx#L171) |
| **P2** | P2-2 | **违反 `CLAUDE.md` 直接导入 `dayjs` 插件/语言包**；`GfwDot`×3、`formatRate`×3、`STATUS_DOT_CSS`×2、`LinkBlock` 重复 | [ServerCard.tsx](../../apps/web/src/components/servers/ServerCard.tsx#L4-L5)、[nodes/page.tsx](../../apps/web/src/app/%28dashboard%29/nodes/page.tsx#L25)、[external-nodes/page.tsx](../../apps/web/src/app/%28dashboard%29/external-nodes/page.tsx#L22) |
| **P2** | P2-3 | **动效与 `prefers-reduced-transparency` 缺口**：`AppCard` 用 JS `useState` 悬停抬升；5 个文件使用 `backdrop-filter` 无降级 | [AppCard.tsx](../../apps/web/src/components/common/AppCard.tsx#L18)、[PageHeader.tsx](../../apps/web/src/components/common/PageHeader.tsx#L33)、[layout.tsx](../../apps/web/src/app/%28dashboard%29/layout.tsx#L288)、[AuthLayout.tsx](../../apps/web/src/components/auth/AuthLayout.tsx#L90) |
| **P2** | P2-4 | **日志/空态/文案细节**：`audit-logs` 绕过 `LogTerminal` 并混排中英枚举；`/subscriptions` 折叠头堆 5 个满宽按钮；7 处硬编码 `fontFamily: 'monospace'`；`skeletons.tsx` 用裸 `<Card>`；`/usage` 列宽过窄提前截断 `US-WS-CDN-Prim...` | `audit-logs/page.tsx`、`skeletons.tsx`、`usage/page.tsx` |

---

## 第二部分：2026 年底前沿视觉设计语言调研与 NextPanel 专属规范

### 2.1 标杆产品与 Liquid Glass 边界调研

2025–2026 年，消费级 SaaS 与基础设施控制台的审美鸿沟彻底弥合，收敛出**“高信噪比、可长时间值守”**的精密设计语法：

| 参考产品 | 核心视觉长处 | NextPanel 应借鉴的具体模式 | 避开 / 适配点 |
| :--- | :--- | :--- | :--- |
| **Linear** | 感知平静、层次克制、工艺感 | 侧栏相对画布略暗（降权）；LCH 三参数主题引擎；Inter Variable（`cv01`/`ss03`、`510` 字重）；`5–8%` 白alpha 细线 | 不将 `#010102` 营销底色搬进表格；中文正文不强行压缩到 12px |
| **Vercel Geist** | 瑞士极简、黑白秩序、字体体系 | 严格中性反色极性；色彩只作状态/焦点标点；克制圆角（`4–6px` 控件）；`Geist Mono` 表格对齐 | 炫彩网状渐变仅可留于登录页极弱氛围，禁入仪表盘 |
| **Cloudflare (`@cloudflare/kumo` & Workers Observability)** | 企业级密度 + Base UI + 拓扑 | 开源 Kumo（Base UI + Tailwind v4）；`p50/p95/p99` 延迟分层；**Bindings Canvas** 内嵌遥测的拓扑卡片 | NextPanel 仅 ~8–10 个一级路由，不做多层深嵌套侧栏 |
| **Raycast** | 键盘优先指挥中枢 | `Cmd/Ctrl+K` 分组模糊搜索（页面/服务器/节点/动作）+ `<kbd>` 键帽提示 | 保持足够暗化与不透明度，防止中文字形在噪点背景上糊掉 |
| **Supabase / PlanetScale** | 基础设施操控人体工学与 Diff 检验 | 顶部上下文栏、表格快速复制、`ConfigSnapshot` 类 PR 风格配置差异检视 | **关键区分**：品牌主色用钴蓝（H=258°），绝不与“在线”翡翠绿（H=155°）撞色 |
| **Resend / Stripe** | 事件日志质感与感知色彩模型 | 高可读 webhook/审计事件抽屉、复制微反馈、亮色模式精细阴影与悬停显现行操作 | 暗色模式不依赖重阴影，也不采用纯黑 `#000000` |
| **Tailscale / Railway / Fly.io** | 网格拓扑、地区旗帜、终端透明性 | 简洁节点角色/健康点、LR 链式画布、国家旗帜+地区标识、日志流与机器状态并行 | 拓扑连线禁用全屏霓虹光晕与无休止爬行虚线 |
| **Apple Liquid Glass**（iOS 26 / macOS Tahoe） | 空间材质分层 | **极窄白名单**：仅吸顶 `<PageHeader>`、拓扑悬浮小工具条、`Cmd+K` 弹层可使用哑光 `blur(12px) saturate(140%)`（不透明度 ≥ `0.82` + `prefers-reduced-transparency` 纯色降级） | **严禁**按 NN/g 2025 年 10 月实测批评将折射玻璃用在表格、KPI、图表、日志终端、表单或拓扑节点上（引发对比度崩塌、GPU 卡顿与异常注意力被窃） |

### 2.2 NextPanel 专属 OKLCH 双主题色彩与表面阶梯

抛弃纯黑 `#000000` 与纯白文字（防 OLED 晕光），在统一冷锌灰轨道（`H=260°`）上以 `ΔL ≈ +0.03–0.04` 逐级抬升暗色表面，亮色模式独立精调（非简单反相）。**所有 22 组前/背景组合已通过 sRGB 转换与 WCAG 2.2 AA 校验（最差值仍达 `4.77:1`，总体区间 `4.77:1–9.15:1`）。**

> [!WARNING]
> **sRGB Gamut-Mapping 提示**：部分高饱和色值在 sRGB 转换时出现通道裁切（`r=0`），典型如暗色 `--np-status-info`（`oklch(0.710 0.145 235)` → `#1caeee`）与亮色 `--np-accent`（`oklch(0.520 0.195 258)` → `#0062d6`）。落地 `tokens.css` 冻结 Hex 回退色前，须用 `oklch.com` 或 CSS Gamut Mapping 完成色域映射并复跑自动化对比度检查；合规底线绑定 **WCAG 2.2 AA（正文 ≥ 4.5:1，非文本 UI ≥ 3:1）**，并以 **APCA `|Lc| ≥ 75`（正文）** 作感知复核参考。

| 语义 Token | 亮色（OKLCH） | 暗色（OKLCH） | 角色与备注 |
| :--- | :--- | :--- | :--- |
| `--np-bg-shell` | `oklch(0.968 0.003 260)` | `oklch(0.135 0.006 260)` | 降权侧栏轨道 / 外框 |
| `--np-bg-canvas` | `oklch(0.985 0.002 260)` | `oklch(0.155 0.006 260)` | 主工作区画布 / 拓扑哑光底 |
| `--np-bg-surface-1` | `oklch(1.000 0.000 0)` | `oklch(0.185 0.007 260)` | **100% 不透明**：卡片、表格、输入框、拓扑节点 |
| `--np-bg-surface-2` | `oklch(0.962 0.004 260)` | `oklch(0.220 0.008 260)` | 表头、悬停行、内凹区、连线延迟胶囊 |
| `--np-bg-surface-3` | `oklch(1.000 0.000 0)` | `oklch(0.255 0.009 260)` | 浮层、Tooltip、`Cmd+K`、检查器 |
| `--np-bg-terminal` | `oklch(0.145 0.006 260)` | `oklch(0.115 0.006 260)` | `LogTerminal`（亮暗双主题均维持深底以保障 ANSI 日志可读） |
| `--np-bg-chrome-glass` | `oklch(0.985 0.002 260 / 0.84)` | `oklch(0.155 0.006 260 / 0.82)` | 仅吸顶 `<PageHeader>` 与画布浮条（含 reduced-transparency 降级） |
| `--np-border-subtle / default / strong` | `oklch(0 0 0 / 0.06 · 0.09 · 0.16)` | `oklch(1 0 0 / 0.05 · 0.08 · 0.15)` | 1px 透明发丝边取代暗色重阴影 |
| `--np-text-primary` | `oklch(0.200 0.015 260)` | `oklch(0.945 0.005 260)` | 标题、实体名、KPI 数字 |
| `--np-text-secondary` | `oklch(0.430 0.016 260)` | `oklch(0.750 0.012 260)` | 表格主文本、描述 |
| `--np-text-muted` | `oklch(0.515 0.014 260)` | `oklch(0.625 0.012 260)` | 元数据、时间戳（`surface-2` 实测 ≥ `4.85:1`） |
| `--np-accent` *(需 gamut-map)* | `oklch(0.520 0.195 258)` | `oklch(0.660 0.165 258)` | 钴蓝链接、焦点环、选中态 |
| `--np-accent-solid-bg` | `oklch(0.520 0.195 258)` | `oklch(0.545 0.185 258)` | 主按钮填充（白字对比度实测 `5.08:1` / `5.67:1`） |
| `--np-status-online` | `oklch(0.520 0.155 155)` | `oklch(0.710 0.155 155)` | 在线 / 正常 / 部署成功（翡翠绿） |
| `--np-status-warn` | `oklch(0.560 0.145 72)` | `oklch(0.780 0.145 78)` | 降级 / 高延迟（亮色最差对比度 `4.77:1`，压线过关） |
| `--np-status-error` | `oklch(0.530 0.195 25)` | `oklch(0.680 0.185 25)` | 离线 / 失败 / 超阈 |
| `--np-status-info` *(需 gamut-map)* | `oklch(0.520 0.160 235)` | `oklch(0.710 0.145 235)` | 部署中 / 同步中 |
| `--np-status-idle` | `oklch(0.520 0.010 260)` | `oklch(0.620 0.010 260)` | 停用 / 未知 |
| `--np-shadow-card` | `0 1px 2px oklch(0 0 0 / 0.04)` | `none`（仅靠发丝边） | 卡片基础层级 |
| `--np-shadow-overlay` | `0 8px 24px -4px oklch(0 0 0 / 0.10), 0 0 0 1px oklch(0 0 0 / 0.06)` | `0 16px 36px -6px oklch(0 0 0 / 0.55), inset 0 1px 0 oklch(1 0 0 / 0.06)` | 弹窗、浮层、`Cmd+K` |

### 2.3 Latin + CJK 混排排版、`text-autospace` 与等宽规范

- **主无衬线字体栈**（复用已自托管的 352 KB `InterVariable.woff2`，零新增 FCP 负担；OS 原生中文回退）：
  ```css
  --font-sans: var(--font-inter), "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Hiragino Sans GB", "Microsoft YaHei UI", "Noto Sans SC", system-ui, sans-serif;
  font-feature-settings: "cv01" 1, "ss03" 1, "tnum" 1;
  font-variant-numeric: tabular-nums;
  ```
- **等宽字体栈**（IP、端口、延迟、UUID、`correlationId`、`LogTerminal`）：引入轻量拉丁子集 `Geist Mono` 或 `JetBrains Mono`（OFL-1.1，严辨 `0`/`O`、`1`/`l`/`I`）；`Maple Mono SC`（2:1 中西对齐）**仅在 `LogTerminal` 懒加载按需评估**，避免主包体积膨胀。等宽场景强制 `font-variant-ligatures: none; text-autospace: no-autospace;`。
- **`text-autospace` 渐进增强**（已获 Baseline Newly Available：Chrome 140+、Firefox 145+、Safari 18.4+）：在正文、标题、空状态与提示文案开启 `text-autospace: normal`，免去中文文案手打半角空格；在 `<code>`、`<pre>`、IP/域名单元格、复制按钮、输入框显式关闭 `no-autospace`。
- **中文墨量约束**：中文标题最高 `600`（禁用 `700/800` 防 1x 屏幕糊成黑块）；硬底线 **`11.5–12px`**；`12px` 中文表头禁设负字距（改为 `+0.01em`），正文行高 `1.5–1.6`；所有 KPI、表格数值、时间戳强制 `tabular-nums`。

### 2.4 间距、圆角、密度、状态点、表格与检查器语法

- **4px 基准栅格**与**收敛圆角**：微元件 `3–4px`（进度条、`<kbd>`）→ 控件 `6px`（按钮、输入框、Nav 项）→ 容器 `8px`（卡片、表框、拓扑节点、终端）→ 弹层 `10–12px`（Modal、`Cmd+K`）→ 药丸 `9999px`（仅状态点、短状态/协议徽章、头像）。**废弃 14px / 18px 臃肿圆角。**
- **壳层与密度**：可折叠降权侧栏（`228px` / `56px`）+ `52–56px` 吸顶 `<PageHeader>`（直铺画布，禁止包进 `<AppCard>`）；KPI 条每排 4–5 格（标签 + 表格数字 + 变化量或 20–24px 迷你趋势线，仅 3 个信息元素）；高密度运维表行高 `40–44px`（日志表 `36px`），数值列右对齐，次要行操作悬停/聚焦显现（触屏保持可达）。
- **统一状态语法**：`6px` 圆点 + 简洁中文标签（色盲友好，严禁纯色点）。**脉冲动画仅用于进行中态（`部署中`/`卸载中`/`检测中`）**，常驻 `在线` 严禁闪烁。
- **标签克制原则**：停用 11 色彩虹哈希标签；协议/地区/功能标签统一中性发丝边或 `10%` 同色低饱和浅底，单行最多展示 2–3 个并折叠为 `+N`。
- **右侧检查器抽屉**：节点详情、部署 `LogTerminal`（`520–720px` 可调宽）、`ConfigSnapshot` 差异、`AuditLog ↔ OperationLog`（`correlationId`）均采用右侧锚定抽屉，避免全页跳转丢失上下文，也严禁在拓扑上悬浮半屏遮罩盖住节点。

### 2.5 动效准则与 React 版本门控

- **时长与曲线**：高频运维交互遵循 Emil Kowalski 标准——悬停/按压 `100–150ms`、浮层/复制对勾切换 `125–200ms`、抽屉/弹层进入 `200–240ms` / 退出 `160–180ms`；统一 `cubic-bezier(0.23, 1, 0.32, 1)` 或 `cubic-bezier(0.16, 1, 0.3, 1)`（禁用 `ease-in` 入场、禁用 `scale(0)` 起跳，改用 `scale(0.96)`）。
- **版本门控（CRITICAL）**：React `<ViewTransition>` 与 Motion `AnimateView`（`motion/react-animate-view`）均要求 **React ≥ 19.3**。NextPanel 当前锁定 `react ^19.0.0`，**在独立 PR 升级 React 前，严禁引入 `<ViewTransition>` / `AnimateView`**！当前阶段统一使用纯 CSS 过渡 + `motion/react` `LazyMotion`（`<MotionConfig reducedMotion="user">`）。
- **无障碍兜底**：全局 `@media (prefers-reduced-motion: reduce)` 不仅覆盖组件过渡与脉冲点，将来启用 ViewTransition 后必须同步清零 `::view-transition-old/new/group(*)` 时长；全局 `backdrop-filter` 配套 `@media (prefers-reduced-transparency: reduce)` 纯色回退。

### 2.6 图表与 React Flow 拓扑规范

- **Recharts 3.7 时序图**：仅保留横向虚线网格（opacity `0.08–0.12`），彻底删除纵向网格；Y 轴留足宽度（`56px`，消除 `left: -16`）并自动格式化 `KB/s → MB/s`；X 轴配置 `minTickGap`；`1.5–2px` 描边 + 顶部 `12–16%` 渐变归零；增加 `80%` / `95%` 阈值参考线与同页多图联动十字准星（色盲友好色序：钴蓝、青绿、琥珀、紫、玫红）。
- **`@xyflow/react` 12 拓扑画布**：使用 `@dagrejs/dagre` LR 自动层级布局（Client → Entry → Relay → Exit，杜绝穿卡回折）；节点为 `220–260px` **100% 不透明锌灰卡片**（3 行结构：旗帜+角色+状态点 / 名称+协议 / 等宽 `host:port`+延迟+微进度条），仅 2–3px 顶部/左侧状态色条；悬停节点高亮上下游整条链路，其余节点/边降至 `28–35%` 不透明度；连线中点放置不透明 `surface-2` 跳延迟胶囊，**仅选中/测速链路开启动态虚线**。

### 2.7 明确避坑清单（10 条反模式红线）

1. 禁止在表格、KPI 卡、图表、日志终端、表单与拓扑节点上使用玻璃拟态 / Liquid Glass。
2. 禁止纯黑 `#000000` 暗底与纯白 `#FFFFFF` 正文。
3. 禁止品牌主色与语义“在线”色撞车（如绿底购买按钮 + 绿底在线徽章）。
4. 禁止暗色重阴影与 3–4 层圆角套娃边框。
5. 禁止中文 `700/800` 加粗标题、`< 11.5px` 中文标签与 `12px` 中文负字距。
6. 禁止数字/延迟/表格/时间戳脱离 `tabular-nums`。
7. 禁止纯色无文案状态点，以及常驻 `在线` 圆点持续闪烁。
8. 禁止 `> 300ms` 动画、弹性回弹、`ease-in` 入场、后台轮询触发全屏 `Spin` 或数字从 0 滚动递增。
9. 禁止未加 `prefers-reduced-motion` / `prefers-reduced-transparency` 的动画与毛玻璃。
10. 禁止硬编码 Hex/RGBA 色值绕过语义 Token、禁止在前端引入 Google Favicon 等外链泄露域名。

---

## 第三部分：GitHub 开源框架、参考工程与 Agentic Design Skills 选型

### 3.1 UI 组件库与生态完整对比矩阵（已补齐 `@cloudflare/kumo`）

| 生态 / 框架 | 仓库 | Stars（快照近似） | 协议 | React 19 / Next 15–16 | 原语与样式 | 体积 / 运行时 | 运维控制台适配度 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **shadcn/ui** | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | ~126k–132k | MIT | 原生 React 19、Next 16 | Tailwind v4；**Base UI（2026-07 起默认）** / Radix / React Aria | 零运行时；核心批 ~60 KB gz（Radix）vs ~79 KB gz（Base UI） | **首选**：Linear/Vercel 级定制天花板最高 |
| **`@cloudflare/kumo`** | [cloudflare/kumo](https://github.com/cloudflare/kumo) | ~4.4k+ | MIT | `react ^18 \|\| ^19` | **Base UI + Tailwind v4** 语义 Token 与 CLI 区块 | 轻量，按需 CLI / npm | **高（强参考）**：原生为 Cloudflare 运维台打造，但生态与中文案例少于 shadcn/ui |
| **Base UI**（无头） | [mui/base-ui](https://github.com/mui/base-ui) | ~11.8k | MIT | 原生 React 19 | 无样式；MUI + Floating UI 团队维护 | 全量 ~145 KB gz，按模块 3–48 KB gz | **最强活跃原语**：内置 Combobox、NumberField、分离触发器 |
| **Radix UI**（无头） | [radix-ui/primitives](https://github.com/radix-ui/primitives) | ~20k | MIT | 兼容稳定 | 无样式；`asChild` 模式（WorkOS） | 2–10 KB gz / 组件（最轻） | 成熟极轻，但新原语演进速度慢于 Base UI |
| **Ant Design 6**（现状） | [ant-design/ant-design](https://github.com/ant-design/ant-design) | ~100k | MIT | 原生 React 19 | `@ant-design/cssinjs` + `cssVar` 默认 | 全量 ~450 KB gz；按路由 ~50–120 KB+ gz | `zhCN` 开箱即用，但难摆脱后台模板观感且 AI 易踩样式优先级坑 |
| **HeroUI v3** | [heroui-inc/heroui](https://github.com/heroui-inc/heroui) | ~31.5k | Apache-2.0 | 原生 React 19 & RSC | Tailwind v4 + React Aria；已去 Framer Motion/Provider | 较 v2 明显减重 | 偏消费/营销 SaaS 气质 |
| **Mantine v9** | [mantinedev/mantine](https://github.com/mantinedev/mantine) | ~32k | MIT | **v9 要求 React 19.2+** | CSS Modules / PostCSS | 模块化但样式体系封闭 | 全家桶高效，但与 Tailwind v4 协同弱 |
| **Ark UI / Park UI** | [chakra-ui/ark](https://github.com/chakra-ui/ark) / [chakra-ui/park-ui](https://github.com/chakra-ui/park-ui) | Park ~2.4k（Ark 未核实） | MIT（建议核验） | React 19（Zag.js） | Panda CSS（Rust/Oxc）+ 状态机 | 低运行时，增代码生成步骤 | 生态远小于 shadcn/ui |
| **React Aria Components** | [adobe/react-spectrum](https://github.com/adobe/react-spectrum) | ~16k+ | Apache-2.0 | 完整 React 19 | 无样式，顶级 i18n/RTL/a11y | 中等（国际化 infra 略重） | 适合超复杂表单/日期矩阵，对 NextPanel 略过重 |
| **Ariakit** | [ariakit/ariakit](https://github.com/ariakit/ariakit) | ~8.7k | MIT（核心；Plus 付费） | 完整 React 19 | 无样式可组合 Hooks | 精简 | 块生态较小 |

> **Base UI vs Radix UI 拍板建议**：新项目默认优先 **Base UI**（`shadcn/ui` 2026 年 7 月起默认后端、`coss ui` 与 `@cloudflare/kumo` 同轨，自带 Combobox/NumberField 契合节点与代理表单）；仅当极度看重节省 `~15–25 KB gz` 体积或现成 `asChild` 片段复用时选 `--base radix`。

#### 补充 Copy-Paste 套件区分（运维台可用 vs 营销炫技禁用）

| 套件 | 仓库 / 网址 | Stars（快照） / 协议 | 定位 | 建议 |
| :--- | :--- | :--- | :--- | :--- |
| **coss ui**（原 Origin UI） | [cosscom/ui](https://github.com/cosscom/ui) | ~10.7k–11.4k / `apps/ui/` MIT（仓库根 AGPL-3.0，引入工具前需核验） | Cal.com 团队 Base UI + Tailwind 精细控件 | **选用**：密集输入框、按钮、微控件 |
| **Kibo UI** | [shadcnblocks/kibo](https://github.com/shadcnblocks/kibo) | ~4.0k / MIT | shadcn 注册表功能组件 | **按需选取**高级表格/时间线等 |
| **Tremor** | [tremorlabs/tremor](https://github.com/tremorlabs/tremor) | ~3.8k（npm 生态高）/ Apache-2.0 | Recharts + Radix 指标块 | 中高适配，但直接用 shadcn `chart.tsx` 控制力更强 |
| **Magic UI** | [magicuidesign/magicui](https://github.com/magicuidesign/magicui) | ~24k–24.9k / MIT（核心） | 流光按钮、跑马灯、光束 | **禁入控制台表格**（最多登录页极克制装饰） |
| **Aceternity UI** | [ui.aceternity.com](https://ui.aceternity.com) | 生态 ~19k+ / 免费商用（禁转售模板） | 3D 卡片、极光背景 | **禁用**：破坏扫描与 GPU 性能 |

### 3.2 配套核心栈与去重决策

- **样式引擎**：**Tailwind CSS v4**（[tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss)，~98k–99k，MIT，Oxide 引擎、CSS-first `@theme`、原生 OKLCH）替代散落的 CSS Modules；Panda CSS（[chakra-ui/panda](https://github.com/chakra-ui/panda)，~6.3k，MIT）不引入以免增编译层。
- **数据表格**：**TanStack Table**（[TanStack/table](https://github.com/TanStack/table)，~28.9k，MIT），封装唯一 `<DataTable>` 覆盖全部 8 个表格页面（排序、筛选、列固定、右对齐数值、分页一致；锁版前核对 v8 稳定 API 与 v9 迁移差异）。
- **表单与校验**：**React Hook Form**（~45k，MIT）+ **Zod v4**（[colinhacks/zod](https://github.com/colinhacks/zod)，~37.8k+，MIT）覆盖 8 个表单文件；优于较新的 TanStack Form（~6.8k）以最大化 shadcn 配方兼容性。
- **命令面板与提示**：**`cmdk`**（~13.6k）替换现有命令面板；**`Sonner`**（~13.9k）替换 `App.useApp().message/notification`。
- **移动端抽屉去重决策（遵循 verifier #9 建议）**：**避免同时装 `Vaul`（~8.9k）和 Base UI Drawer/Dialog**！在 Stage 2 先实测 Base UI `Dialog` / `Drawer` 移动端触控体验；仅当确需拖拽手势阻尼底部面板时再引入 `Vaul`。
- **二维码**：**`qrcode.react`**（[zpao/qrcode.react](https://github.com/zpao/qrcode.react)，~4.3k，ISC，v4.2+ 支持 React 19）替换 2 处 AntD `QRCode`。
- **图标**：**`lucide-react`**（~15k+，ISC，按需摇树、统一线宽，shadcn 默认）；备选 `@tabler/icons-react`（~23k+，MIT）。
- **动效**：**CSS 过渡（120–180ms）+ `motion/react` `LazyMotion`（[motiondivision/motion](https://github.com/motiondivision/motion)，~38k，MIT 核心）+ `<MotionConfig reducedMotion="user">`**；React `<ViewTransition>` 留待独立升级 React 19.3+ 后评估。
- **图表与拓扑**：**保留 `recharts ^3.7.0`**（[recharts/recharts](https://github.com/recharts/recharts)，~28k，MIT）并引入 shadcn `chart.tsx` 包装（暂不引 Apache ECharts 6 [~68.2k，Apache-2.0] 与 visx [~21.2k]）；**保留 `@xyflow/react ^12.10.2`**（[xyflow/xyflow](https://github.com/xyflow/xyflow)，~39.5k，MIT）+ 新增 **`@dagrejs/dagre`**（[dagrejs/dagre](https://github.com/dagrejs/dagre)，~5.9k）做 LR 自动布局（若未来出现多端口/分组子图再升 `elkjs` [~2.9k]）。
- **Next.js 15 → 16**：仓库**无 `middleware.ts`、无自定义 Webpack loader、已脱离 `next lint` 且 `@next/bundle-analyzer` 已是 `^16.2.10`**，升级 Turbopack 默认阻力极低，但**必须放入独立 PR 与 UI 重构解耦**。

### 3.3 开源标杆工程参考（视觉与交互取材）

| 项目 | 仓库 | Stars（快照） / 协议 | UI 技术栈 | 可直接借鉴的设计亮点 |
| :--- | :--- | :--- | :--- | :--- |
| **Coolify** | [coollabsio/coolify](https://github.com/coollabsio/coolify) | ~68.6k–68.8k / Apache-2.0（待复核） | Livewire + Alpine + Tailwind | 自托管 PaaS 资源层级与状态点语法 |
| **Dokploy** | [Dokploy/dokploy](https://github.com/Dokploy/dokploy) | ~39.3k / Apache-2.0（待复核） | Next.js + Tailwind + shadcn/ui | **最像 NextPanel**：侧栏树、日志面板、紧凑部署卡片 |
| **Plane** | [makeplane/plane](https://github.com/makeplane/plane) | ~64.8k / AGPL-3.0（待复核） | Next.js + Tailwind + `packages/ui` | Linear 式键盘工作区、极细边框、行内状态切换 |
| **Dub** | [dubinc/dub.link](https://github.com/dubinc/dub.link) | ~25.4k / AGPL-3.0（待复核） | Next.js + Tailwind + shadcn/ui | 克制黑白路由表格与精致空状态 |
| **Cal.com**（`cal.diy`） | [calcom/cal.com](https://github.com/calcom/cal.com) | ~30k–40k+ / AGPL-3.0（`cal.diy` MIT） | Next.js + Tailwind + `coss ui` | 多密度设置面板与亮暗双主题对等工艺 |
| **Midday** | [midday-ai/midday](https://github.com/midday-ai/midday) | ~15k+ / AGPL-3.0 | Next.js + Tailwind + shadcn/ui（Radix） | 极简 KPI、发丝边暗色表面、等宽账目表格 |
| **Umami** | [umami-software/umami](https://github.com/umami-software/umami) | ~41k+ / MIT | Next.js + Tailwind + Recharts | 平静的流量观测卡片与日期切换条 |
| **OpenStatus** | [openstatusHQ/openstatus](https://github.com/openstatusHQ/openstatus) | ~3k–5k / AGPL-3.0 | Next.js + Tailwind + shadcn/ui | 拨测延迟状态点与可用率条 |
| **Infisical** | [Infisical/infisical](https://github.com/Infisical/infisical) | ~34k+ / MIT（核心） | Next.js + Tailwind + Radix | 密钥脱敏交互、审计日志高密表与 RBAC 层级 |
| **Beszel** | [henrygd/beszel](https://github.com/henrygd/beszel) | ~28.3k / MIT | Go + TS + Tailwind | 轻量多服务器历史监控图布局 |
| **Nezha（哪吒监控）** | [nezhahq/nezha](https://github.com/nezhahq/nezha) | ~10.5k+ / WTFPL | Go + Vue 3 / TS | 中文 VPS 探针：旗帜、流量条与高密网格 |
| **Komari** | [komari-monitor/komari](https://github.com/komari-monitor/komari) | ~7.8k / MIT | Go + TS | 超轻量实时 WS 监控卡片 |
| **Zashboard** | [Zephyruso/zashboard](https://github.com/Zephyruso/zashboard) | ~3.8k / MIT | TS + Vue 3 + Vite | **最佳代理节点 UX**：延迟药丸、分组与快速过滤 |
| **Metacubexd** | [MetaCubeX/metacubexd](https://github.com/MetaCubeX/metacubexd) | ~4.7k / MIT | SolidJS + Tailwind | 高响应连接表与策略组切换 |

### 3.4 Agentic 设计 Skill、MCP 工具与视觉回归 QA 选型

| 工具 / 仓库 | 链接 | Stars（快照） / 协议 | 对 NextPanel 重构的实际价值 |
| :--- | :--- | :--- | :--- |
| **Anthropic `frontend-design` Skill** | [anthropics/skills](https://github.com/anthropics/skills) | ~213k / Apache-2.0 | **高**：写代码前强制锁定克制美学方向，抵制“紫渐变 AI 模板感” |
| **`VoltAgent/awesome-design-md`** | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | ~148k–149k / MIT | **高（模板）**：据此在仓库根维护唯一 `DESIGN.md`，约束后续所有 Agent 修改 |
| **`shadcn` MCP Server** | [ui.shadcn.com/docs/mcp](https://ui.shadcn.com/docs/mcp) | 官方 CLI（`npx shadcn@latest mcp`） | **高**：直查实时 Base UI/Radix 源码与 props，杜绝幻觉 API |
| **Playwright MCP** | [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | ~40.5k–41.7k+ / Apache-2.0 | **高**：驱动无障碍树自查、焦点环检验与 22 行测试迁移 |
| **Playwright 原生 `toHaveScreenshot`** | Playwright 内置 | 免费 / OSS | **高（首选）**：复用本地 Playwright + Chromium 做像素回归基线（锁运行环境防字体抖动） |
| **`nextlevelbuilder/ui-ux-pro-max-skill`** | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | ~175k–176k / MIT | **中**：仅作头脑风暴辅助，必须以 NextPanel `DESIGN.md` 为最高准则 |
| **Storybook v9/v10 + addon-mcp** | [storybookjs/storybook](https://github.com/storybookjs/storybook) | ~92k+ / MIT | **中（后期引入）**：待 15 个左右原子组件定型后再上，避免迁移期双倍开销 |
| **`alexpate/awesome-design-systems` / Argos / Lost Pixel** | [awesome-design-systems](https://github.com/alexpate/awesome-design-systems) / [argos](https://github.com/argos-ci/argos) / [lost-pixel](https://github.com/lost-pixel/lost-pixel) | 索引 ~26.6k+ / Argos ~680+（免费 5k/月） | **低（暂缓）**：目前单人/小团队靠本地 `toHaveScreenshot` 足够 |

---

## 第四部分：视觉全面提升与架构重构方案（C → B 路线图）

### 4.1 三种候选架构对比与推荐理由

| 维度 | 方案 A：深度调优 AntD 6 + TW v4 + Motion | 方案 B：全量迁移（一步到位重写） | **方案 C → B：分阶段混跑并最终卸载 AntD（推荐）** |
| :--- | :--- | :--- | :--- |
| 2026 视觉天花板 | 中高（75–85%），仍留 AntD DOM/交互指纹 | **最高（95–100%）** | **最高（完成后同 B）**，且第 1 期即见效 |
| 工程量与风险 | 低（1–2 迭代） | 中（3–5 迭代），但大爆炸 PR 难回滚 | 中（7 个小 PR），**每期可单独回滚与验证** |
| 运行时体积 | 保留 `@ant-design/cssinjs` + `@rc-component/*`（+50–120 KB gz/路由） | **最轻**（零 CSS-in-JS 运行时） | 过渡期临时略重（双栈共存），Stage 5 卸载后降至最轻 |
| 中文体验 | 开箱最佳（`zhCN`） | 优良（无 `DatePicker`，仅本地化表/空态/弹窗字符串） | 平滑过渡，逐页验证中文排版 |
| Playwright 回归风险 | 近零 | 低且有界（22 行 / 7 脚本集中修改） | **最低**：按路由迁选择器，CI 始终全绿 |
| 未来 AI Agent 效率 | 中（仍需对抗 cssinjs 优先级） | **最高**（`DESIGN.md` + `shadcn` MCP + TW v4） | 基础期后即进入高效率状态 |

> **何时退回方案 A？** 仅当排期严格死限在 **< 1 周且严禁重写任何组件** 时选择 A（精调 `antd-theme.ts`、修 P0、换 Dagre 与 Recharts 样式，获取约 75–80% 视觉提升）。

### 4.2 分阶段演进架构图

```mermaid
flowchart LR
    S0["Stage 0: 止血 + 共存底座\n(P0 修复 / DESIGN.md / TW v4 @layer)"] --> S1["Stage 1: 壳层与品牌首屏\n(Sidebar / Header / Cmd+K / Login)"]
    S1 --> S2["Stage 2: 观测与推荐页\n(Usage / Server Detail / Charts / IpCheck)"]
    S2 --> S3["Stage 3: 核心表格与订阅\n(DataTable / Servers / Nodes / Subs)"]
    S3 --> S4["Stage 4: 拓扑画布与检查器\n(Dagre LR / Opaque Nodes / Drawer)"]
    S4 --> S5["Stage 5: 表单收口与卸载 AntD\n(CF Access / XHTTP / Audit / Bundle Check)"]
    S5 --> S6["Stage 6: 独立框架升级 PR\n(Next 16 / React 19.3 / ViewTransition)"]
```

### 4.3 Stage 0–6 分期 PR 落地计划

#### **Stage 0：止血、规范立项与 Tailwind v4 / AntD v6 隔离底座**（最高优先级，立即可做）
- **目标**：不换组件库即修复全部低成本 P0 故障，并建立双栈共存的安全 CSS 隔离层。
- **核心改动**：
  1. 根目录新增 **`DESIGN.md`**（固化第二部分已 gamut-map 的 `--np-*` OKLCH Token、字体、圆角、反模式清单）。
  2. **修复 P0**：[globals.css](../../apps/web/src/app/globals.css#L7-L19) 移除 `height: 100%; overflow-x: hidden`（改为 `min-height: 100%; overflow-x: clip`）并绑定 `body { font-family: var(--font-sans); }`；[ServerCard.tsx](../../apps/web/src/components/servers/ServerCard.tsx#L84-L103) 改为纵向 flex 分隔消除移动端碰撞 + 加 `height: '100%'`；全局补齐 `prefers-reduced-motion` 与 `prefers-reduced-transparency`；修 [AgentTokenModal.tsx](../../apps/web/src/components/servers/AgentTokenModal.tsx#L32-L33) 硬编码浅灰底框；[CommandPalette.tsx](../../apps/web/src/components/common/CommandPalette.tsx#L25-L40) 补入 `/usage`；修复 3 处渲染期 `message.error()` 与 `ServerCard.tsx:4-5` 的 `dayjs` 违规导入。
  3. **11 页 `<PageHeader>` 上提**：全部移出 `<AppCard>` 直铺画布（对齐 `/usage`），消除双重内边距与吸顶失效。
  4. **安装与共存隔离（关键！）**：安装 `tailwindcss`（v4）、`@tailwindcss/postcss`、`lucide-react`、`sonner`、`shadcn` MCP（初始化 Base UI 默认风格）；配置 `apps/web/postcss.config.mjs` 使用 `@tailwindcss/postcss`。
     - 在 [providers.tsx](../../apps/web/src/app/providers.tsx) 使用 **`<StyleProvider layer>`**（`@ant-design/cssinjs`），令 AntD v6 样式注入 `@layer antd`。
     - 在 [globals.css](../../apps/web/src/app/globals.css) **替换**默认的 `@import "tailwindcss";` 为显式层序（将 AntD 夹在 Preflight `base` 与 `utilities` 之间，确保 **Preflight 不破坏未迁移 AntD 组件，同时 Tailwind 工具类可无 `!important` 覆盖 AntD**）：
       ```css
       @layer theme, base, antd, components, utilities;

       @import "tailwindcss/theme.css" layer(theme);
       @import "tailwindcss/preflight.css" layer(base);
       @import "tailwindcss/utilities.css" layer(utilities);
       ```
  5. 为 `scripts/tests/` 相关页面预先补充语义 ARIA / `data-testid` 挂点，建立 Playwright `toHaveScreenshot` 基线（1440×900 & 390×844 亮/暗双主题）。
- **验收标准**：`pnpm build` & `eslint src --max-warnings 0` 绿灯；9 个浏览器冒烟脚本全绿；`/servers/srv-sg-1` `scrollHeight` 正常；移动端 `JP-Tokyo-Edge-02` 无碰撞；`getComputedStyle(document.body).fontFamily` 不再为 `Times`；未迁移 AntD 页面视觉零回归。
- **回滚**：独立 PR 直接 `git revert`，`@layer` 撤除零副作用。

#### **Stage 1：应用壳层、命令面板、通知与 `/login` 焕新**
- **涉及文件**：`app/(dashboard)/layout.tsx`、`components/common/PageHeader.tsx`、`CommandPalette.tsx`、`AuthLayout.tsx`、`app/(auth)/*`、`hooks/useIsMobile.ts`、`theme/semantic.ts`、`theme/antd-theme.ts`。
- **动作**：迁移可折叠降权侧栏（`228/56px`）、哑光磨砂吸顶 `<PageHeader>`、`cmdk` 命令面板、`Sonner` 通知；重做 `/login` 双主题对等极简页面（去蓝紫渐变、更新版权年份、增加登录前主题切换）；用 CSS `matchMedia` / 容器查询消除 `Grid.useBreakpoint()` SSR 闪烁；先将 `semantic.ts` 切换至 gamut-map 后的 AA 达标色值，修复全站对比度。
- **验收**：全站双主题对比度自动化检测 ≥ 4.5:1（非文本 ≥ 3:1）；`Cmd+K` 含 `/usage`；移动端无首屏布局闪烁。

#### **Stage 2：观测与推荐页（`/usage`、`/servers/[id]`、`MetricsChart`、`IpCheckCard`、`/recommends`）**
- **涉及文件**：`app/(dashboard)/usage/*`、`servers/[id]/page.tsx`、`components/servers/MetricsChart.tsx`、`IpCheckCard.tsx`、`app/(dashboard)/recommends/page.tsx`、`components/common/AppCard.tsx`（去 JS `useState` 悬停改纯 CSS）。
- **动作**：引入 shadcn `chart.tsx` 包装现有 `recharts ^3.7.0`（修 Y 轴宽 `56px`、自动 `KB/s→MB/s`、去纵向网格、X 轴 `minTickGap`、阈值参考线与同步十字准星）；统一 `/usage` 样式入 Tailwind v4 并改掉英文眉标与过窄列截断；重构 `IpCheckCard`（去裸 `Card` 与 OS emoji，换 Lucide 图标）；重构 `/recommends`（去 Google favicon 外链，改本地首字母/域名徽章；修 `borderTop` 圆角裁切与低对比 CTA）。
- **验收**：图表无任何刻度/标题重叠；离线断网环境 `/recommends` 无破图与外发请求；`toHaveScreenshot` 通过。

#### **Stage 3：核心数据表、移动端卡片与订阅页（`/servers`、`/nodes`、`/external-nodes`、`/subscriptions`）**
- **涉及文件**：新建 `components/ui/data-table.tsx`（TanStack Table 唯一封装）；重构 `servers/page.tsx`、`ServerCard.tsx`、`nodes/page.tsx`、`external-nodes/page.tsx`、`subscriptions/page.tsx`、`components/nodes/NodeShareModal.tsx`。
- **动作**：消除 1440×900 表格横向裁切（固定右侧 `操作` 列、精简冗余列、标签折行 `+N`、克制中性配色）；统一 `GfwDot`/`formatRate`/`STATUS_DOT_CSS`/`LinkBlock` 重复代码；用 `qrcode.react` 替换 2 处 AntD `QRCode`；收敛 `/subscriptions` 折叠头 5 个按钮为“主动作 + 下拉菜单”；评估 **Base UI `Drawer`/`Dialog`** 满足移动端 390px 抽屉，避免盲装 `Vaul`；同步迁移对应 Playwright `ant-*` 行。
- **验收**：1440×900 `/servers` 与 `/nodes` 的 `操作` 列与 `连通性` **100% 完整可见，0 横向溢出**；390px 首屏筛选折叠为轻量栏。

#### **Stage 4：链式拓扑画布（`/nodes-v2`）与右侧检查器重构**
- **涉及文件**：`app/(dashboard)/nodes-v2/page.tsx`、`components/nodes/topology/*`。
- **动作**：引入 `@dagrejs/dagre` 实现 LR 自动层级布局；将 103 处硬编码色值清空，改用 `--np-*` Token 与 **100% 不透明 3 行锌灰节点卡片**（`220–260px`，`8px` 圆角）；悬停高亮完整上下游链路、无关节点/边淡出至 `30%`；连线中点放置跳延迟胶囊，仅选中链路开启动态虚线；将悬浮 `inspectorPanel` 改造为**停靠式右侧抽屉**（不遮挡拓扑主体）；美化 MiniMap 与控盘工具条；清理 `nodes-v2` 裸 `<Card>`。
- **验收**：5+ 节点多跳链路图无穿卡、无 S 弯反折；打开检查器后画布自动 `fitView` 不遮挡选中节点；暗/亮主题与主站完全一致。

#### **Stage 5：表单/设置/审计日志收口与卸载 Ant Design**
- **涉及文件**：`settings/*`（5 页）、`users/`、`invite-codes/`、`audit-logs/page.tsx`、`DeployLogModal.tsx`、`ServerFormModal.tsx`、CF Access / XHTTP 表单弹窗、`skeletons.tsx`、`providers.tsx`、`package.json`。
- **动作**：以 **React Hook Form + Zod v4 + shadcn/Base UI** 迁移剩余 8 个 `Form`、11 个 `Select`、11 个 `Modal`、5 个 `Drawer`；`audit-logs` 接入 `LogTerminal`（统一 `correlationId` 检查器抽屉与中英枚举）；14 处裸 `<Empty>` 收敛至 `<EmptyState>`；4 处 `skeletons.tsx` 裸 `<Card>` 对齐新卡片骨架；迁移完最后一批 Playwright `ant-*` 行；**移除 `antd`、`@ant-design/icons`、`@ant-design/nextjs-registry`、`@ant-design/cssinjs` 与 `globals.css` 中的 `@layer antd` 临时声明**（恢复标准 `@import "tailwindcss";`）。
- **验收**：全量 grep `from ['"]antd` 与 `\.ant-` 均归零；9/9 Playwright 浏览器脚本全绿；用 `@next/bundle-analyzer` 对比迁移前后首屏 JS 体积下降幅度并归档。

#### **Stage 6：独立框架升级 PR（与 UI 迁移彻底解耦）**
- **目标**：对齐 `@next/bundle-analyzer ^16.2.10` 与 `next` 主版本，评估 **React 19.2/19.3** 与 Next.js 16（Turbopack 默认）。
- **门槛与验收**：确认 Node.js `>=20.9`（推荐 22 LTS）；通过 `pnpm build`（Turbopack）、类型检查与全部 9 个浏览器回归脚本；**仅在 React 确认升至 ≥ 19.3 后**，按需试点 `<ViewTransition>` / `AnimateView`（务必配套 `::view-transition-*` reduced-motion 清零规则）。

### 4.4 全部 22 行 / 29 处 Playwright `ant-*` 选择器迁移映射表

| 测试脚本 | 命中行数 / 次数 | 现有 `ant-*` 选择器 | 目标无障碍 / 测试挂点替换 | 迁移阶段 |
| :--- | ---: | :--- | :--- | :--- |
| `cf-access-browser.py` | 7 行 / 10 处 | `L91,93,122,125` `.ant-select-dropdown` / `.ant-select-item-option`；`L113` `.ant-form-item`；`L114` `.ant-select-selection-item-remove`；`L148` `.ant-form-item-explain-error` | `get_by_role("listbox")` / `get_by_role("option", name=...)`；`[data-slot="field"]` 或 `get_by_label(...)`；芯片移除按钮 `get_by_role("button", name="移除 ...")`；错误文案 `get_by_role("alert")` | Stage 5 |
| `cf-xhttp-browser.py` | 5 行 / 7 处 | `L99,120,124` `.ant-select-dropdown` / `.ant-select-item-option`；`L129` `ant-select-item-option-disabled`（无点）；`L137` `.ant-popover` | `get_by_role("listbox")` / `get_by_role("option")` + `expect(option).to_be_disabled()`（或 `aria-disabled="true"`）；`get_by_role("dialog")` 或 `[data-testid="cf-origin-popover"]` | Stage 5 |
| `resource-lifecycle-browser.py` | 5 行 / 5 处 | `L70,101` `.ant-collapse-header`；`L82` `.ant-select-item-option`；`L87,92` `.ant-modal-confirm-title` | `get_by_role("button", name="部署资源核对")`；`get_by_role("option", name="Retired entry")`；`get_by_role("alertdialog").get_by_text(...)` | Stage 3 / 5 |
| `xhttp-profiles-browser.py` | 2 行 / 3 处 | `L76,77` `.ant-select-dropdown` / `.ant-select-item-option` | `get_by_role("listbox")` / `get_by_role("option", name=text)` | Stage 5 |
| `system-info-browser.py` | 1 行 / 2 处 | `L68` `.ant-card` + `.ant-card-head-title` | `page.locator("section").filter(has=page.get_by_role("heading", name="硬件与系统"))`（或 `data-testid="system-info-card"`） | Stage 2 |
| `p1-browser.py` | 1 行 / 1 处 | `L112` `.ant-drawer-close` | `get_by_role("dialog").get_by_role("button", name="关闭")`（或 `data-testid="drawer-close"`） | Stage 3 / 5 |
| `security-closeout-browser.py` | 1 行 / 1 处 | `L86` `.ant-modal-footer button` | `dialog.get_by_role("button", name="确认" / "保存")` | Stage 5 |
| `node-preset-access-browser.py` | 0 / 0 | — | 无需改动（已全用 role/label/text） | — |
| `usage-browser.py` | 0 / 0 | — | 无需改动（已全用 role/label/text） | — |

### 4.5 风险登记与回滚原则

| 风险 | 严重度 | 缓解策略 | 回滚方式 |
| :--- | :--- | :--- | :--- |
| Tailwind v4 Preflight 破坏未迁移 AntD 组件 | 高 | Stage 0 严格用 `@layer theme, base, antd, components, utilities;` + `<StyleProvider layer>` | 单独 PR 回退 `globals.css` / `providers.tsx` |
| 过渡期双框架导致暂时性 Bundle 增大 | 中 | 严控单阶段时长；`lucide-react` 按需导入；Stage 5 立刻卸载 AntD 兑现瘦身 | 阶段内按路由懒加载隔离 |
| OKLCH 色值在老旧浏览器或 sRGB 裁切偏色 | 中 | 落地前统一 gamut-map 并检查 Hex fallback；自动化校验双主题对比度 | 仅回滚 `tokens.css` 变量表 |
| `shadcn` / Base UI 混用导致抽屉或弹窗焦点陷阱缺陷 | 中 | 启用 `shadcn` MCP + Playwright 键盘 Tab/Esc 与焦点回归校验 | 按页面组件级回退 |
| 混合升级 Next.js 16 混淆 UI 故障归因 | 高 | 严格锁死在独立 Stage 6 PR，不与任何 Stage 0–5 合并 | 独立 PR 回滚框架版本 |

### 4.6 待用户拍板的 5 个关键决策

1. **路线选择**：确认按 **C → B 分阶段彻底迁移至 Tailwind v4 + shadcn/ui**（推荐），还是因工期受限仅执行 **方案 A（AntD 6 深度调优）**？
2. **shadcn/ui 底层原语**：确认使用 2026 默认 **Base UI**（自带 Combobox/NumberField、`coss ui`/`@cloudflare/kumo` 同轨，推荐），还是为极致节省 ~15–25 KB gz 选择 **Radix UI**？
3. **Next.js 16 + React 升级时机**：将独立 PR（Stage 6）放在 **UI 重构完成后**（推荐，先修 P0 和视觉），还是**最先对齐** `@next/bundle-analyzer ^16.2.10` 的版本漂移？
4. **规范与设计系统固化**：是否同意在仓库根目录新增 **`DESIGN.md`** 作为后续所有人工与 AI Agent 修改前端 UI 的强制约束文档，并同步启用 `shadcn` MCP + Playwright `toHaveScreenshot` 基线？
5. **地图视图组件偏好**（见第五部分）：`/servers` 可选「地图视图」采用 **`cobe` v2 懒加载球面/平面双态**（~5–6 KB gz，推荐）、零运行时 **`dotted-map` 静态 SVG 点阵图**，还是 **`react-simple-maps` v5 + `world-atlas` 110m 可点击 2D 矢量图**（~35–55 KB gz 懒加载）？

---

## 第五部分：图形化控件与可视化全面升级方案（可随重构一并落地）

针对“当前界面偏重纯文字、纯表格与标签堆砌，缺乏现代图形化控件”的痛点，我们进一步盘点了真实后端 API 字段并调研了 2026 年底成熟轻量图形控件生态。完整细节见 [graphical-upgrade-map.md](./graphical-upgrade-map.md) 与 [graphical-controls-scout.md](./graphical-controls-scout.md)。

### 5.1 核心结论与体积预算

**无需引入第二套重型图表 / GIS / 拓扑引擎**（不装 ECharts 6、MapLibre GL、Nivo、Unovis、AntV G6 或 Cytoscape）。在 NextPanel **已安装的 Recharts 3.7 + `@xyflow/react` 12 + Tailwind v4 + shadcn/ui（Base UI）** 之上，全站图形化升级仅需：

- **非懒加载净增：`~6–15 KB gz`**（主要为 `@number-flow/react` 与按需解锁图标，其余环图、分段条、3×3 与 24×7 热力格均为 0 KB 依赖的纯 CSS Grid / 内联 SVG）；
- **可选懒加载净增：`~5–6 KB gz`**（`cobe` v2 地图视图 via `next/dynamic`，或 `dotted-map` 0 KB 运行时）；
- **远低于 Stage 5 卸载 AntD 带来的净瘦身收益**（移除 `@ant-design/cssinjs` + `@rc-component/*` 约 50–120 KB+ gz/路由）。

> **表格性能红线**：严禁在 `/servers`、`/nodes` 表格行内挂载 20+ 个 Recharts `<ResponsiveContainer>`；单元格内统一使用 `<1 KB` 纯 CSS / 裸内联 SVG 微组件（`ProgressRing`、`SplitBar`、`LatencyBar`、`StatusDotLabel`），Recharts 3.7 仅用于页级 KPI、详情趋势图、`/usage` 抽屉与检查器。

### 5.2 图形化控件库选型矩阵（保留 / 新增 / 跳过）

| 类别 | 推荐方案（保留 / 新增） | 协议 / React 19 | 增量体积（gz） | 明确跳过（重复 / 过重 / 风险） |
| :--- | :--- | :--- | :--- | :--- |
| **KPI 与微组件** | **保留 Recharts 3.7** + **shadcn `chart.tsx`**（已付费）；新增 **`@number-flow/react`**（~8.3k stars）；拷贝 **Tremor Raw** 纯结构思路（`Tracker`、`BarList`、`CategoryBar`、`ProgressCircle`）及自建内联 SVG 微原子 | MIT / 兼容（Tremor Raw 为 Apache-2.0 纯 JSX） | ~3.8–6.8 KB（`number-flow`）+ 0–1 KB（SVG/CSS） | **跳过 `@tremor/react`**（Tailwind v4 下已停滞/不兼容）、**ECharts 6**（100–360 KB）、**Nivo**、**Unovis**、营销流光卡片 |
| **地理地图与航线弧** | 可选懒加载 **`cobe` v2**（~6.1k，内置 `flatten` `0..1` 球面↔平面切换、标记、弧线与 CSS 锚点 Tooltip）；或预编译 **`dotted-map`**（~240+）；或懒加载 **`react-simple-maps` v5** + `world-atlas` **110m** | MIT / 全部兼容（`rsm` v5 为 TS+R19 重写，注意删去旧版 `style={{default,hover,pressed}}`） | **~5–6 KB 懒加载**（`cobe`）/ ~0 KB（`dotted-map`）/ ~35–55 KB（`rsm` v5 + 110m） | **跳过 `maplibre-gl`**（200–350 KB + 外部瓦片请求）、**ECharts `geo`/`lines`**（200–400 KB）、`world-atlas` 50m（200–250 KB） |
| **热力格与心跳条** | **纯 Tailwind v4 CSS Grid + OKLCH `color-mix()`**（3×3 运营商延迟热力格、24h×7d `UsageBucket` 流量热力格）；自写/极简 CSS 状态药丸条（参考 OpenStatus 视觉语法） | 自有代码 | **~0 KB** | **勿大段搬运 `openstatus` 源码**（AGPL-3.0 传染风险）；除非未来需缩放刷选，否则不引 `@visx/heatmap` v4 |
| **流媒体/AI 解锁图标** | **`@lobehub/icons`**（OpenAI/Claude/Gemini）+ **`simple-icons`**（流媒体等）+ **Lucide** 回退 | MIT + CC0（须遵守商标规范；**`simple-icons` 已因商标请求移除 OpenAI**） | ~1–4 KB 按需摇树 | **严禁 Google Favicon 等外链 CDN**（离线破图 + 泄露域名） |
| **拓扑与链路图** | **保留 `@xyflow/react` 12**（已付费）+ 新增 **`@dagrejs/dagre`**（~5.9k）LR 自动布局 | MIT / 原生 R19 | 仅 Dagre（随拓扑 chunk 懒加载） | **跳过 `@antv/g6` v5**（Canvas/WebGL 过重，R19 扩展风险）、**`cytoscape`**（~136 KB gz） |
| **图形化交互控件** | **Base UI `RadioGroup`**（协议预设卡 + 静态参考指标条 + 迷你 SVG 路径）、**`ToggleGroup`**（表格↔卡片↔地图切换）、**`Slider`**（阈值滑块）、点击式命名 Token 构建器（确需拖拽再加 **`@atlaskit/pragmatic-drag-and-drop`** ~4.7 KB） | MIT / 原生 R19（可选 DnD Apache-2.0） | ~0 KB（可选 +4.7 KB） | 禁用表内雷达图、3D 饼图、玻璃拟态表格及无休止闪烁特效 |

### 5.3 基于真实后端 API 字段的全站图形化替换总表

> 下表严格区分 **`Ready now`**（现有接口字段直出）与 **`Needs backend / Minor API field`**（严禁前端造假指标）。

| 页面 / 模块 | 当前纯文字 / 纯表格痛点 | 推荐现代图形化控件 | 真实 API 字段支撑 | 视觉收益 | 数据就绪度 | 归并阶段 |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| **`/login`** | 蓝紫斜向渐变 + 4 张毛玻璃卡 | 双主题自适应极简拓扑线条/点阵 SVG 插画 + 主题切换器 | 无（静态装饰） | **High** | Ready now | Stage 1 |
| **`/usage`** | 纯数字 KPI + 粗糙手写 `600×195` 裸 `<svg>` 柱图 | 5 态比例构成条、新鲜节点迷你环、相对带宽微条、3 阶段接入管线；`UsageHistory` 升为 **Recharts 堆叠柱或 24h×7d CSS 热力格** | `UsageOverview`、`UsageRow.{upRate,downRate}`、`UsageNode`、`UsageHistoryPoint`（168 小时槽） | **High** | Ready now（全局跨订阅 7d 总览 **Needs backend**） | Stage 2 |
| **`/servers/[id]` `MetricsChart` / `HardwareInfoCard`** | 双图裁切重叠、`Statistic` 空格 `38 %`、`Descriptions` 堆文字 | `syncId` 双图联动 + KPI 内嵌 60 点 Sparkline + 硬件图标规格瓦片与容量条 | `Server.{cpuUsage,memUsage,diskUsage,networkIn,networkOut,systemInfo}`、`GET /metrics/servers/:id` | **High** | Ready now | Stage 2 |
| **`/servers/[id]` `IpCheckCard`** | 9 项 OS Emoji、3×3 纯文字延迟表、回程纯文字跳点 | **双分组流媒体/AI 解锁图标矩阵**、**3×3 运营商 × 城市延迟热力格**、**回程跳点瀑布图**（ASN 胶囊 + 红色虚线超时槽） | `ServerIpCheck`、`routeData.inbound[]`、`routeData.outbound[].hops[]` | **High** | Ready now | Stage 2 |
| **`/recommends`** | `borderTop` 裁切、破损 Google favicon | 干净中性卡片 + 本地首字母/分类单色徽章 + 地区筛选芯片 | 现有推荐字段 | **Med** | Ready now | Stage 2 |
| **`/servers`**（表格与 `ServerCard`） | 3 行彩色数字挤出 `操作`、无概览、孤立 `GfwDot` | **4–5 格 KPI Bento**（状态分段条/GFW/Agent/总吞吐）、行内三轨条、等高 3 圆环 `ServerCard`、延迟信号条、**可选国家级世界地图视图切换** | `Server.{status,cpuUsage,memUsage,diskUsage,pingMs,networkIn,networkOut,countryCode,ipCheck.gfwBlocked}` | **High** | Ready now（城市经纬度 **Minor API field**；历史 ping 曲线与 30d Uptime 条 **Needs backend**） | Stage 3 |
| **`/nodes`、`NodePresetModal`、`NodePort`、`BatchRenameModal`** | `<Select>` 下拉选预设、长紫/青链式 Tag、两列流量数字 | **2 列可视化预设 RadioCard + 迷你 SVG 路径图**、紧凑链路徽章（`🇸🇬 → 🇯🇵`）、合并流量占比条、`CF:443 → 源:2053` 映射微图、命名 Token 差异预览 | `NodePreset`、`Node.{exitServer,trafficUpBytes,trafficDownBytes,cfOriginRoute}`、`BatchRenamePlanItem` | **High** | Ready now（预设 4 维评分属前端静态参考） | Stage 3 |
| **`/subscriptions`、`CfAccessFields`、`CfUsageStatus`** | 单订阅 20 个重复彩虹 Tag、大段 Alert 预警与候选表 | 折叠头 **国旗聚类 + CF 保护占比条**、分流规则流程图、**月度批次额度仪表**、**地区覆盖点阵**、**候选 IP 延迟对比条** | `Subscription`、`CfOptimizationStatus.{regions,missingRegions,profiles,budget}`、`CfAccessCheckResult` | **High** | Ready now | Stage 3 |
| **`/nodes-v2`** | 3 列穿卡连线、浮层遮挡检查器、裸灰 MiniMap | **`@dagrejs/dagre` LR 布局**、不透明遥测节点卡（3 迷你环）、状态/延迟编码边 + 药丸、悬停整链高亮降噪、**停靠式右侧检查器**、语义 MiniMap | `Server.{cpu,mem,disk,pingMs,status}` + `Node.{enabled,status,lastReachable,lastLatency,traffic*}` | **High** | Ready now | Stage 4 |
| **`/external-nodes`、`/audit-logs`、`/users`、`/invite-codes`** | 重复状态点、裸 log `<div>`、3 格 `Statistic` | 顶部仅加轻量筛选/分布条 + `/invite-codes` 合并额度条 + `/audit-logs` 接入 `LogTerminal`；**核心记录保持高密度表格（勿过度图表化）** | 现有管理与审计字段 | **Low–Med** | Ready now | Stage 5 |

### 5.4 API 边界条件与无障碍回退护栏（verifier #21 核定）

1. **`NodePreset.accessMode` 为可选字段**（[api.ts:44-45](../../apps/web/src/types/api.ts#L44-L45) 明确禁止凭域名推测 CF 保护态）：迷你 SVG 路径图在 `accessMode === undefined` 时须渲染中性未知路径；预设卡片的“速度 / 隐蔽性 / CDN / UDP”条形指标必须注明“静态协议参考，非实测值”。
2. **`CfOptimizationStatus.budget` 字段可空/可选**：月度批次额度仪表须优雅处理 `null`（展示“未配置/暂不可用”，不渲染 `NaN` 或 0/0）。
3. **`UsageHistoryPoint.{upBytes,downBytes}` 为 `string`（BigInt 序列化）**：传给 Recharts / 热力格前必须安全转换（`Number(...)`），并完整保留业务语义提示——“空缺时段表示无已观测记录，不代表零流量；不用于计费”（现行实现位于 [UsageHistory.tsx](../../apps/web/src/components/subscriptions/UsageHistory.tsx)）。
4. **`UsageRow.actualEdgeIp` 在 `evidence: 'SERVER_CREDENTIAL'` 时为 `null`**：严禁基于使用观测行伪造“实际边缘 IP”路径图。
5. **地图组件安全降级与未定位兜底**：`cobe` v2 必须通过 `next/dynamic(..., { ssr: false })` 懒加载；在 `prefers-reduced-motion` 下暂停自动旋转 / 切 `flatten: 1`；WebGL 不可用时降级 2D 列表或静态 SVG；对于 `countryCode === null` 的未定位服务器，在地图底部以药丸汇总显示（如“未定位 2 台”），严禁静默丢弃。另注：资源生命周期折叠栏位置为 [ResourceLifecyclePanel.tsx](../../apps/web/src/components/servers/ResourceLifecyclePanel.tsx#L44)。

### 5.5 统一归并后的 Stage 0–6 图形化落地映射

> 本映射已将 [graphical-upgrade-map.md](./graphical-upgrade-map.md) 与 [graphical-controls-scout.md](./graphical-controls-scout.md) 的阶段标签全部对齐至本报告第四部分的 **Stage 0–6**：

| 统一阶段 | 图形化控件落地范围 | 关键新增依赖（gz） |
| :--- | :--- | :--- |
| **Stage 0** | `--chart-1..5` 与热力 OKLCH Token；自建共享微原子（`ProgressRing`、`SplitBar`、`LatencyBar`、`StatusDotLabel`、`Tracker`）；P0 修复与 `@layer` 隔离 | ~0 KB |
| **Stage 1** | `/login` 双主题极简拓扑 SVG 插画；壳层/`Cmd+K`；安装 `@number-flow/react`（供全局 KPI 卡片复用） | ~3.8–6.8 KB |
| **Stage 2** | `/usage`（Recharts 堆叠柱 / `24h×7d` CSS 热力格、5 态条、3 阶段管线、速率微条）+ `/servers/[id]`（`syncId` 双图、Sparkline KPI、`HardwareInfoCard` 规格瓦片、`IpCheckCard` 解锁矩阵/3×3 延迟热力格/回程瀑布图）+ `/recommends`（去外链 favicon 卡片） | ~1–4 KB（图标按需） |
| **Stage 3** | `/servers`（KPI Bento、三轨条、圆环 `ServerCard`、延迟信号条、可选懒加载 `cobe` v2 / `dotted-map` 地图视图）+ `/nodes`（预设 RadioCard + SVG 路径、链路徽章、流量占比条、`NodePort` 映射图、`BatchRenameModal` Token 预览）+ `/external-nodes` + `/subscriptions`（国旗聚类、CF 保护条、额度仪表、地区点阵、候选延迟条） | ~5–6 KB **懒加载**（`cobe`）或 ~0 KB（`dotted-map`） |
| **Stage 4** | `/nodes-v2`（`@dagrejs/dagre` LR 布局、带迷你环不透明节点卡、状态/延迟编码边与药丸、悬停整链降噪、停靠式检查器、语义 MiniMap） | 仅 Dagre（随拓扑 chunk） |
| **Stage 5** | `/audit-logs`（动作筛选条 + `LogTerminal`，保持表格）、`/invite-codes`（合并额度条）、`/users`（角色条，保持表格）、Base UI `ToggleGroup`/`Slider` 收口并卸载 AntD | **大幅净减重** |
| **Stage 6** | 独立 Next.js 16 + React 19.3 PR → 按需在「表格↔卡片↔地图」切换上启用 `<ViewTransition>` | ~0 KB |
