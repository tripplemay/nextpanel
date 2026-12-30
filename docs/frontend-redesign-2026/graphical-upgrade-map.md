# NextPanel 现代图形化控件替换清单（基于真实后端 API 字段）

> **约束说明**：本文所有图形化改造建议严格锚定 `apps/web/src/types/api.ts`、`apps/web/src/types/usage.ts` 及现有页面已消费的真实接口字段；凡后端当前未返回的时序/聚合/经纬度数据，均明确标注为 `Minor API field` 或 `Needs backend`，绝不虚构指标。  
> **配套阅读**：总方案见 [README.md](./README.md)，视觉语言规范见 [design-language-2026.md](./design-language-2026.md)，开源图形库选型见 [stack-and-oss-scout.md](./stack-and-oss-scout.md) / [graphical-controls-scout.md](./graphical-controls-scout.md)。  
> **仓库状态**：严格只读调研，未修改任何代码。

> [!NOTE]
> **阶段编号与边界核对说明（以 [README.md](./README.md) Stage 0–6 为准）**：本专项初稿使用 1–5 域阶段编号；统一归并关系为——基础微组件 → **Stage 0**、`/login` 插画与 `@number-flow/react` → **Stage 1**、`/usage` + `/servers/[id]` + `/recommends` → **Stage 2**、`/servers` + `/nodes` + `/external-nodes` + `/subscriptions` → **Stage 3**、`/nodes-v2` → **Stage 4**、`/audit-logs` + `/invite-codes` + `/users` + 卸载 AntD → **Stage 5**、Next.js 16 / React 19.3 → **Stage 6**。
> 另已按代码复核补充：`NodePreset.accessMode` 为可选字段（[api.ts:44-45](../../apps/web/src/types/api.ts#L44-L45)）、`CfOptimizationStatus.budget` 字段可空、`UsageHistoryPoint.{upBytes,downBytes}` 为 string BigInt（见 [UsageHistory.tsx](../../apps/web/src/components/subscriptions/UsageHistory.tsx)）、`UsageRow.actualEdgeIp` 在 `SERVER_CREDENTIAL` 证据下为 `null`、[ResourceLifecyclePanel.tsx](../../apps/web/src/components/servers/ResourceLifecyclePanel.tsx#L44) 行号修正为 `:44`。

---

## 1. 执行摘要

NextPanel 当前界面“文字 + 表格 + 彩色 Tag 堆砌”特征明显（例如 `IpCheckCard` 用 `✅/⚠️/❌/🚫` 表达 9 项解锁状态、`RouteInboundTable` 用纯文字表格展示 3×3 延迟矩阵、`NodePresetModal` 用下拉框选协议预设、`servers/page.tsx` 把 CPU/内存/磁盘堆成 3 行彩色数字且挤出 `操作` 列）。与此同时，后端其实**已经返回了丰富的结构化数值、布尔、枚举、地理国家码、跳点延迟与时序数据**，完全可以在不改或极少改后端的前提下，完成一次高信噪比的图形化升级。

- **可直接落地（`Ready now`）**：绝大多数核心升级直接复用现有响应字段（`Server`、`ServerMetric`、`ServerIpCheck`、`Node`、`NodePreset`、`CfOptimizationStatus`、`UsageOverview`、`UsageHistoryPoint`、`InviteCode`、`AuditLog`）。
- **需克制处（勿过度图表化）**：`/audit-logs`、`/users`、`/external-nodes` 的原始列表及 SSH 执行日志仍应以高密度可扫描表格 + 等宽终端为主，仅在顶部加轻量汇总条或行内微指标，避免为“好看”而牺牲排查效率。
- **阶段对齐**：`Stage 1`（基础组件/Token 与 P0 修复）→ `Stage 2`（`/servers` & `/servers/[id]`）→ `Stage 3`（`/nodes` & `/nodes-v2`）→ `Stage 4`（`/subscriptions` & `/usage`）→ `Stage 5`（管理/辅助页收尾）。

---

## 2. Top 8 高 ROI 图形化升级（优先落地）

| 排序 | 页面 / 组件 | 替换内容（现状 → 图形化方案） | 真实字段支撑 | Visual Impact | Data Readiness | 建议阶段 |
| :---: | --- | --- | --- | :---: | :---: | :---: |
| **1** | `/servers/[id]` `IpCheckCard` | 9 项 `✅/⚠️/❌/🚫` Emoji + 纯文字描述 → **流媒体 / AI 服务解锁图标矩阵**（品牌单色/弱底徽章 + 区域角标 + 状态环点） | `ServerIpCheck.{netflix,netflixRegion,disney,disneyRegion,youtube,youtubeRegion,hulu,bilibili,openai,claude,gemini,gfwBlocked,ipType}` | **High** | Ready now | Stage 2 |
| **2** | `/servers/[id]` `IpCheckCard` | `RouteInboundTable` 3×3 文字延迟表 → **3×3 运营商 × 城市延迟热力格**（色阶编码 + 居中 mono 数值 + `<50/50-150/>150ms` 图例） | `ServerIpCheck.routeData.inbound[].{isp,city,pingMs,loss}` | **High** | Ready now | Stage 2 |
| **3** | `/servers/[id]` `IpCheckCard` | `RouteOutboundList` 纯文字跳点列表 → **回程跳点瀑布图 / 条形延迟条**（按 `hop.ms` 绘制横向比例条，AS4134/4837/9929/58453 标签高亮，超时 `*` 虚线标红） | `ServerIpCheck.routeData.outbound[].{isp,city,pingMs,tcpMs,loss,hops[].{n,ip,asn,org,ms}}` | **High** | Ready now | Stage 2 |
| **4** | `/nodes` `NodePresetModal` | 协议预设 `<Select>` 下拉框 + 文字箭头 → **可视化预设卡片网格**（直连 vs Cloudflare CDN 路径示意图 + 速度/隐蔽性/CDN/UDP 迷你属性条） | `NodePreset.{value,label,description,accessMode,disabled,tags}` | **High** | Ready now | Stage 3 |
| **5** | `/servers` 列表 & `ServerCard` | 3 行纯数字 CPU/内存/磁盘 + 顶部空旷 → **KPI 汇总条（在线/离线/GFW 封锁/待升级）+ 行内微型进度条/圆环仪表 + 延迟分段标尺** | `Server.{status,cpuUsage,memUsage,diskUsage,pingMs,networkIn,networkOut,agentVersion,ipCheck.gfwBlocked}` | **High** | Ready now | Stage 2 |
| **6** | `/servers` 地理视图切换 | 纯列表/卡片 → **轻量世界地图视图（按 `countryCode` 国家质心落点 + 在线状态点 + 悬停摘要卡）**，并可复用叠加链式拓扑弧线 | `Server.{countryCode,region,status,pingMs}` + `Node.{serverId,exitServerId}` | **High** | Ready now（国家级质心）；城市级精确定位需 `Minor API field` | Stage 2/3 |
| **7** | `/nodes-v2` `ServerFlowNode` / `MultiChainEdge` | 扁平文字卡 + 遮挡式浮层检查器 → **带 CPU/Mem/Disk 迷你状态环的遥测节点卡 + 延迟/启用态编码弧线 + 停靠式检查器内嵌微图** | `Server.{cpuUsage,memUsage,diskUsage,pingMs,status}` + `Node.{lastLatency,lastReachable,trafficUpBytes,trafficDownBytes,enabled}` | **High** | Ready now | Stage 3 |
| **8** | `/subscriptions` & `CfUsageStatus` | 每行重复 4 个彩虹 Tag（每订阅 20 个同款 pill）+ 大段文本预警 → **区域测点健康点阵 + CF 保护占比条 + 月度批次额度进度仪表 + 精简服务器国旗聚类标签** | `Subscription.{cfOnly,cfProtectedNodeIds,nodes,externalNodes}` + `CfOptimizationStatus.{regions,missingRegions,profiles,budget}` | **High** | Ready now | Stage 4 |

---

## 3. 分页面全量替换清单

### 3.1 `/servers`（表格视图 & `ServerCard`）

| 当前展示与位置 | 真实 API 字段 | 推荐现代图形化控件 | Impact | Data Readiness | Stage |
| --- | --- | --- | :---: | :---: | :---: |
| 顶部无概览 KPI，直接进工具栏 + Alert（`servers/page.tsx:531-670`） | `Server.{status,ipCheck.gfwBlocked,agentVersion,pendingAgentUpdate,pingMs,networkIn,networkOut}`（前端直接聚合） | **4–5 格顶部 KPI Bento**：在线/离线（含状态比例分段条）、GFW 状态（正常/封锁/未检三色条）、Agent 版本健康度（最新/待升级环）、汇总实时上下行吞吐（等宽动态数字） | **High** | Ready now | Stage 2 |
| 表格「资源」列 3 行文字数字 `CPU 38% / 内存 61% / 磁盘 45%`（`servers/page.tsx:373-395`） | `Server.{cpuUsage,memUsage,diskUsage}` | **紧凑三轨水平条（带 70%/90% 阈值刻度）** 或 `ServerCard` 内 **3 枚 44px SVG 圆环仪表（Radial Gauge）**，色阶对齐语义 token，腾出列宽让 `操作` 不再溢出 | **High** | Ready now | Stage 2 |
| 表格「网络」列亮绿/亮蓝文字 `↑/↓`（`servers/page.tsx:396-405`） | `Server.{networkOut,networkIn}` | **安静等宽上下行数值 + 相对集群峰值微比例条**（中性底色 + 细线指示，避免满屏荧光绿/蓝） | **Med** | Ready now | Stage 2 |
| 表格「延迟」列纯彩色数字 `42 ms`（`servers/page.tsx:406-415`） | `Server.pingMs` | **延迟数值 + 3–4 格信号强度条 / 子弹标尺**（≤50ms 满格绿，≤150ms 黄，>150ms 红，null 灰）；注：**历史延迟曲线**目前仅返回单值 `pingMs` | **Med** | Ready now（标尺）；趋势微图 **Needs backend** | Stage 2 |
| `GfwDot` 7px 孤立小圆点（`servers/page.tsx:65,353`、`ServerCard.tsx:9-28`） | `Server.ipCheck.gfwBlocked` | **语义图标微胶囊**（盾牌正常 / 盾牌警告 / 灰色问号，悬停展示 `gfwCheckedAt`） | **Med** | Ready now | Stage 2 |
| `Segmented` 仅「表格 / 卡片」两视图（`servers/page.tsx:581-605`） | `Server.{countryCode,region,status,pingMs}`（已有 `flag-icons` ISO 码） | 新增第 3 项 **「地图视图」**：`d3-geo` + `world-atlas` / `dotted-map` 点阵世界地图，按 `countryCode` 国家质心落点并显示在线脉冲/汇总悬浮卡 | **High** | Ready now（国家级）；城市经纬度 **Minor API field** | Stage 2/3 |
| `ServerCard` 顶部名称与 IP 碰撞 + 行高不一（`ServerCard.tsx:76-103`） | `Server.{name,ip,countryCode,region,provider}` | 重构为 **等高遥测卡片**：顶部国旗+名称/IP 垂直双行（修复 0px 碰撞），中部 3 圆环仪表，底部收起至最多 2 个标签 `+N` 与 1 枚延迟信号条 | **High** | Ready now | Stage 1/2 |
| `ResourceLifecyclePanel` 折叠条纯文字计数（`ResourceLifecyclePanel.tsx:44`） | `/resources` 返回 `{tasks, findings, retirements}` | 仅在有非零项时以 **状态分段胶囊** 高亮（全部为 0 时折叠为安静单行芯片，减少主页面顶部视觉噪声） | **Low** | Ready now | Stage 2 |
| 表格行内「心跳」时间文字 `几秒前` | `Server.lastSeenAt` | 保持相对时间文案 + 仅在超时/离线时提升视觉权重（注：历史心跳条如 OpenStatus Uptime Strip 需后端持久化心跳状态桶） | **Low** | 历史条 **Needs backend** | 暂缓 |

---

### 3.2 `/servers/[id]`（服务器详情）

| 当前展示与位置 | 真实 API 字段 | 推荐现代图形化控件 | Impact | Data Readiness | Stage |
| --- | --- | --- | :---: | :---: | :---: |
| 顶部 4 格 `Statistic` 纯数字 + `38 %` 空格 + 非对称网速字号（`servers/[id]/page.tsx:439-460`） | `Server.{cpuUsage,memUsage,diskUsage,networkIn,networkOut}` + `latestMetrics[]` | **KPI Bento + 内嵌 60 点迷你 Sparkline**：CPU/内存/根分区用圆环或数字+底部 Sparkline（数据源已由 `GET /api/metrics/servers/:id` 返回！），网速卡双指标对称排版 + 迷你双向趋势 | **High** | Ready now | Stage 2 |
| `HardwareInfoCard` 大段 `Descriptions` 键值文字（`HardwareInfoCard.tsx:79-105`） | `Server.systemInfo.fields.{cpuModel,cpuLogicalCores,architecture,memoryTotalBytes,rootTotalBytes,rootFsType,osName,osVersion,kernelVersion,virtualizationSystem,virtualizationRole}` + `diskUsage` + `memUsage` | **硬件规格图标瓦片网格**：CPU（芯片图标+核数+架构徽章）、内存（`已用/总量` 容量条，由 `memoryTotalBytes * memUsage` 推导，注明估算）、根盘（容量条+`ext4` 徽章）、OS/内核/KVM 角色胶囊条 | **Med** | Ready now | Stage 2 |
| `IpCheckCard` 9 项 Emoji 状态文字（`IpCheckCard.tsx:25-55,274-322`） | `ServerIpCheck.{netflix,netflixRegion,disney,disneyRegion,youtube,youtubeRegion,hulu,bilibili,openai,claude,gemini,gfwBlocked,ipType,asn,org,country,city}` | **双分组图标解锁矩阵**（「流媒体」5 格 + 「AI 服务」3 格 + 「GFW / IP 类型」徽章头）：每格含矢量图标/单色徽章 + 服务名 + 解锁状态色条 + 地区角标（如 `SG`），彻底移除 `✅/⚠️/❌/🚫` Emoji | **High** | Ready now | Stage 2 |
| `IpCheckCard` `RouteInboundTable` 3×3 纯文字表格（`IpCheckCard.tsx:83-123`） | `ServerIpCheck.routeData.inbound[].{isp,city,pingMs,loss,source}` | **3×3 运营商 × 城市延迟热力矩阵**：背景色按延迟阈值连续/分段着色（绿→黄→红），居中等宽 `ms` + `loss > 0` 右上角丢包角标，底部配极简图例与 `source` 小字 | **High** | Ready now | Stage 2 |
| `IpCheckCard` `RouteOutboundList` 折叠文字列表（`IpCheckCard.tsx:157-172`） | `ServerIpCheck.routeData.outbound[].{isp,city,pingMs,tcpMs,loss,hops[].{n,ip,asn,org,ms}}` | **回程路由跳点瀑布图（Hop Waterfall）**：折叠头显示 ISP 标签 + 平均/TCP 延迟对比微条 + 丢包标记；展开后每跳绘制横向延迟比例条（超时 `*` 显示红色虚线槽），高亮骨干 ASN 徽章（如 `AS4134`/`AS4809`/`AS9929`） | **High** | Ready now | Stage 2 |
| `MetricsChart` 双 AreaChart 裁剪/刻度重叠（`MetricsChart.tsx:59-121`） | `Metric.{timestamp,cpu,mem,disk,networkIn,networkOut}` | **统一双图联动 Tooltip（`syncId`）**：仅保留水平虚线网格、自动单位缩放（`B/s → KB/s → MB/s`）、固定 Y 轴宽度防裁剪、可切换单曲线显隐 Legend | **High** | Ready now | Stage 1/2 |
| 节点列表与操作日志（`servers/[id]/page.tsx:495-520`） | `Node[]`、`OperationLogEntry[]` | **保持紧凑表格**，仅补充行内上传/下载比例条与操作耗时微条（`durationMs` 相对最大值比例条） | **Low** | Ready now | Stage 2 |

---

### 3.3 `/nodes`、`NodePresetModal`、`BatchRenameModal`、`NodePort`

| 当前展示与位置 | 真实 API 字段 | 推荐现代图形化控件 | Impact | Data Readiness | Stage |
| --- | --- | --- | :---: | :---: | :---: |
| `NodePresetModal` `<Select>` 下拉框选预设 + 纯文本流量箭头（`NodePresetModal.tsx:66-74,299-325`） | `NodePreset.{value,label,description,accessMode,disabled,tags}` | **可视化预设卡片选择器（2 列 Radio Card Grid）**：每张卡片含「直连 / CDN」徽章、精简图标、tags；选中态下方展示 **SVG 迷你流量路径图**（`客户端 → [CF 盾牌] → 入口机 → [出口机/SOCKS5]`），替代纯文本 `join(' → ')`！ | **High** | Ready now | Stage 3 |
| 预设属性对比（仅靠文字 tags） | `NodePreset` 当前无结构化数值评分 | 若要在预设卡显示「速度 / 隐蔽性 / 兼容性 / UDP 支持」4 维迷你条形/点阵指标，可在前端按**固定枚举字典**映射（标注为通用协议特性参考，非实测值）或由后端 `presets` 接口补充元数据 | **Med** | Minor API field（或前端静态字典） | Stage 3 |
| `NodePresetModal` 部署模式与链式出口选择（`NodePresetModal.tsx:227-297`） | `Server.{id,name,countryCode,status}`、`deployMode`、`chainExitType` | **卡片式「单机 vs 链式」切换器（内嵌 1 节点 / 2 节点小图示）** + 出口选择带国旗与实时延迟摘要 | **Med** | Ready now | Stage 3 |
| `/nodes` 表格「名称」列塞入长紫/青链式 Tag（`nodes/page.tsx:161-170`） | `Node.{server.countryCode,exitServer.{name,countryCode},exitType,socksExitName}` | **紧凑可视化链路徽章**（如 `🇸🇬 → 🇯🇵` 或 `🇸🇬 → SOCKS5` 图标胶囊，悬停显示完整名称），大幅节省横向宽度以防止 `连通性`/`操作` 被裁剪 | **High** | Ready now | Stage 3 |
| `/nodes` 表格「↑上传 / ↓下载」两列纯数字（`nodes/page.tsx:203-212`） | `Node.{trafficUpBytes,trafficDownBytes,statsPort}` | **合并为单列「流量占比条」**：上下叠放等宽数值 + 双向/相对服务器总流量比例微条（省出 1 列约 90px 宽度，同时一眼看出主力节点） | **Med** | Ready now | Stage 3 |
| `/nodes` 表格「连通性」列 `StatusDot + Tag` 重复表达（`nodes/page.tsx:214-275`） | `Node.{lastReachable,lastLatency,lastTestedAt}` + session `testResults` | **单枚延迟信号徽章**（状态圆点 + `38ms` mono + 极简相对时间），测试中用轻量骨架脉冲环，不堆叠点+Tag 双重红/绿底 | **Med** | Ready now | Stage 3 |
| `NodePort` 按钮+Warning Tag（`NodePort.tsx:30-37`） | `Node.{publicPort,listenPort,cfOriginRoute.{domain,state,checkedAt,error,ruleId,tlsRuleId}}` | **双端端口映射微图**（`CF:443 ───[状态点]──→ 源:2053`）；点击 Popover 展示 3 步核验检查链（DNS 代理 → Origin Rule → 严格 TLS/防火墙）节点状态图 | **Med** | Ready now | Stage 3 |
| `BatchRenameModal` 纯文字对比表（`BatchRenameModal.tsx:266-315`） | `BatchRenamePlanItem.{currentName,suggestedName,changed}` + `Node.{protocol,transport,tls,exitType}` | **Token 化结构预览**：把建议名拆解展示为可辨识字段胶囊（`[地区] [协议] [传输] [出口]`）并高亮新旧差异字符（Diff 视角），让批量改名一目了然 | **Low** | Ready now | Stage 3 |
| `/nodes` 顶部无汇总概览 | `Node.{status,enabled,lastReachable,trafficUpBytes,trafficDownBytes,exitType}` | **精简单行状态分布条**（运行中 / 已停止 / 异常 / 未部署 比例色带 + 连通率），不挤占垂直空间 | **Med** | Ready now | Stage 3 |

---

### 3.4 `/nodes-v2`（链式拓扑图）

| 当前展示与位置 | 真实 API 字段 | 推荐现代图形化控件 | Impact | Data Readiness | Stage |
| --- | --- | --- | :---: | :---: | :---: |
| `ServerFlowNode` 纯列表卡 + 静态标签 + 孤立蓝 Handle（`ServerFlowNode.tsx:46-108`） | `Server.{status,countryCode,pingMs,cpuUsage,memUsage,diskUsage}` + `directNodes[]` + `chainNodes[]` + `orphanChainNodes[]` | **不透明锌灰遥测节点卡**：头部紧凑显示 **3 枚极细迷你圆环/竖条（CPU/Mem/Disk）**；无链式连接时弱化/隐藏 Handle；左侧「直连」/右侧「链式」改用数量微仪表而非 3 行灰色 pill；悬停整条链路高亮、非相关节点降至 ~30% 透明度 | **High** | Ready now | Stage 3 |
| `MultiChainEdge` 固定 4–5px 粗实线 + 3 列网格穿卡（`MultiChainEdge.tsx:31-66`、`topology-utils.ts:96-109`） | `ChainEdgeData.chainNodes[].{enabled,status,lastReachable,lastLatency}` | **`@dagrejs/dagre` LR 自动布局**（消除穿卡）+ 细线（1.5–2.5px）按启用/连通状态编码（异常虚线红、禁用淡灰、选中流动虚线动画）+ **悬浮药丸同时展示链路数与最优/最低延迟**（如 `2 条 · 69ms`） | **High** | Ready now | Stage 3 |
| `TopologyInspectorPanel` 浮层挡图 + 9 图标按钮 + Tag 汤（`TopologyInspectorPanel.tsx:58-127`） | `Node` 全部字段 | **停靠式右侧抽屉（或移动端 Bottom Sheet）**，不再遮盖画布；节点行用精简协议徽章 + **流量比例条** + 最多 3 个主操作（开关/部署/测试）+ `⋯` 菜单；顶栏补充该服务器 mini CPU/Mem/Disk 仪表条 | **High** | Ready now | Stage 3 |
| 拓扑画布 MiniMap 裸灰块（`nodes-v2/page.tsx:167-172`） | `Server.status` | MiniMap 节点按 `ONLINE`/`OFFLINE`/`ERROR` 语义着色，自定义悬浮控制栏（含「一键重排」「仅看链式」「适应画布」） | **Med** | Ready now | Stage 3 |

---

### 3.5 `/subscriptions`（含 `CfAccessFields` & `CfUsageStatus`）

| 当前展示与位置 | 真实 API 字段 | 推荐现代图形化控件 | Impact | Data Readiness | Stage |
| --- | --- | --- | :---: | :---: | :---: |
| 节点表格每行重复 4 个相同的服务器彩虹 Tag（`subscriptions/page.tsx:212-218`） | `Subscription.nodes[].node.server.{countryCode,region,tags}` | **移除行内重复服务器 Tag**；改为订阅折叠头内一行 **「节点分布微条 / 国旗聚类」**（如 `🇸🇬 ×5  🇺🇸 ×2  外部 ×1`），表内仅保留托管/外部微图标与精简协议 | **High** | Ready now | Stage 4 |
| 订阅头无保护比例视觉指示 | `Subscription.{cfOnly,cfAuto,cfProtectedNodeIds,nodes,externalNodes}` | **小型分段构成条（Stacked Segment Bar）**：一眼区分「CF CDN 保护 / 直连托管 / 外部节点」数量与比例 | **Med** | Ready now | Stage 4 |
| `LinkTabs` / `HomeProxyTab` 大段步骤文本 + 硬编码绿按钮（`subscriptions/page.tsx:654-758`） | `SubFormat[]` | **可视化分流规则流程图**（取代 5 个 Emoji Tag `🚫/🤖/🎬/🇨🇳/🌐`）+ **带图标的 3 步安装进度条** + 统一高对比度品牌导入按钮 | **Med** | Ready now | Stage 4 |
| `CfAccessFields` 大段 `Alert` 堆叠文字说明与候选列表（`CfAccessFields.tsx:100-156`） | `CfOptimizationStatus.{enrollment,budget,regions,missingRegions,profiles[].candidates}`、`CfAccessCheckResult.audit.findings` | **可视化状态卡片**：(1) 风险检查结果改为**分项核验清单图标卡**（通过/警告/未验收）；(2) 测点状态改为**地区健康点阵**；(3) 候选 IP 展示**横向延迟对比条** | **High** | Ready now | Stage 4 |
| `CfUsageStatus` 候选池纯表格 + 大段 Alert 文本（`CfUsageStatus.tsx:58-99`） | `CfOptimizationStatus.{regions,missingRegions,budget.{used,monthlyLimit,remaining,estimatedMonthlyBatchesTotal,dailyRequestLimitPerProbe},profiles[].{region,stale,error,candidates[].{ip,latency,failed}}}` | **月度批次额度仪表/分段进度条**（已用 / 剩余 / 估算所需警戒线）+ **地区覆盖状态网格**（新鲜绿/缺失黄/异常红）+ **候选 IP 延迟条形图**（标出复查失败次数） | **High** | Ready now | Stage 4 |

---

### 3.6 `/usage`（含 `UsageHistory`）

| 当前展示与位置 | 真实 API 字段 | 推荐现代图形化控件 | Impact | Data Readiness | Stage |
| --- | --- | --- | :---: | :---: | :---: |
| 顶部 4 格 KPI 数字卡无图表（`usage/page.tsx:106-114`） | `UsageOverview.{rows,nodes,summary}`（按状态前端统计） | KPI 下方叠加 **极简比例分段条**：活动/闲置/陈旧/待同步/撤销中 5 态构成带；新鲜上报节点改为 `x / y` **微型圆环进度** | **Med** | Ready now | Stage 4 |
| 表格「采样速率」列仅显示 `↓ 2.7 MB/s / ↑ 242 KB/s` 纯数字（`usage/page.tsx:133`） | `UsageRow.{downRate,upRate}` | **行内相对带宽微条**（基于当前页最大值归一化），快速定位高流量授权路径 | **Med** | Ready now | Stage 4 |
| 抽屉 `UsageHistory` 手写粗糙裸 `<svg>` 柱图（`UsageHistory.tsx:21-31`） | `UsageHistoryPoint[].{timestamp,upBytes,downBytes}`（近 7 天 × 24h） | 升级为 **Recharts 双色堆叠柱图（上传/下载分离）** 或 **24h × 7d 小时流量热力格**（明确留白表示「无采样」，与零流量区分！），共享悬停 Tooltip 取代原生 `<title>` | **High** | Ready now | Stage 4 |
| 「接入与覆盖」Tab 节点准备列表纯文本 + Tag（`usage/page.tsx:144-149`） | `UsageNode.{eligible,observing,preparedAt,error,fresh,agentVersion}` | **3 阶段小管线指示器**（兼容校验 → 已准备 → 新鲜上报），卡点节点直接标红阶段节点并提示动作 | **Med** | Ready now | Stage 4 |
| 全局跨用户/跨订阅 7 天流量总趋势/热力图 | 当前 `GET /api/usage/:id/history` 仅按单条路径 ID 查询 | 若做总览级流量趋势图或活跃人数折线，需新增聚合接口 | **Med** | **Needs backend** | 暂缓 |

---

### 3.7 其他管理页（克制增强 vs 保持表格）

| 页面 | 当前展示与位置 | 推荐方案（含「保持表格」边界） | Impact | Data Readiness | Stage |
| --- | --- | --- | :---: | :---: | :---: |
| `/external-nodes` | 纯表格 + 重复 `StatusDot`（`external-nodes/page.tsx:149-236`） | 顶部加极简 **连通率与协议构成微条**；行内延迟改用统一信号条。**保持表格为主**（导入/重命名/查看凭据/测试效率最高） | **Low** | Ready now | Stage 5 |
| `/audit-logs` | 纯表格 + 内联裸 log `<div>`（`audit-logs/page.tsx:59-145`） | 顶部可加可选的 **动作分布迷你条/筛选胶囊**（点选即过滤 `CREATE`/`DELETE`/`DEPLOY`/`CREDENTIAL_READ`），并统一替换 `<LogTerminal>`。**核心记录严禁改成花哨图表，保持高密度表格 + JSON Diff + 终端** | **Med** | Ready now | Stage 5 |
| `/invite-codes` | 3 格纯数字 `Statistic` + 表格内 `Progress`（`invite-codes/page.tsx:180-210`） | 合并 3 格为 **1 条总可用额度进度条 + 2 个数字芯片**；行内用更轻量的细进度轨（`usedCount/maxUses`） | **Low** | Ready now | Stage 5 |
| `/recommends` | `borderTop` 裁剪卡片 + 失效 Google favicon（`recommends/page.tsx:113-178`） | 改为干净中性卡片 + **首字母/分类单色徽章**（移除外链 favicon 请求），可按地区标签快速筛选芯片。**不需要复杂图表** | **Med** | Ready now | Stage 5 |
| `/users` | 极简 4 列角色表（`users/page.tsx:86-143`） | 顶部最多一行角色分布计数胶囊（`管理员 / 普通 / 订阅`）；**保持纯净表格**，不强行加图 | **Low** | Ready now | Stage 5 |
| `/login` | 2021 风蓝紫渐变 + 4 个毛玻璃介绍卡（`AuthLayout.tsx:50-158`） | 替换为 **双主题自适应极简拓扑线条/点阵背景插画**（纯 CSS/轻量 SVG，体现 NextPanel 链式代理核心特征）+ 简洁登录卡 + 主题切换器 | **High** | Ready now | Stage 4/5 |

---

## 4. 明确「不该图形化」与暂缓项

1. **勿强加假实时波形或无意义动效**：在 `30s` 轮询或 `15s` 采样的基础设施面板里，不要用虚假的 60fps 心电图波形或装饰性 3D WebGL 地球粒子特效消耗 GPU。
2. **勿在日志/审计/用户管理处牺牲文本密度**：`/audit-logs` 的 `diff` 与 SSH 输出、`/users` 的权限分配、`/external-nodes` 的 URI 批量导入，本质是精准操作任务，强上大图表反而降低运维效率。
3. **严格标明需后端配合才可做的项**（当前切勿在前端伪造）：
   - 城市级精确地图坐标（当前仅 `Server.countryCode`，可先做国家级质心落点）；
   - 服务器历史 Ping 延迟 Sparkline（当前 `Server.pingMs` 仅为最新单值；而 CPU/Mem/Disk/网络则可通过现有 `GET /api/metrics/servers/:id` 立即画 Sparkline）；
   - 类似 OpenStatus 的 30 天 Uptime 心跳竖条（需后端持久化状态变更/心跳桶）；
   - 跨订阅全局 7 天流量总览图（当前仅单条 `usage/:id/history`）。

---

## 5. 按重构阶段的落地顺序建议

| 阶段 | 图形化控件落地范围 | 关键前提 / 依赖 |
| --- | --- | --- |
| **Stage 1（基础层）** | 封装统一微组件：`LatencyBars`、`MiniGauge`、`UsageTrack`、`StatusDotLabel`、`SegmentedStrip`、`ServiceUnlockBadge`、`TrafficPathMini`；修复 `MetricsChart` 裁剪/刻度/联动 | Tailwind v4 + OKLCH tokens + Lucide + Recharts 3.7 `chart.tsx` |
| **Stage 2（服务器域）** | `/servers` KPI Bento + 行内三轨条 + 等高圆环 `ServerCard` + 可选世界地图视图；`/servers/[id]` Sparkline KPI + `HardwareInfoCard` 规格条 + `IpCheckCard` 解锁矩阵/3×3 热力格/回程瀑布图 | 直接复用 `servers`, `metrics`, `ip-check` 现有 API |
| **Stage 3（节点与拓扑域）** | `NodePresetModal` 视觉卡片网格 + 流量路径 SVG；`/nodes` 链路徽章 + 流量占比条 + 端口映射微图；`/nodes-v2` 遥测节点卡 + `@dagrejs/dagre` 自动布局 + 状态编码边 + 停靠式检查器 | 引入 `@dagrejs/dagre`；同步替换相关 `.ant-*` E2E 定位器 |
| **Stage 4（订阅与观测域）** | `/subscriptions` 折叠头国旗聚类 + CF 保护占比条 + 分流规则流程图；`CfAccessFields` / `CfUsageStatus` 月度批次仪表 + 地区覆盖点阵 + 候选延迟条；`/usage` `UsageHistory` 升级 Recharts 堆叠柱/24×7 热力格 + 3 阶段准备管线 | 直接复用 `subscriptions`, `cf-access/optimization`, `usage` 现有 API |
| **Stage 5（收尾页）** | `/audit-logs` 动作分布筛选条 + `LogTerminal`；`/invite-codes` 合并额度条；`/recommends` 去外链 favicon 重塑；`/login` 轻量拓扑线条插画 | 零新后端依赖 |
