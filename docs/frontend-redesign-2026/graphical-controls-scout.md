# NextPanel Graphical Controls & Visual Widget Scout (Late 2026)

**Scope:** Read-only ecosystem research addressing the shift from text/table-heavy admin screens to modern, ops-grade graphical controls — designed to slot cleanly into the **Tailwind CSS v4 + shadcn/ui (Base UI) + Recharts 3.7 + `@xyflow/react` 12 + Lucide** redesign stack ([stack-and-oss-scout.md](./stack-and-oss-scout.md)).  
**Verification note:** Star counts and bundle sizes reflect late-2026 search snapshots / Bundlephobia reports and are approximate. Unverified metrics are explicitly marked `not verified`. Zero repository files were modified.

> **Stage reconciliation & implementation guardrails (canonical [README.md](./README.md) Stage 0–6):** In Section 7 below, the draft grouped `/usage` in Stage 1 and `/nodes-v2` in Stage 3. Canonical mapping across the merged plan is: **Stage 0** (OKLCH tokens + shared CSS/SVG micro-atoms), **Stage 1** (`/login` artwork + shell + `@number-flow/react`), **Stage 2** (`/usage` + `/servers/[id]` + `/recommends`), **Stage 3** (`/servers` + `/nodes` + `/external-nodes` + `/subscriptions`), **Stage 4** (`/nodes-v2` Dagre LR topology + docked inspector), **Stage 5** (admin/audit cleanup + Base UI `ToggleGroup`/`Slider` + uninstall AntD), **Stage 6** (separate Next.js 16 + React 19.3 PR -> optional `<ViewTransition>`). Also: do **not** copy large modules from AGPL-3.0 `openstatus` (only copy/author the minimal CSS pill-strip pattern), lazy-load `cobe` v2 (`next/dynamic`, `ssr: false`) with WebGL-unavailable 2D fallback & `prefers-reduced-motion` paused/`flatten: 1` state, and display unlocated servers (`countryCode === null`) in a map footer pill rather than silently dropping them.

---

## Executive Takeaway (Minimal Bundle, Maximum Visual Upgrade)

You do **not** need a second heavy charting framework (no ECharts 6, no MapLibre GL, no Nivo, no AntV G6) to turn NextPanel from text/tables into a crisp, modern graphical control plane. Adding just **~10–35 KB gzipped** of carefully chosen, React 19-ready libraries on top of **already-installed Recharts 3.7 + `@xyflow/react` 12** unlocks every graphical pattern an infra panel needs:

1. **Already owned (`0 KB` added):** **Recharts 3.7** (`AreaChart`/sparklines, `RadialBarChart`/semi-circle rings, `BarChart`, `RadarChart` for protocol preset comparison) via **shadcn `chart.tsx`** + **`@xyflow/react` 12** (custom telemetry node cards, status rings, mini sparklines, active-path dash edges).
2. **High-ROI tiny additions (recommended):**
   - **`@number-flow/react`** (~3.8–6.8 KB gz core, MIT) — tactile animated tabular KPI counters (CPU/traffic/node counts/latency).
   - **Copy-paste CSS/SVG patterns (0 KB dep):** Tremor Raw–style `Tracker` / OpenStatus `status-bar` pill strips, `BarList`, `CategoryBar`, segmented utilization bars, 3×3 ISP latency heatmap & 24h×7d `UsageBucket` heatmap (pure CSS Grid + OKLCH `color-mix()` — skip heavyweight heatmap deps!).
   - **`@dagrejs/dagre`** (MIT; ~5.9k stars) — clean LR auto-layout for `@xyflow/react` 12 chain graphs (fixes cards blocking routed edges).
   - **`cobe` v2** (~5–6 KB gz, MIT) — *lazy-loaded* interactive WebGL globe **with native `flatten` flat-map toggle, markers, animated curved chain arcs, and CSS anchor tooltips** (`next/dynamic`, `ssr: false` — zero cost on initial route load). *Alternative for static 2D SVG:* pre-rendered **`dotted-map`** (~0 KB runtime if build/server-computed) or **`react-simple-maps` v5** (~15–25 KB gz + `world-atlas` 110m ~20–30 KB gz).
   - **Optional interactive drag/reorder:** **`@atlaskit/pragmatic-drag-and-drop`** (~4.7 KB core, Apache-2.0, framework-agnostic, [atlassian/pragmatic-drag-and-drop](https://github.com/atlassian/pragmatic-drag-and-drop)) *only* if adding drag-to-reorder naming tokens or node chains.
   - **Service-unlock icons:** Hand-picked SVGs or **`simple-icons`** / **`@icons-pack/react-simple-icons`** (CC0, trademark rules apply; **note OpenAI removal!**) paired with **`@lobehub/icons`** (MIT, React 19 tree-shakable AI brand marks) + **Lucide** fallback.

---

## 1. KPI / Capacity / Metric Micro-Widgets & Charting Engines

Patterns needed: sparklines, radial/donut/semi-circle gauges, segmented capacity/utilization bars, bullet charts, animated numeric KPIs.

| Library / Pattern | Repo / Docs | Stars (approx.) | License | React 19 | Bundle Weight (gz) | Maintenance & NextPanel Fit |
| --- | --- | --- | --- | --- | --- | --- |
| **Recharts 3.7** + **shadcn `chart.tsx`** *(already installed)* | [recharts/recharts](https://github.com/recharts/recharts) · [ui.shadcn.com/charts](https://ui.shadcn.com/docs/components/chart) | ~28k | MIT | Yes (v3 native) | ~105–125 KB full/multi-chart *(already paid!)* | **KEEP & standardize.** Supports `AreaChart` sparklines, `RadialBarChart` rings/semi-gauges, `RadarChart` (protocol presets), `BarChart`, synced tooltips via `var(--chart-1..5)`. Note: shadcn charts target Recharts v3+ using `var(--chart-1)` directly (no `hsl()`). |
| **`@number-flow/react`** | [barvian/number-flow](https://github.com/barvian/number-flow) | ~8.3k | MIT | Yes | **~3.8–6.8 KB** core (0 deps) | **ADD (Stage 1).** Smooth digit-roll transitions for KPI counts, live traffic rates, ping ms. Honors `tabular-nums` & `prefers-reduced-motion`. |
| **Tremor Raw** (copy-paste patterns) | [tremorlabs/tremor](https://github.com/tremorlabs/tremor) | ~3.8k repo | Apache-2.0 (blocks/MIT variants) | Manual tweaks needed (legacy `@tremor/react` targets R18/Recharts v2) | **~0 KB dep** (copy pure JSX + Tailwind) | **CHERRY-PICK markup only:** `Tracker`, `BarList`, `CategoryBar`, `ProgressCircle` (pure SVG/HTML). **Do NOT install `@tremor/react`** — legacy npm package slowed after Vercel acquisition. Adapt `SparkChart` to Recharts 3.7. |
| **Pure SVG / CSS Grid micro-bars** (in-house atoms) | — | — | Yours | Native | **<1 KB** | **Best for dense tables.** CPU/Mem/Disk ring (`<circle strokeDashoffset>`), segmented utilization bar, inline latency bullet bar, upload/download proportional bar — zero Recharts SVG overhead per table row! |
| **Apache ECharts 6** | [apache/echarts](https://github.com/apache/echarts) | ~68.2k | Apache-2.0 | Via ref/wrapper | ~100–130 KB (Line+Bar tree-shaken); ~160–200 KB (+Heatmap+Gauge); ~360 KB full | **SKIP for now.** Strong Canvas perf & v6 Matrix/Chord series, but duplicates Recharts 3.7 and doubles chart bundle/theming surface. Only revisit if NextPanel adds 10k+ point live telemetry streaming. |
| **`@visx/*` v4** | [airbnb/visx](https://github.com/airbnb/visx) | ~21.2k | MIT | Yes (v4; v3 is NOT R19!) | Low single-digit KB per primitive (+ D3 math) | **OPTIONAL surgical use only.** Good if you outgrow CSS Grid heatmaps (`@visx/heatmap` + `@visx/tooltip`, requires `'use client'` in Next App Router). Avoid for standard charts already covered by Recharts 3.7. |
| **Unovis** (`@unovis/react`) | [f5/unovis](https://github.com/f5/unovis) | not verified in output | Apache-2.0 | Yes (v1.5+) | Modular (`@unovis/ts` core) | **SKIP.** Active F5-backed multi-framework engine, strong TS, but adds a second chart API with a much smaller shadcn/AI recipe ecosystem than Recharts 3. |
| **Nivo** (`@nivo/core`) | [plouc/nivo](https://github.com/plouc/nivo) | ~14.2k | MIT | Stabilized in `0.99.x` | Modular but heavier than CSS/visx | **SKIP.** Maintenance-mode cadence and slower React major turnarounds compared to Recharts 3 / ECharts 6. |
| **Kibo UI / coss ui** | [shadcnblocks/kibo](https://github.com/shadcnblocks/kibo) · [cosscom/ui](https://github.com/cosscom/ui) | ~4.0k / ~11k | MIT (components) | Yes | Copy-paste | **CHERRY-PICK** non-chart functional controls (dropzone, rating/meter patterns, dense `coss ui` Base UI inputs/controls); neither replaces Recharts 3. |

> **Performance rule for dense tables (`/servers`, `/nodes`):** Never mount 20+ Recharts `<ResponsiveContainer>` instances inside table rows. Use crisp **CSS/HTML or bare inline SVG** (`<Sparkline>`, `<ProgressRing>`, `<SplitBar>`, `<LatencyBar>`) inside cells, and reserve Recharts 3.7 for page-level KPI cards, `/servers/[id]` detail charts, `/usage` charts, and inspector drawers.

---

## 2. Geo Maps & Route / Latency Arc Visualizations

Patterns needed: global server region distribution, curved arcs for chain nodes (`Entry -> Relay -> Exit`), China 3-ISP probe visualization.

| Option | Repo | Stars (approx.) | License | React 19 | Bundle + Data (gz) | Category & NextPanel Fit |
| --- | --- | --- | --- | --- | --- | --- |
| **`cobe` v2** | [shuding/cobe](https://github.com/shuding/cobe) | ~6.1k | MIT | Yes (canvas + ref) | **~5–6 KB** (0 deps!) | **BEST visual wow-per-KB (lazy-load).** WebGL 3D globe *and* **`flatten` flat-map toggle**, built-in floating markers, animated curved arc trajectories, and CSS anchor DOM tooltips. Ideal for an optional "地图视图" tab on `/servers` or `/nodes-v2` (respect `prefers-reduced-motion` by pausing auto-spin!). |
| **`dotted-map`** | [NTag/dotted-map](https://github.com/NTag/dotted-map) | ~240+ | MIT | Framework-agnostic SVG | **~0 KB runtime** (if pre-compiled JSON/SVG at build/server time) | **BEST zero-JS flat backdrop.** Crisp dot/hex matrix world map with lat/lng pins — zero WebGL context issues, perfect for SSR/dark mode and lightweight status banners or login/empty-state visuals (overlay SVG arcs manually if needed). |
| **`react-simple-maps` v5** | [zcreativelabs/react-simple-maps](https://github.com/zcreativelabs/react-simple-maps) | ~3.4k | MIT | **Yes (v5 TS rewrite; v3 was broken on R19!)** | **~15–25 KB** JS + **`world-atlas` 110m (~20–30 KB JSON)** | **BEST interactive 2D SVG map** (<55 KB total w/ 110m atlas). Declarative `<Line>` great-circle arcs, hover tooltips, zoomable regions without WebGL. Avoid `50m` atlas (~200–250 KB gz!). Note: verify peer deps & lazy-load via `next/dynamic`. |
| **`d3-geo` + `topojson-client` + `world-atlas`** | [d3/d3-geo](https://github.com/d3/d3-geo) · [topojson/topojson-client](https://github.com/topojson/topojson-client) | ~56k (`d3`) / ~1.5k | ISC | Framework-agnostic | **~13.1 KB** (`d3-geo`) + **~2.7 KB** (`topojson-client`) + ~20–30 KB (110m atlas) | **Best low-level DIY** if you want exact China-centered / East-Asia cropped projection + custom curved arcs without wrapper quirks. Still lightweight (<50 KB total). |
| **`maplibre-gl`** (+ `react-map-gl`) | [maplibre/maplibre-gl-js](https://github.com/maplibre/maplibre-gl-js) | not verified in output | BSD-3 (verify) | Via wrappers | **~200–350 KB** JS + CSS + workers + tile fetches | **SKIP (heavy GIS).** Street/zoom vector tiles are overkill for ~5–50 VPS servers across regions and leak external tile requests (bad for privacy/self-hosted deployments). |
| **ECharts `geo` + `lines`** | [apache/echarts](https://github.com/apache/echarts) | ~68.2k | Apache-2.0 | Via wrapper | **~200–400 KB** (+ geoJSON) | **SKIP.** Built-in animated O-D flow trails are great, but massive bundle cost vs `cobe` v2 (~6 KB) or `react-simple-maps` v5 (~45 KB w/ 110m atlas). |

**Practical recommendation:** Ship a **2D-first toggle** using pre-computed **`dotted-map`** (or lazy **`react-simple-maps` v5** + 110m atlas) when you need crisp readable latency labels & clickable regions, OR lazy-load **`cobe` v2** (defaulting to flat or paused globe, no distracting endless spin) for the sleek dark-mode infra overview. Never mount WebGL on every table page, and always include a clean fallback when WebGL is disabled or `prefers-reduced-motion` is on.

---

## 3. Heatmaps, Status Strips & Service-Unlock Icon Matrices

| Pattern | Recommended Implementation | Lib / Reference | Extra Bundle (gz) | Notes & Gotchas |
| --- | --- | --- | --- | --- |
| **Uptime / heartbeat pill strip** (30/60/90 ticks w/ tooltip) | Copy-paste shadcn/Tailwind `div` strip + Tooltip | [openstatusHQ/openstatus](https://github.com/openstatusHQ/openstatus) (`openstatus.dev/r/registry.json` `status-bar`) · Tremor Raw `Tracker` | **~0 KB** | Ideal for regional probe health, CF access checks, and node connectivity history. Use 6px semantic ticks (`ok`/`warn`/`err`/`unknown`), not glowing neon pills. |
| **3×3 China ISP latency heatmap** (CT/CU/CM × inbound/return or 3 cities) | **Pure CSS Grid + OKLCH `color-mix()`** + `tabular-nums` + Tooltip | Native Tailwind v4 (no chart lib needed!) | **~0 KB** | Replaces dense `RouteInboundTable` cells with instant scannable thermal shading (Emerald <80ms → Amber 80–180ms → Rose >180ms/timeout). Keep cell text AA ≥4.5:1! |
| **24h × 7d `UsageBucket` traffic heatmap** | **Pure CSS Grid** (default) or **`@visx/heatmap` v4** if zooming/brushing needed | Native Tailwind v4 / [visx.app](https://visx.app) (v4, R19) | **~0 KB** (CSS) / few KB (`visx`) | GitHub-contribution-style matrix of hourly traffic intensity using 5-step OKLCH Cobalt/Emerald ramp + legend + hover tooltip. Zero JS layout thrash. |
| **Service-unlock icon matrix** (Netflix, Disney+, YouTube, OpenAI, Claude, Gemini) | **Two-source icon strategy + Lucide fallback** | [simple-icons/simple-icons](https://github.com/simple-icons/simple-icons) (~26.4k, CC0) / `@icons-pack/react-simple-icons` (~550+) + **[lobehub/lobe-icons](https://github.com/lobehub/lobe-icons)** (MIT, R19) | **Tiny** (tree-shaken, ~1–2 KB/used SVG) | **Trademark & availability caveat:** Simple Icons is CC0 for SVG paths, *not* trademarks — comply with brand guidelines & only show icons representing those services. Critically, **OpenAI was removed from `simple-icons`** due to trademark/brand requests — verify each target icon in the pinned version at install time, and use **`@lobehub/icons`** for AI/LLM marks (`OpenAI`, `Claude`, `Gemini`) or clean inline brand-safe wordmark badges with Lucide fallbacks! Never rely on external favicon CDNs (offline/privacy leak, also broken in `recommends`). |

---

## 4. Graph / Topology Visual Upgrades

Keep **`@xyflow/react` 12** (`^12.10.2`, already installed, ~39.5k stars, ~87.5 KB gz, MIT) — **do NOT switch to `@antv/g6` v5 or `cytoscape`**.

| Engine | Stars (approx.) | License | React 19 | Bundle (gz) | Verdict |
| --- | --- | --- | --- | --- | --- |
| **`@xyflow/react` 12** *(installed)* + **`@dagrejs/dagre`** | ~39.5k / ~5.9k | MIT | **Native** | ~87.5 KB *(already paid)* + Dagre | **KEEP + add Dagre.** HTML DOM nodes let us render native Tailwind v4/shadcn telemetry cards (mini SVG sparkline, CPU/Mem ring, flag icon, status dot) with zero double-theming. Dagre LR auto-layout eliminates edges crossing behind cards. |
| **`elkjs`** (optional upgrade) | ~2.9k | EPL-2.0 (verify) | Framework-agnostic | Heavier than Dagre | **Defer** unless NextPanel later needs compound group sub-boxes, explicit port routing, or complex multi-edge avoidance. |
| **`@antv/g6` v5** | ~12.5k | MIT | Via extension (`@antv/g6-extension-react`, peer dep risk) | Comparable/larger than Cytoscape | **SKIP.** Built for massive 1,000–10,000-node network analytics on Canvas/WebGL. NextPanel topologies are ~5–80 servers where rich interactive HTML cards beat raw Canvas rendering. |
| **`cytoscape`** | ~11.3k | MIT | Vanilla JS + 3rd-party wrapper | ~136 KB gz | **SKIP.** Graph-theory/bioinformatics engine; clumsy styling vs Tailwind DOM nodes inside React Flow. |

**Key `@xyflow/react` 12 upgrades (zero new dep):** opaque zinc telemetry cards (drop pastel gradients/18px borders), 6px status dot + mini ring gauge, hop-latency pill badges centered on edges, animated dashed stroke **only** on hovered/selected chain path (dimming unrelated nodes to ~30%), docked right inspector drawer (never floating over half the graph).

---

## 5. Graphical Interactive Controls (Replacing Plain `<Select>` & Text Inputs)

All built natively on **shadcn/ui (Base UI)** + **Tailwind v4** + **Lucide** (zero extra framework deps except optional DnD!):

| Plain Control Today | Modern Graphical Control | Implementation / Library | Extra Bundle (gz) | Where It Shines |
| --- | --- | --- | --- | --- |
| Text `<Select>` for protocol/preset | **Visual Radio Card Grid** (icon + direct/CDN mini SVG path + speed/stealth/UDP/CDN 5-bar attribute meter) | Base UI `RadioGroup` styled as selectable cards + inline CSS bars / tiny Recharts `RadarChart` on compare modal | **~0 KB** | `NodePresetModal`, protocol onboarding |
| Text `<Select>` for view/time range | **Tactile Segmented Control** (sliding active pill via `layoutId` or crisp CSS `data-[pressed]`) | Base UI `ToggleGroup` (or `Tabs`) + optional `LazyMotion` | **~0 KB** (CSS) | `/servers` Table↔Card↔Map switch, `/usage` 24h/7d/30d, Light/Dark/System |
| Manual template string input (`{region}-{proto}-{id}`) | **Token Chip Builder** with live preview pill (click-to-add first; drag-to-reorder optional) | Base UI chips + optional **`@atlaskit/pragmatic-drag-and-drop`** (~4.7 KB core, Apache-2.0) or **`@dnd-kit/react`** (~18k stars monorepo, MIT) | **~0 KB** (click) / **~4.7 KB** (DnD) | `BatchRenameModal`, custom route/chain ordering |
| Plain number inputs for thresholds/limits | **Range / Threshold Slider** with live numeric badge & safe/warn zone track | Base UI `Slider` + `tabular-nums` / `@number-flow/react` | **~0 KB** | Alert thresholds, traffic quota limits, zoom/filter bounds |
| Flat text tags for node status | **Status Ring / Dot + Semantic Pill** | Pure Tailwind + `6px` dot (pulse *only* when deploying/checking, never steady Online) | **~0 KB** | Everywhere (`/servers`, `/nodes`, `/subscriptions`, `/nodes-v2`) |

> **DnD choice note:** Start with click-to-insert/arrow-reorder chips (`0 KB`). If true drag-and-drop is requested, prefer **`@atlaskit/pragmatic-drag-and-drop`** (~4.7 KB core, Apache-2.0, React-19 resilient native browser DnD) for lightweight token reordering, or **`@dnd-kit/react`** (MIT) only if building complex multi-column sortable boards.

---

## 6. Ops-Grade High-ROI vs Marketing Gimmicks to Skip

| Verdict | Pattern / Library | Why |
| --- | --- | --- |
| **BUILD (High ROI)** | Inline SVG `<ProgressRing>`, `<SplitBar>`, `<LatencyBar>`, CSS Grid heatmaps (`3×3` ISP & `24h×7d` usage), OpenStatus/Tremor `Tracker` strips, `@number-flow/react`, Recharts 3.7 + shadcn `chart.tsx`, `@dagrejs/dagre` LR topology, visual protocol-preset RadioCards, `ToggleGroup` view switchers | Directly reduces reading time in ops workflows, ~0–12 KB added total, crisp on dark/light hairlines, accessible & scannable. |
| **LAZY-LOAD (Selective Wow)** | `cobe` v2 (`flatten`/globe with arcs) or `react-simple-maps` v5 (110m atlas) inside an optional "地图视图" tab; `@lobehub/icons` + `simple-icons` for unlock matrix | Genuine infrastructure storytelling value; keep behind `next/dynamic(..., { ssr: false })` so core `/servers` & `/nodes` stay fast. |
| **SKIP (Marketing Fluff)** | Magic UI shimmer/animated-beam/marquee/border-beam on ops cards; Aceternity 3D tilt cards, spotlight/aurora/particle canvas backgrounds; continuous pulsing glow on "Online" dots; Apple Liquid Glass blur on tables/charts/cards; 3D pie/donut charts; radar charts stuffed into table rows | Hurts scannability, triggers GPU fan spin on long ops sessions, fails WCAG contrast/readability, screams "template demo" instead of Linear/Cloudflare engineering craft. |

---

## 7. Stage 0–6 Roadmap Integration & Bundle Budget

Slots cleanly into the C → B roadmap defined in `README.md` / `stack-and-oss-scout.md`:

| Stage | Graphical Controls Added | Net New Gzipped JS |
| --- | --- | --- |
| **Stage 0** (Foundation) | OKLCH `--chart-1..5` & thermal heatmap tokens in `@theme`; `<MotionConfig reducedMotion="user">` | ~0 KB |
| **Stage 1** (Shell & `/usage`) | Recharts 3.7 + shadcn `chart.tsx` (area/sparkline/bar), **`@number-flow/react`** KPI tiles, CSS Grid **`24h×7d` `UsageBucket` heatmap**, segmented `CategoryBar`/donut | **~4–7 KB** |
| **Stage 2** (`/servers`, `/servers/[id]`) | Pure SVG table/card `<ProgressRing>` & `<LatencyBar>`, CSS **`3×3` ISP latency heatmap**, outbound hop waterfall bars, **unlock icon matrix** (`@lobehub/icons` + `simple-icons` w/ Lucide fallback), optional lazy **`cobe` v2** or **`dotted-map` / `react-simple-maps` v5** geo view | **~5–6 KB** *(lazy)* + ~1–4 KB icons *(or +~45 KB lazy if `react-simple-maps` v5 + 110m atlas)* |
| **Stage 3** (`/nodes`, `/subscriptions`, `/nodes-v2`) | **`@dagrejs/dagre`** LR topology layout + opaque telemetry cards w/ mini SVG rings + active-path animated edge, OpenStatus-style **`Tracker` pill strip** for probe health, protected-vs-direct ratio bar, **visual protocol-preset RadioCards** (attribute meters + mini SVG path), click-to-build naming tokens *(optional `pragmatic-drag-and-drop` +4.7 KB)* | **~0 KB** *(+Dagre inside topology chunk; optional +4.7 KB DnD)* |
| **Stage 4–5** (Forms/Cleanup) | Base UI `ToggleGroup`, `Slider`, `RadioGroup` polish across modals/settings; uninstall `antd` & `@ant-design/icons` | **Huge net reduction** (removes AntD `cssinjs` + `@rc-component/*`!) |
| **Stage 6** (Separate PR: Next 16 + React 19.2/19.3) | Optional `<ViewTransition>` across Table↔Card↔Map toggles and route switches | ~0 KB |

**Total non-lazy net addition across the entire graphical-controls upgrade:** roughly **~6–15 KB gzipped** (before the massive AntD removal win in Stage 5), plus **~5–6 KB lazy** if choosing `cobe` v2 (or ~0 KB runtime for pre-rendered `dotted-map`)!
