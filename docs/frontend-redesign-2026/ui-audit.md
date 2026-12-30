# NextPanel Frontend Visual & Architectural Audit

- **Repository:** `/Users/yixingzhou/project/nextpanel` (read-only audit; zero repo files modified)
- **Target:** `apps/web/src/` (Next.js `^15.1.3`, React `^19.0.0`, Ant Design `^6.5.1`, `@xyflow/react ^12.10.2`, `recharts ^3.7.0`, TanStack Query `^5.62.16`, Zustand `^5.0.2`, `flag-icons ^7.5.0`)
- **Methodology:** Full static source audit across 85 files (82 `.ts`/`.tsx`, 3 `.css`) + automated quantitative script + WCAG 2.x contrast calculations + live Playwright Chromium rendering of the pre-built `.next` app on `127.0.0.1:3418` with synthetic `/api/*` fixtures (19+ desktop/mobile light & dark screenshots, zero console/page errors, zero unhandled API routes, port verified closed after exit).
- **Screenshots Directory:** `./audit-screenshots/`

---

## 1. Executive Summary

NextPanel already has a sensible foundational intent (`ThemeContext`, `antd-theme.ts` zinc palette, `PageHeader`, `AppCard`, `StatusTag`, `LogTerminal`, `CommandPalette`, `EmptyState`, `skeletons.tsx`, and a remarkably calm `/usage` screen). However, **both visual inspection and static metrics reveal sharp execution drift and several real P0 layout/accessibility bugs**:

1. **Primary tables clip actions off-screen even at 1440×900:** `/servers` overflows by **118 px** (hiding the entire `操作` column); `/nodes` overflows by **246 px / 174 px / 161 px** across server groups (clipping `连通性` mid-character and hiding `操作` completely).
2. **Mobile 390×844 layout collision on `/servers`:** `ServerCard` places name and IP `<Space>` blocks inline without a block/flex-column wrapper — on `JP-Tokyo-Edge-02` they collide with **0.00 px gap** (`JP-Tokyo-Edge-0245.77.22.189`).
3. **Scroll container & typography foundation bugs in `globals.css`:** `html, body { height: 100%; overflow-x: hidden }` splits the scroll root (`docHeight: 900`, `bodyHeight: 2691`), and `body` has **no `font-family` declaration**, computing literally to **`Times`** (serif fallback outside AntD component trees).
4. **Severe visual incoherence across 3 competing design dialects:**
   - Core AntD pages (`/servers`, `/nodes`, `/subscriptions`): zinc + `#1677ff` + 6–8 px radii + box-in-box-in-box wrapping (`PageHeader` trapped inside `<AppCard>` on **11 pages**).
   - `/nodes-v2` topology (`Topology.module.css`): **18 px** rounded frosted cards, GitHub-navy dark surface (`rgba(22,27,34,0.94)`), pastel blue/teal/lime light gradient, heavy `0 18px 48px` / `0 24px 70px` shadows, **103 hardcoded color occurrences** — plus a naive 3-column grid layout causing edges to route **straight behind intermediate server cards**.
   - `/usage` (`usage.module.css`): **12 px** flat bordered bento surface with custom `--usage-*` variables and `PageHeader` correctly placed directly on canvas (making it the visually cleanest page in the repo).
5. **Color noise ("tag soup") & WCAG 2.x AA contrast failures:** Light-mode status text fails AA severely (`#faad14` **1.90:1**, `#52c41a` **2.27:1**, `#ff4d4f` **3.27:1**); white text on `#52c41a` buttons (`Hiddify`, `高性价比` `购买`) is **2.27:1**; white text on `#1677ff` primary buttons/links is **4.10:1**; chart axis ticks & quaternary text fail in both themes (**2.38:1** dark, **2.56:1** light).
6. **Low, bounded Playwright test coupling:** Only **22 lines / 30 `.ant-*` occurrences across 7 of 9 browser regression scripts** depend on AntD DOM classes, making a controlled UI overhaul safe and verifiable.

---

## 2. Quantitative Debt Inventory (`apps/web/src/`)

| Metric | Value | Notes |
| --- | ---: | --- |
| Source files audited | 85 | 82 `.ts`/`.tsx` + 3 `.css` |
| Inline `style={{ ... }}` occurrences | **602** | Highest: `IpCheckCard.tsx` (59), `subscriptions/page.tsx` (58), `nodes/page.tsx` (39), `servers/page.tsx` (35), `AuthLayout.tsx` (25) |
| Hardcoded hex colors (outside `theme/`) | **157** | Total incl. `theme/`: 216 |
| Hardcoded `rgb()`/`rgba()` (outside `theme/`) | **50** | Total incl. `theme/`: 62 |
| Bare `<Card>` vs `<AppCard>` | **18 bare / 31 `AppCard`** | Bare `<Card>` in `skeletons.tsx` (4), `IpCheckCard.tsx` (3), `settings/account/page.tsx` (3), `AppCard.tsx` (2 wrappers), `nodes-v2/page.tsx` (2), `subscriptions/page.tsx` (1), `settings/wxwork` (1), `settings/openrouter` (1), `settings/cloudflare` (1) |
| Distinct `borderRadius` values | **18+** | `0`, `2px`, `4`/`4px`, `6`/`6px`, `8`/`8px`, `10`/`10px`/`10px !important`, `12`/`12px`, `14px`, `18px`, `50%`, `999px`, `token.borderRadius`, `token.borderRadiusLG` |
| Custom `boxShadow` (excl. `tokens.cardShadow`) | **15** | Topology (10 heavy shadows up to `0 24px 70px`), `IpCheckCard.tsx` (3), `layout.tsx` (1), `AuthLayout.tsx` (1) |
| `<PageHeader>` improperly inside `<AppCard>`/`<Card>` | **11 pages** | `audit-logs`, `external-nodes`, `nodes`, `nodes-v2`, `recommends`, `settings/{account,cloudflare,openrouter,recommends,wxwork}`, `subscriptions` |
| Raw `<Empty>` (bypassing `<EmptyState>`) | **14 files** | vs only **9** `<EmptyState>` usages |
| `<Spin>` usages | **7 files** | `audit-logs`, `DeployLogModal`, `NodeShareModal`, `ServerFormModal`, `SubscriptionShareManager`, `wxwork/{callback,bind-callback}` |
| `<LogTerminal>` adoption | **4 files** | Bypassed by inline log renderer in `audit-logs/page.tsx:59-88` |
| Direct `dayjs` plugin/locale import violation | **1 file** | `components/servers/ServerCard.tsx:4-5` (violates `CLAUDE.md` rule) |
| `STATUS_DOT_CSS` copy-paste duplication | **2 files** | `nodes/page.tsx:24-35`, `external-nodes/page.tsx:22-33` |
| Raw `Grid.useBreakpoint()` (bypassing `useIsMobile`) | **3 files** | `layout.tsx:40,128`, `servers/[id]/page.tsx:105`, `AuthLayout.tsx:12,43` |
| `prefers-reduced-motion` occurrences | **1** | Only `globals.css:113` (covers `.np-page-enter` only — misses `.np-status-dot-pulse`, all inline `transition`s, Recharts, React Flow) |
| Hardcoded `fontFamily: 'monospace'` | **7 occurrences** | vs `token.fontFamilyCode` (2) and `ui-monospace,...` (`usage.module.css:13`) |
| UI Emoji status/label indicators | **14+ lines** | `IpCheckCard.tsx:25-55` (`✅`/`⚠️`/`❌`/`🚫`), `subscriptions/page.tsx:746-750`, `WelcomeModal.tsx:121` (`🎉`) |
| CSS asset sizes in `.next/static/css/` | 66.8 KB raw | 4 chunks: `36,689 + 24,469 + 3,173 + 2,425` bytes |
| Self-hosted font `InterVariable.woff2` | 352,240 bytes | Good local hosting; missing `font-family` binding on `body` |

### Top Hardcoded Color Hotspots (non-`theme/`)
1. `components/nodes/topology/Topology.module.css` — **103** (72 hex, 31 `rgb/rgba`)
2. `components/nodes/topology/topology-utils.ts` — **21** hex (2 parallel 10-color edge palettes)
3. `components/auth/AuthLayout.tsx` — **20** (9 hex, 11 `rgb/rgba`)
4. `app/(dashboard)/recommends/page.tsx` — **18** hex
5. `app/(dashboard)/settings/recommends/page.tsx` — **8** hex
6. `app/(dashboard)/layout.tsx` — **7** (6 hex, 1 `rgba`)
7. `app/globals.css` — **7** (3 hex, 4 `rgba`)
8. `app/(auth)/login/page.tsx` — **4** hex (incl. dead code block `#07c160`)
9. `components/nodes/NodeShareModal.tsx` (3), `app/(dashboard)/subscriptions/page.tsx` (3), `app/(dashboard)/settings/account/page.tsx` (3), `components/servers/IpCheckCard.tsx` (3 `rgba` shadows), `components/servers/AgentTokenModal.tsx` (2: `#f5f5f5`/`#d9d9d9` — **unreadable light box in dark mode**), `components/nodes/DeployLogModal.tsx` (2: `#3fb950`/`#f85149`), `ServerCard.tsx:95` (`#8c8c8c`), `WelcomeModal.tsx:38` (`#722ed1`), `CopyButton.tsx:24` (`#52c41a`).

---

## 3. Prioritized Findings (Code + Rendered Visual Verification)

### P0 — Functional / Layout Breakage & Severe Accessibility Failures

| ID | Finding | Evidence (Code & Live Measurement) | Rendered Screenshot |
| --- | --- | --- | --- |
| **P0-1** | **Desktop 1440×900 table clipping hides `操作` & clips `连通性`** | `servers/page.tsx:680` (`scroll={{ x: 'max-content' }}`): container `1122 px`, table `1240 px` (**+118 px overflow**; entire `操作` column hidden off-screen). `nodes/page.tsx:573`: container `1088 px`, table `1334 / 1262 / 1249 px` (**+246 / +174 / +161 px overflow**; `连通性` sliced mid-text as `连` / `3分` / `10:` and `操作` hidden). | `servers-light.png`, `servers-dark.png`, `nodes-light.png`, `nodes-dark.png` |
| **P0-2** | **Mobile 390×844 `ServerCard` name/IP collision (0.00 px gap)** | `ServerCard.tsx:84-103`: two inline-flex `<Space>` elements (server name + IP/GFW dot) sit inside a plain `<div>` without block/flex-column separation. Measured on `JP-Tokyo-Edge-02`: `nameRect.right = 210.45 px`, `ipRect.left = 210.45 px` → renders as `JP-Tokyo-Edge-0245.77.22.189 ●`. | `servers-mobile-light.png`, `servers-mobile-dark.png` |
| **P0-3** | **Split scroll root breaks `full_page` capture, sticky headers & scroll behavior** | `globals.css:7-11`: `html, body { max-width: 100vw; overflow-x: hidden; height: 100%; }`. Live measurement on `/servers/srv-sg-1`: `documentElement.scrollHeight = 900`, `body.scrollHeight = 2691`, causing `server-detail-dark.png` full-page render to show blank dark canvas below the 4 KPI cards. | `server-detail-dark.png` |
| **P0-4** | **WCAG 2.x AA contrast failures on primary controls & status text** | Computed exact luminance ratios:<br>• White on `#52c41a` (`subscriptions/page.tsx:135`, `NodeShareModal.tsx:83`, `recommends/page.tsx:171`): **2.27:1 [FAIL]**<br>• Light status text on `#fff` (`semantic.ts:8-11`): `#faad14` **1.90:1 [FAIL]**, `#52c41a` **2.27:1 [FAIL]**, `#ff4d4f` **3.27:1 [AA-LG only]**<br>• White on `#1677ff` & `#1677ff` links on `#fff` (`antd-theme.ts:21`): **4.10:1 [AA-LG only]** (`4.48:1` on dark `#141416`)<br>• Chart ticks & quaternary text: dark `#52525b` on `#141416` **2.38:1 [FAIL]** (`tokens.ts:62`, `antd-theme.ts:36`), light `#a1a1aa` on `#fff` **2.56:1 [FAIL]** (`tokens.ts:44`, `antd-theme.ts:48`), dark tertiary `#71717a` on `#141416` **3.81:1 [AA-LG only]**<br>• Topology light `.emptyText` (`#94a3b8` on `#fbfdff`, `Topology.module.css:218`): **2.51:1 [FAIL]**<br>• `AuthLayout.tsx:150`: 40% white copyright on `#722ed1` (~**2.32:1 [FAIL]**) | `recommends-dark.png`, `server-detail-charts-dark.png`, `servers-light.png`, `login-light.png` |
| **P0-5** | **Topology edges route straight behind intermediate server nodes** | `topology-utils.ts:96-109` places servers on a naive 3-column grid (`x: (index % 3) * 500, y: Math.floor(index / 3) * 380`). Live render: `SG-BGP-Core-01 → US-Lax-CN2-GIA-03` disappears completely underneath `JP-Tokyo-Edge-02`; `JP-Tokyo-Edge-02 → DE-Frankfurt-Backup` exits right handle, cuts diagonally behind `DE`, and S-hooks into left handle. | `nodes-v2-light.png`, `nodes-v2-dark.png` |
| **P0-6** | **Recharts Y-axis label clipping & X-axis tick collision** | `MetricsChart.tsx:99,112`: `margin={{ left: -16 }}` + `unit=" KB/s"` clips/wraps `14000 / KB/s` straight into the chart subtitle `网络流量 (KB/s)`. Both charts collide X-axis timestamps (`20:0720:1120:14...`) with zero horizontal padding. `strokeDasharray="3 3"` vertical grids add noise; axis tick color fails contrast (**2.38:1** dark). | `server-detail-charts-dark.png` |

### P1 — High-Impact Visual Debt, Architecture Drift & Mobile UX

| ID | Finding | Evidence (Code & Live Measurement) |
| --- | --- | --- |
| **P1-1** | **`body` falls back to `Times` (serif)** | `layout.tsx:31` attaches `--font-inter` to `<html>`, and `antd-theme.ts:14` binds it only to AntD tokens — `globals.css:15-19` sets NO `font-family` on `body`. Computed `getComputedStyle(document.body).fontFamily` = **`"Times"`**. AntD `h4` also duplicates the fallback stack twice (`inter, "inter Fallback", -apple-system, ..., -apple-system, ...`). |
| **P1-2** | **11 pages wrap `<PageHeader>` inside `<AppCard>` / `<Card>`** | `PageHeader.tsx:28-30` assumes it is a direct child of `<Content>` (`margin: -${pad}px -${pad}px 0`, `sticky top: 64px`). Placing it inside `<AppCard>` traps sticky behavior inside the card box (`NODES_PAGEHEADER_VS_CARD`: `hRect.top = 103` inside `cardRect.top = 88`), creates double horizontal padding, and forces **box-in-box-in-box** nesting (`Layout → AppCard → Collapse → Table/ServerCard`, reaching 4 nested borders on 390px mobile `/nodes`). Compare `/usage` (renders `PageHeader` directly on canvas) — dramatically cleaner. |
| **P1-3** | **3 competing design systems / severe radius & dark-surface drift** | `antd-theme.ts` defines zinc (`#0a0a0b` / `#141416` / `#1b1b1f` / `#26262b`) + **6–8 px** radii + hairline borders. Yet:<br>• `Topology.module.css` uses **18 px / 14 px / 12 px / 10 px** radii, GitHub-navy dark glass `rgba(22, 27, 34, 0.94)` (`L77,328,365`), pastel light blue→teal→lime gradient (`L21-24`), `#2563eb`/`#58a6ff` accent instead of `#1677ff`, heavy `0 18px 48px` / `0 24px 70px` shadows (`L71,79,84,90,359,366`).<br>• `usage.module.css` uses **12 px / 10 px** radii, `--usage-*` CSS vars, English uppercase eyebrow `SERVER-SIDE OBSERVABILITY` (`usage/page.tsx:89`).<br>• `recommends/page.tsx:120-121` uses `borderRadius: 10` + `borderTop: '3px solid ...'`, causing colored top stripes to clip awkwardly at rounded corners. |
| **P1-4** | **Rainbow "tag soup" overwhelms scannability** | `lib/tag-color.ts` hashes tags across 11 loud preset colors (`magenta`, `red`, `volcano`, `orange`, `gold`, `lime`, `green`, `cyan`, `blue`, `geekblue`, `purple`). `/subscriptions` repeats the exact same 4 server tags on every node row (20 identical colored pills per subscription). `/nodes` inspector (`nodes-v2-inspector-dark.png`) packs 7–9 saturated pills + 9 action buttons into a cramped row with awkward wrapping (`XHTTP 传输设置`). `/servers` stacks colored status + colored heartbeat + colored CPU/Mem/Disk + green/blue network rates + colored latency + rainbow tags + yellow warning banner. |
| **P1-5** | **Topology inspector covers half the graph & lacks layout/focus affordances** | `Topology.module.css:346-360` positions `.inspectorPanel` (`width: min(560px, calc(100% - 32px))`) absolutely over the canvas, obscuring `US-Lax-CN2-GIA-03` and half of `JP-Tokyo-Edge-02` (`nodes-v2-inspector-dark.png`). No hover-dimming of unrelated paths, isolated servers still show blue handles, MiniMap renders flat grey blocks with unstyled `"React Flow"` attribution pill, and `nodes-v2/page.tsx:133` uses bare `<Card>` instead of `<AppCard>`. |
| **P1-6** | **Dated `/login` screen & theme mismatch** | `AuthLayout.tsx:55` hardcodes a bright diagonal blue→purple gradient (`#1677ff → #0958d9 → #722ed1`) with 4 frosted cards in **both** light and dark modes, stale `© 2025 NextPanel` (`L157`), and **no theme toggle** before login. |
| **P1-7** | **Mobile 390px filter & nesting bloat** | On `/servers` mobile (`servers-mobile-*.png`), stacked filter inputs + Alert consume ~330 px above the fold, showing barely 1 full card. On `/nodes` mobile (`nodes-mobile-*.png`), 4 nested borders shrink usable card width; `SG-CDN-XHTTP`'s `NodePort` (`443 → 2053` + `核验过期`) misaligns next to 3 wrapped tags. |
| **P1-8** | **Hardcoded light surface inside dark mode (`AgentTokenModal`)** | `AgentTokenModal.tsx:32-33` hardcodes `background: '#f5f5f5'; border: '1px solid #d9d9d9'`, producing a stark light box with weak contrast in dark mode. |
| **P1-9** | **`IpCheckCard.tsx` bypasses `AppCard` + uses emojis & 59 inline styles** | `IpCheckCard.tsx:225,233,254` uses bare `<Card style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>` and renders status with OS emojis (`✅`, `⚠️`, `❌`, `🚫` at `L25-55`). |
| **P1-10** | **`ServerCard` grid unequal row heights** | `servers-card-dark.png`: `AppCard` inside `Col` lacks `height: '100%'` (`ServerCard.tsx:76`), producing uneven bottom edges across cards. Card view is also wrapped in a redundant outer `<AppCard>`. |
| **P1-11** | **`recommends` leaks domains via Google favicon CDN & fails offline** | `recommends/page.tsx:130`: `https://www.google.com/s2/favicons?domain=...` rendered generic broken/globe icons on all 3 cards in our capture (`recommends-dark.png`) and leaks outbound requests to Google. |
| **P1-12** | **`CommandPalette` omits `/usage` & SSR hydration breakpoint flash** | `CommandPalette.tsx:25-40` omits `/usage` ("使用观测") from `pageItems`. `useIsMobile.ts:6` & `layout.tsx:128` rely on AntD `Grid.useBreakpoint()`, which returns `{}` on SSR/first render (`!screens.md === true`), briefly flashing mobile layout on desktop. |

### P2 — Polish, Motion, Craft & Maintainability Debt

| ID | Finding | Evidence |
| --- | --- | --- |
| **P2-1** | **Render-time `message.error()` side effects** | `servers/page.tsx:153`, `nodes/page.tsx:111`, `audit-logs/page.tsx:168` call `message.error(...)` directly during render when `isError` is true instead of inside `useEffect`. |
| **P2-2** | **Duplicate helper components & `dayjs` rule violation** | `GfwDot` duplicated 3× (`servers/page.tsx:62`, `servers/[id]/page.tsx:52`, `ServerCard.tsx:9`); `formatRate` duplicated 3×; `formatBytes`/`formatTimeAgo` duplicated across `nodes/page.tsx`, `external-nodes/page.tsx`, `topology-utils.ts`; `LinkBlock`/`QrCard`/`HiddifyImportButton` duplicated in `subscriptions/page.tsx` & `NodeShareModal.tsx`. `ServerCard.tsx:4-5` imports `dayjs/plugin/relativeTime` & `dayjs/locale/zh-cn` directly (violates `CLAUDE.md`). |
| **P2-3** | **Motion & `prefers-reduced-motion` gaps** | Only `.np-page-enter` (`globals.css:113`) honors `prefers-reduced-motion`. `.np-status-dot-pulse` (duplicated in 2 pages), `AppCard` JS `useState` hover lift (`AppCard.tsx:18` — triggers React re-renders on every mouseenter!), `HiddifyImportButton` JS hover lift, and React Flow edge transitions ignore reduced motion. No shared layout/tab/drawer easing tokens. |
| **P2-4** | **Loading / Empty / Log consistency gaps** | `audit-logs/page.tsx:59-88` reimplements log coloring instead of `<LogTerminal>`. 14 files use bare `<Empty>` instead of `<EmptyState>` (missing guidance CTAs). 7 files use `<Spin>` (acceptable for inline panes/OAuth callbacks, should align skeletons in `DeployLogModal` / `audit-logs`). `server-detail` uses `Statistic` with AntD's awkward space before `%` (`38 %`) and asymmetric network card typography (`20px` up vs `14px` down, `servers/[id]/page.tsx:427-436`). |
| **P2-5** | **Action button clutter & minor copy/i18n drift** | `/subscriptions` collapse headers expose 5 full buttons (`导出链接`/`分享`/`编辑`/`刷新链接`/`删除`) on every row; secondary actions should collapse into an overflow menu. `audit-logs/page.tsx:22-30` mixes English enum labels (`CREATE`/`UPDATE`/`DELETE`) with Chinese (`查看凭据`). `usage/page.tsx` truncates `US-WS-CDN-Prim...` prematurely at `width: 170` despite abundant horizontal space. `servers/page.tsx:297` shows `"将从 当前版本 升级到 v..."` (awkward space & placeholder wording). |
| **P2-6** | **Hardcoded mono fonts & missing `text-autospace`** | 7 raw `fontFamily: 'monospace'` declarations (no `JetBrains Mono`/`Geist Mono` stack, uneven macOS/Windows rendering). No CSS `text-autospace` or CJK-aware `letter-spacing` polish. `LogTerminal.tsx` uses raw `monospace` without wrapping controls or timestamp gutter. |
| **P2-7** | **Bare `<Card>` in `skeletons.tsx` & settings pages** | `skeletons.tsx:8,24,38,41` and `settings/{account,cloudflare,openrouter,wxwork}/page.tsx` bypass `<AppCard>`, causing subtle shadow/elevation shifts between loading skeletons and loaded pages. |
| **P2-8** | **Inline style overload (602 occurrences)** | Inline `style={{}}` blocks prevent pseudo-class hover/focus states (driving JS `useState` hover anti-patterns in `AppCard` and `HiddifyImportButton`) and make responsive media queries verbose and error-prone. |
| **P2-9** | **`backdrop-filter` applied without reduced-transparency fallback** | `layout.tsx:288,381`, `PageHeader.tsx:33`, `AuthLayout.tsx:90,124`, `Topology.module.css:72,360` apply `blur(8–14px)` with no `@media (prefers-reduced-transparency: reduce)` fallback and apply glass blur onto topology node cards carrying dense text. |

---

## 4. AntD Selector Coupling Risk in `scripts/tests/`

Audit of all browser Playwright scripts in `scripts/tests/*.py` (and `browser-smoke.mjs` runner):

| Test Script | `.ant-*` lines | `.ant-*` hits | Selectors Used | Role / Label / Text hits |
| --- | ---: | ---: | --- | --- |
| `cf-access-browser.py` | 7 | 10 | `.ant-select-dropdown`, `.ant-select-item-option`, `.ant-form-item`, `.ant-select-selection-item-remove`, `.ant-form-item-explain-error` | role=23, label=3, text=16 |
| `cf-xhttp-browser.py` | 5 | 7 | `.ant-select-dropdown`, `.ant-select-item-option`, `ant-select-item-option-disabled`, `.ant-popover` | role=8, label=3, text=16 |
| `resource-lifecycle-browser.py` | 5 | 5 | `.ant-collapse-header`, `.ant-modal-confirm-title`, `.ant-select-item-option` | role=7, label=1, text=7 |
| `xhttp-profiles-browser.py` | 2 | 3 | `.ant-select-dropdown`, `.ant-select-item-option` | role=11, label=5, text=5 |
| `system-info-browser.py` | 1 | 2 | `.ant-card`, `.ant-card-head-title` | role=2, label=0, text=18 |
| `p1-browser.py` | 1 | 1 | `.ant-drawer-close` | role=12, label=2, text=15 |
| `security-closeout-browser.py` | 1 | 1 | `.ant-modal-footer` | role=22, label=11, text=1 |
| `node-preset-access-browser.py` | **0** | **0** | — | role=10, label=2, text=13 |
| `usage-browser.py` | **0** | **0** | — | role=24, label=3, text=33 |

**Assessment:** Migration risk to existing Playwright E2E regression coverage is **low and strictly bounded**. Total AntD class coupling is **22 lines across 7 files** (predominantly AntD Select popovers/options, Collapse headers, Modal confirm titles, Card titles, Drawer close). All scripts already rely heavily on accessible `get_by_role`, `get_by_label`, and Chinese `get_by_text` locators — meaning any UI overhaul preserving accessible ARIA roles (`combobox`/`option`/`dialog`/`button`) can update these 22 lines mechanically in the same PR.

---

## 5. Screenshot Inventory (Inspected Visually)

All PNGs saved in `./audit-screenshots/`:

- Desktop 1440×900 Light & Dark: `servers-light.png`, `servers-dark.png`, `nodes-light.png`, `nodes-dark.png`, `nodes-v2-light.png`, `nodes-v2-dark.png`, `subscriptions-light.png`, `subscriptions-dark.png`, `usage-light.png`, `usage-dark.png`, `login-light.png`, `login-dark.png`
- Additional Dark Views: `servers-card-dark.png`, `server-detail-dark.png` (scroll-root bug demo), `server-detail-charts-dark.png` (Recharts clipping + IpCheckCard), `nodes-v2-inspector-dark.png` (inspector overlay + tag soup), `recommends-dark.png` (borderTop radius clip + green button contrast + favicon failure)
- Mobile 390×844 Light & Dark: `servers-mobile-light.png`, `servers-mobile-dark.png` (JP name/IP collision), `nodes-mobile-light.png`, `nodes-mobile-dark.png` (4-layer border nesting)

---

## 6. Recommended Quick-Win Checklist (Regardless of Framework Choice)

1. Remove `height: 100%` / `overflow-x: hidden` split-scroll trap from `html, body` in `globals.css:7-11` (`min-height: 100%; overflow-x: clip`) and set `font-family: var(--font-inter), ...` directly on `body`.
2. Fix `ServerCard.tsx:84-103` mobile name/IP collision by stacking name and IP in a `display: flex; flex-direction: column` container, and add `height: '100%'` to equalize card grid rows.
3. Lift `<PageHeader>` out of `<AppCard>`/`<Card>` on all 11 affected pages (follow `/usage`'s clean canvas layout) and eliminate redundant outer `<AppCard>` wrappers around card grids and collapse lists.
4. Fit `/servers` and `/nodes` tables cleanly inside `1088–1122 px` at 1440×900: merge low-value columns (e.g., Agent version badge next to status/name or right-pinned sticky `操作` column), trim repeated tags, cap tag overflow (`+N`), and keep primary actions always visible.
5. Replace `topology-utils.ts` 3-column grid with `dagre`/`elkjs` LR auto-layout, make topology cards opaque zinc matching global tokens, move inspector into a docked side pane or sheet, and dim unrelated edges on hover.
6. Fix `MetricsChart.tsx` Y-axis margin/width (`width: 56`, remove `left: -16`), remove vertical dashed gridlines, format KB/s→MB/s cleanly, increase X-axis tick spacing (`minTickGap`), and raise axis tick contrast to ≥ 4.5:1.
7. Unify all status/link/chart/Hiddify/button colors to AA-compliant dual-theme semantic tokens, replace `IpCheckCard` emojis with vector icons, replace `AgentTokenModal` hardcoded `#f5f5f5`/`#d9d9d9`, add `/usage` to `CommandPalette`, modernize `/login` with dual-theme parity & current year, and wrap all animations/blur in `prefers-reduced-motion` / `prefers-reduced-transparency`.
