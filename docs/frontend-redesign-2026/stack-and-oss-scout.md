# NextPanel Late-2026 Frontend Stack, OSS Reference & Agentic Design-Skill Scout

**Scope:** Read-only research grounded in NextPanel's live repository baseline and late-2026 ecosystem verification. No repo files were modified.  
**Data honesty note:** GitHub star counts reflect late-2026 search snapshots (approximate, rounded, fluctuating daily). Where a repo's exact star count was not directly returned in search output, it is explicitly marked `not verified` rather than estimated.

---

## 0. Verified NextPanel Baseline (Repo Facts)

From `apps/web/package.json`, `apps/web/next.config.ts`, `scripts/tests/browser-smoke.mjs`, and static scans of `apps/web/src`:

- **Framework & runtime:** `next ^15.1.3`, `react ^19.0.0`, `react-dom ^19.0.0`, `typescript ^5.7.2`, pnpm monorepo (`@nextpannel/shared`).
- **Flagged dependency drift:** `@next/bundle-analyzer` is already at `^16.2.10` while `next` is `^15.1.3`. Lint already runs `eslint src --max-warnings 0` (not `next lint`). No `middleware.ts` or `proxy.ts` exists in `apps/web`. `next.config.ts` only uses `transpilePackages` and `rewrites()` — no custom Webpack loaders.
- **Data / viz / state:** `@tanstack/react-query ^5.62.16`, `zustand ^5.0.2`, `@xyflow/react ^12.10.2`, `recharts ^3.7.0`, `axios ^1.7.9`, `dayjs ^1.11.13`, `flag-icons ^7.5.0`.
- **Current UI layer:** `antd ^6.5.1`, `@ant-design/icons ^6.3.2`, `@ant-design/nextjs-registry ^1.3.0`.
- **Codebase size:** **82 `.ts`/`.tsx` files** totaling **14,031 lines** — compact and tractable for a deliberate overhaul. **62 of 82 files** import `antd` or `@ant-design/*`.
- **Styling files:** Only 3 CSS files (`globals.css`, `usage.module.css`, `Topology.module.css`); no Tailwind installed today.
- **Actual AntD surface area (file import counts):**
  - Core primitives: `Typography` (40), `Button` (37), `Space` (29), `Tag` (21), `App` (18), `theme` (15), `Empty` (13), `Input` (12), `Select` (11), `Modal` (11), `Alert` (11), `Tooltip` (9), `Table` (8), `Form` (8), `Card` (8), `Collapse` (7), `Spin` (6), `Skeleton` (6), `Row`/`Col` (5), `Drawer` (5), `Switch` (4), `Dropdown` (4), `Descriptions` (4), `Tabs` (3), `Result` (3), `Grid` (3), `Divider` (3), `Badge` (3), `Steps` (2), `QRCode` (2), `Popover` (2), `Popconfirm` (2), `Avatar` (2), plus 1 each of `Segmented`, `Radio`, `Progress`, `Menu`, `List`, `Layout`, `Flex`, `ConfigProvider`, `Breadcrumb`.
  - **Crucial finding:** **Zero** usages of `DatePicker`, `RangePicker`, `Calendar`, `Cascader`, `Transfer`, `TreeSelect`, or `Upload`. This removes the single biggest enterprise barrier to leaving AntD! Only `QRCode` (2 files: `subscriptions/page.tsx`, `NodeShareModal.tsx`) needs a tiny swap (`qrcode.react`). `zhCN` locale is wired once in `apps/web/src/app/providers.tsx`.
- **Playwright regression risk (`scripts/tests/browser-smoke.mjs`):** 9 browser test scripts total (`security-closeout-browser.py`, `p1-browser.py`, `system-info-browser.py`, `resource-lifecycle-browser.py`, `cf-access-browser.py`, `usage-browser.py`, `cf-xhttp-browser.py`, `node-preset-access-browser.py`, `xhttp-profiles-browser.py`). Only **22 lines across 7 scripts** reference `ant-` selectors:
  - `cf-access-browser.py` (7), `cf-xhttp-browser.py` (5), `resource-lifecycle-browser.py` (5), `xhttp-profiles-browser.py` (2), `p1-browser.py` (1), `security-closeout-browser.py` (1), `system-info-browser.py` (1), `node-preset-access-browser.py` (0), `usage-browser.py` (0).
  - Top selectors: `.ant-select-dropdown` (9), `.ant-select-item-option` (7), `.ant-modal-confirm-title` (2), `.ant-collapse-header` (2), and 1 each of `.ant-select-selection-item-remove`, `.ant-popover`, `.ant-modal-footer`, `.ant-form-item-explain-error`, `.ant-form-item`, `.ant-drawer-close`, `.ant-card-head-title`, `.ant-card`.
  - **Takeaway:** Test coupling is low and easily migrated to ARIA roles / `data-testid` attributes.

---

## 1. UI Component Frameworks & Ecosystems (Late 2026)

| Ecosystem | Repo / URL | Stars (approx.) | License | React 19 / Next 15–16 | Styling / Primitives | Bundle & Runtime | Infra Control Plane Fit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **shadcn/ui** | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | ~126k–132k | MIT | First-class React 19 (no `forwardRef`) & Next 16 | Tailwind v4; **Base UI (new default)**, **Radix UI**, or React Aria | Zero opaque library bloat; ~60 KB gz (Radix set) vs ~79 KB gz (Base UI set) | **Best overall** for custom Linear/Vercel-grade ops UIs |
| **Base UI** (headless) | [mui/base-ui](https://github.com/mui/base-ui) | ~11.8k | MIT | First-class React 19 | Unstyled; render-prop/part API (MUI + Floating UI team) | ~145 KB gz full entry; modular ~3 KB (`button`) to ~35–48 KB (`combobox`/`select`) | **Strongest active primitive** — native Combobox, NumberField, detached triggers |
| **Radix UI** (headless) | [radix-ui/primitives](https://github.com/radix-ui/primitives) | ~20k | MIT | Compatible (stable) | Unstyled; `asChild` pattern (WorkOS-backed) | ~2–10 KB gz per primitive (leanest bundle) | **Proven & lightest**, though slower new-feature velocity vs Base UI |
| **Ant Design 6** (current) | [ant-design/ant-design](https://github.com/ant-design/ant-design) | ~100k | MIT | Native React 19 (React Compiler builds; dropped v17/IE) | `@ant-design/cssinjs` pure CSS vars (`cssVar` default), semantic `classNames`/`styles` | ~450–460 KB gz full; ~50–120 KB+ tree-shaken | High enterprise velocity & `zh-CN` out-of-box; harder to shed "admin template" feel |
| **HeroUI v3** (ex-NextUI) | [heroui-inc/heroui](https://github.com/heroui-inc/heroui) | ~31.5k | Apache-2.0 | Native React 19 & RSC | Tailwind v4 + **React Aria Components**; compound slots, CSS animations (dropped Framer Motion & Provider!) | Lighter than v2 (no Framer Motion runtime) | Good polished SaaS feel; slightly consumer/marketing-leaning aesthetics |
| **Mantine v9** | [mantinedev/mantine](https://github.com/mantinedev/mantine) | ~32k | MIT | **v9 requires React 19.2+** (`deduplicateInlineStyles`); v8 is React 18 | CSS Modules / PostCSS + Mantine theme | Modular packages; heavier CSS-system lock-in than Tailwind | Very productive batteries-included ops kit (hooks, notifications, tables), but weak Tailwind-first synergy |
| **Ark UI / Park UI** | [chakra-ui/ark](https://github.com/chakra-ui/ark) / [chakra-ui/park-ui](https://github.com/chakra-ui/park-ui) | ~2.4k (Park UI); Ark not verified | MIT (Ark/Park check) | React 19 supported via Zag.js | Park UI targets **Panda CSS** (Rust/Oxc engine) + Ark UI state machines | Low runtime; Panda adds build-time codegen step | Clean architecture, much smaller React community/recipe ecosystem than shadcn/ui |
| **React Aria Components** | [adobe/react-spectrum](https://github.com/adobe/react-spectrum) | ~16k+ (monorepo) | Apache-2.0 | Full React 19 | Unstyled, render props & `data-*` attributes; gold-standard i18n/a11y/RTL | Moderate (i18n/focus infra adds weight) | Best if building a deep custom DS or complex date/i18n grids (less urgent for NextPanel) |
| **Ariakit** | [ariakit/ariakit](https://github.com/ariakit/ariakit) | ~8.7k | MIT (core; Plus paid) | Full React 19 | Unstyled composable state hooks & primitives | Lean | Great for custom accessible widgets, smaller block/ecosystem footprint than shadcn |

> **shadcn/ui Backend Decision (Base UI vs Radix UI):**  
> `shadcn/ui` now offers **Base UI as the default** alongside Radix UI (and React Aria).  
> - Pick **Base UI** for long-term momentum, active MUI/Floating UI maintenance, and built-in Combobox / NumberField / multi-trigger popups (great for dense node/proxy forms and filters), accepting ~15–25 KB more gzipped JS on a typical component batch.  
> - Pick **Radix UI** if minimal JS bundle and maximum third-party copy-paste snippet compatibility (`asChild`) matter most (note: most newer community registries like `coss ui` are already moving to Base UI).

### Complementary Copy-Paste & Specialized Kits (Infra Fit vs Marketing)

| Kit | Repo / URL | Stars (approx.) | License | Infra Control Plane Fit | What to Use / Avoid |
| --- | --- | --- | --- | --- | --- |
| **coss ui** (ex-Origin UI) | [cosscom/ui](https://github.com/cosscom/ui) | ~10.7k | MIT (`apps/ui/` components; repo root AGPL-3.0 — verify before vendoring tooling) | **YES — High fit** | Cal.com's Base UI + Tailwind design system; dense inputs, selects, buttons, micro-controls. |
| **Kibo UI** | [shadcnblocks/kibo](https://github.com/shadcnblocks/kibo) | ~4.0k | MIT | **YES — Targeted fit** | Functional shadcn-compatible registries (advanced table, dropzone, timeline/Gantt, Kanban). Pull only what NextPanel needs. |
| **Tremor** | [tremorlabs/tremor](https://github.com/tremorlabs/tremor) | ~3.8k (raw repo; npm pkg ~16k+ ecosystem visibility) | Apache-2.0 | **YES — Medium-high fit** | Pre-styled KPI/metric/sparkline/area-bar blocks built on Recharts + Radix + Tailwind; fast for `/usage` & `/servers`, though shadcn `chart.tsx` gives tighter Recharts 3 control. |
| **Magic UI** | [magicuidesign/magicui](https://github.com/magicuidesign/magicui) | ~24k–24.9k | MIT (core; Pro paid) | **NO — Marketing only** | Shimmer buttons, animated beams, marquee, bento marketing gimmicks. Avoid in dense ops tables; at most use a subtle border/status cue on `/login`. |
| **Aceternity UI** | Copy-paste / registry ([aceternity.com](https://ui.aceternity.com)) | ~19k+ (ecosystem footprint) | Free personal/commercial (no template redistribution; paid All-Access) | **NO — Marketing only** | 3D cards, spotlight/aurora backgrounds, scroll storytelling. Wrong for ops consoles — hurts scannability & GPU perf. |

---

## 2. Styling & Supporting Stack Evaluation

### Styling Engine: Tailwind CSS v4 vs CSS Modules vs Panda CSS
- **Tailwind CSS v4** ([tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss), ~98k–99k stars, MIT): Rust Oxide engine, CSS-first `@theme` directive (no `tailwind.config.js`), **native OKLCH wide-gamut default palette** + `color-mix()`. Zero CSS-in-JS runtime. **Clear winner** for NextPanel's dual-theme OKLCH surface hierarchy and AI-agent legibility.
- **CSS Modules** (currently used in 2 files): Good for isolated edge cases (e.g., `@xyflow/react` custom canvas rules in `Topology.module.css`), weak as primary design-token/density system across 80+ files.
- **Panda CSS** ([chakra-ui/panda](https://github.com/chakra-ui/panda), ~6.3k stars, MIT): Oxc/Rust compiler, type-safe `panda.config.ts`, great with Ark UI, but smaller ecosystem and extra codegen indirection compared to Tailwind v4 + shadcn/ui.

### Tables, Forms, Overlays & Utilities
- **Tables — TanStack Table v8/v9** ([TanStack/table](https://github.com/TanStack/table), ~28.9k stars, MIT): Headless standard for sortable/filterable/selectable dense server & node tables (8 NextPanel files use `Table`). Pair with a single reusable `<DataTable>` wrapper so all 8 tables inherit consistent density, sticky headers, tabular-nums, and pagination. (Also check v9 migration status before locking version; v8 is battle-tested if v9 APIs differ in your chosen shadcn recipe.)
- **Forms — React Hook Form + Zod v4** vs **TanStack Form v1**:
  - `react-hook-form` (~45k stars, MIT) + `zod` v4 ([colinhacks/zod](https://github.com/colinhacks/zod), ~37.8k+ stars, MIT; fast/smaller v4 release): Lowest friction, widest shadcn/ui compatibility, ideal for NextPanel's 8 form files (proxy presets, CF access, XHTTP profiles).
  - `TanStack Form` (~6.8k stars, MIT): Stronger if building deeply nested reactive multi-step schema wizards; slightly newer recipe ecosystem.
- **Command Palette — `cmdk`** (~13.6k stars): Standard accessible `Cmd+K` palette; pairs natively with shadcn/ui `Command`.
- **Mobile Drawer — `Vaul`** (~8.9k stars): Native-feeling touch bottom sheets for 390px mobile `/servers` and `/nodes` actions (note: also check whether Base UI/Radix Drawer meets your needs to avoid extra deps).
- **Toasts — `Sonner`** (~13.9k stars): Default shadcn/ui toast stack; clean stacked notifications replacing `App.useApp().message/notification`.
- **QR Code — `qrcode.react`** ([zpao/qrcode.react](https://github.com/zpao/qrcode.react), ~4.3k stars, ISC, React 19 supported since v4.2.0): Drop-in replacement for AntD `QRCode` in the 2 files that use it.

### Motion: `motion/react` vs React 19 `<ViewTransition>`
- **Motion** ([motiondivision/motion](https://github.com/motiondivision/motion), ~38k stars, MIT core; Motion+ paid): Best for interactive micro-motion, spring indicators (`layoutId` tab pills), collapsible inspector panels, list reorder FLIP. Use `<MotionConfig reducedMotion="user">` and keep JS budget small with `LazyMotion` + `domAnimation`.
- **React 19 View Transitions API (`<ViewTransition>`)**: Browser-compositor transitions with near-zero JS weight — ideal for route cross-fades and theme-switch polish. Note React 19.3 stability nuance: verify your pinned React minor version before relying on it in production (NextPanel is currently on `react ^19.0.0`).
- **Best pattern:** CSS/Tailwind transitions (120–180ms) for hovers/focus/popovers + `<MotionConfig reducedMotion="user">` + scoped `motion/react` (`LazyMotion`) for shared-element tabs & inspector drawers; adopt `<ViewTransition>` only after bumping React 19 minor.

### Icon Systems
| Library | Stars (approx.) | License | React 19 & Bundle Notes | Fit for NextPanel |
| --- | --- | --- | --- | --- |
| **Lucide** (`lucide-react`) | ~15k+ | ISC | Tree-shakable standalone inline SVGs, zero runtime | **Top pick** — crisp uniform stroke, shadcn/ui default, matches Linear/Vercel aesthetic |
| **Tabler Icons** (`@tabler/icons-react`) | ~23k+ | MIT | Native ESM tree-shaking + subpath imports | Strong runner-up — huge infra/network icon coverage |
| **Phosphor** (`@phosphor-icons/react`) | ~3k+ | MIT | 6 weights (duotone/fill/regular); needs `optimizePackageImports` or path imports to avoid slow transpilation | Great if you want duotone accents for sidebar/status hierarchy |
| **Hugeicons** (`@hugeicons/react`) | ~1k+ monorepo | MIT (free tier; Pro paid) | Modular `@hugeicons/react` + `@hugeicons/core-free-icons` | Polished rounded aesthetic; licensing split makes Lucide/Tabler safer |
| **Iconify** (`@iconify/react`) | ~6.5k+ | MIT (sets vary) | On-demand JSON data loading | Handy for mixed brand/protocol logos, unnecessary for core UI chrome |

### Charting & Network Topology
- **Recharts 3** ([recharts/recharts](https://github.com/recharts/recharts), ~28k stars, MIT) — **ALREADY INSTALLED (`^3.7.0`)**: Rewrote internal state management in v3 with better TypeScript and `@recharts/devtools`. Pair with **shadcn `chart.tsx`** (~350 LOC wrapper syncing `--chart-1..5` OKLCH tokens + custom tooltips) for crisp, zero-new-dep traffic/usage/server sparklines.
- **Apache ECharts 6** ([apache/echarts](https://github.com/apache/echarts), ~68.2k stars, Apache-2.0): Canvas/SVG powerhouse with v6 matrix coordinates, chord series, modernized default themes, and million-point progressive rendering. Only add ECharts 6 if NextPanel later needs dense multi-metric observability zooms, geo maps, or WebGL/canvas streaming charts where SVG Recharts lags.
- **visx** ([airbnb/visx](https://github.com/airbnb/visx), ~21.2k stars, MIT): Low-level D3-in-React primitives — overkill unless building a bespoke heatmap/latency histogram widget.
- **Topology — `@xyflow/react` 12** ([xyflow/xyflow](https://github.com/xyflow/xyflow), ~39.5k stars, MIT) — **ALREADY INSTALLED (`^12.10.2`)**: Keep it! Add auto-layout:
  - **`@dagrejs/dagre`** ([dagrejs/dagre](https://github.com/dagrejs/dagre), ~5.9k stars): Lightweight, fast hierarchical left-to-right / top-to-bottom chain layout — ideal for simple proxy chain graphs (`Entry -> Relay -> Exit`).
  - **`elkjs`** ([kieler/elkjs](https://github.com/kieler/elkjs), ~2.9k stars): Heavier port of Eclipse Layout Kernel; choose over Dagre if graphs have port constraints, compound/grouped sub-networks, or dense crossing edges.

### Next.js 15 → 16 Upgrade Status
- **What Next.js 16 changes:** **Turbopack is default** for `dev`/`build` (fallback `--webpack`); `middleware.ts` renamed to `proxy.ts`; `next lint` removed (NextPanel already runs `eslint src`); Cache Components / `"use cache"` replaces `experimental_ppr`; stricter `next/image` defaults; deeper React 19.2 alignment; requires Node.js `>=20.9` (22+ LTS recommended).
- **Compatibility with NextPanel:** Very low blocker count (no `middleware.ts`, no custom Webpack loaders in `next.config.ts`, already off `next lint`, and `@next/bundle-analyzer ^16.2.10` is already installed!).
- **Recommendation: Upgrade SEPARATELY (either first as a tiny housekeeping PR to align `@next/bundle-analyzer`, or last after the UI migration lands).** Do **not** mix framework/bundler upgrades (Next 16 + React 19.2+) into the same PR as a UI library overhaul — isolate visual/functional regressions from Turbopack/RSC changes.

---

## 3. Open-Source Infra / Panel / SaaS Reference Repositories

| Project | Repo | Stars (approx.) | License | Actual UI Stack | Notable Visual Patterns to Borrow |
| --- | --- | --- | --- | --- | --- |
| **Coolify** | [coollabsio/coolify](https://github.com/coollabsio/coolify) | ~68.8k | Apache-2.0 (verify) | Laravel 11 + Livewire + Alpine.js + Tailwind CSS | Self-hosted PaaS density, clear server/resource hierarchy, status dot grammar |
| **Dokploy** | [Dokploy/dokploy](https://github.com/Dokploy/dokploy) | ~39.3k | Apache-2.0 (verify) | TS, Next.js, React, Tailwind CSS, shadcn/ui | Closest NextPanel twin (Docker/VPS control plane): sidebar resource tree, log panes, compact deploy cards |
| **Plane** | [makeplane/plane](https://github.com/makeplane/plane) | ~64.8k | AGPL-3.0 (verify) | TS, React, Next.js, Tailwind CSS, internal `packages/ui` | Linear-inspired keyboard-first workspace, razor-thin borders, compact dense list rows, inline state pickers |
| **Dub** | [dubinc/dub.link](https://github.com/dubinc/dub.link) | ~25.4k | AGPL-3.0 (verify) | TS, Next.js, React, Tailwind CSS, shadcn/ui | Crisp link/routing tables, restrained monochrome + subtle accent, metadata cards, polished empty states |
| **Cal.com** (`cal.diy`) | [calcom/cal.com](https://github.com/calcom/cal.com) | ~30k–40k+ | AGPL-3.0 / commercial (`cal.diy` MIT) | React, Next.js, Tailwind CSS, `packages/ui` / `coss ui` (Base UI) | Multi-density settings panels, crisp form controls, clean light+dark token parity |
| **Midday** | [midday-ai/midday](https://github.com/midday-ai/midday) | ~15k+ | AGPL-3.0 | Next.js, React, Tailwind CSS, shadcn/ui (Radix) | Editorial-minimal KPI cards, crisp hairline dark surfaces, tabular-nums finance/usage tables |
| **Umami** | [umami-software/umami](https://github.com/umami-software/umami) | ~41k+ | MIT | Next.js, React, Tailwind CSS, Radix/custom + Recharts | Calm widget-based analytics, clean date-range bar, scannable traffic sparklines |
| **OpenStatus** | [openstatusHQ/openstatus](https://github.com/openstatusHQ/openstatus) | ~3k–5k | AGPL-3.0 | Next.js, React, Tailwind CSS, shadcn/ui (Radix) | Uptime bars, latency status dots, public shadcn registry patterns for infra monitoring |
| **Infisical** | [Infisical/infisical](https://github.com/Infisical/infisical) | ~34k+ | MIT (core) | React/Next.js, Tailwind CSS, Radix/custom | Secret masking UX, environment tab switchers, dense audit log tables, RBAC clarity |
| **Beszel** | [henrygd/beszel](https://github.com/henrygd/beszel) | ~28.3k | MIT | Go + PocketBase, TS, Tailwind CSS | Lightweight multi-server telemetry layout, compact historical metric charts |
| **Nezha** (哪吒监控) | [nezhahq/nezha](https://github.com/nezhahq/nezha) | ~10.5k+ | WTFPL | Go backend + Vue.js / TS dashboard | Chinese VPS probe ergonomics: flag icons, ping/traffic bars, high-density node grid |
| **Komari** | [komari-monitor/komari](https://github.com/komari-monitor/komari) | ~7.8k+ | MIT | Go backend + TS (`komari-web`) + community React/Next themes | Ultra-light probe card grids, real-time WS metric polish |
| **Zashboard** | [Zephyruso/zashboard](https://github.com/Zephyruso/zashboard) | ~3.8k+ | MIT | TS, Vue.js, Vite | Best-in-class proxy/Mihomo node UX: latency pills, compact grouping, quick rule/connection filtering |
| **Metacubexd** | [MetaCubeX/metacubexd](https://github.com/MetaCubeX/metacubexd) | ~4.7k+ | MIT | pnpm monorepo, TS, SolidJS/Vite, Tailwind CSS | Official Mihomo dashboard: fast connection tables, responsive proxy switching |

*(Note: Star/license entries marked "(verify)" were surfaced in multi-repo search summaries without individual license-file hits — verify before copying any code; visual pattern inspiration carries no license constraint.)*

---

## 4. AI Agent Frontend Design Skills, MCP Servers & Visual QA Tools

| Tool / Repo | URL | Stars (approx.) / License | Purpose | Practical Value for NextPanel Redesign |
| --- | --- | --- | --- | --- |
| **Anthropic `frontend-design` skill** | [anthropics/skills](https://github.com/anthropics/skills) (`skills/frontend-design/SKILL.md`) | ~210k+ repo / Apache-2.0 | Forces explicit aesthetic direction, deliberate typography, restraint, and anti-"AI slop" rules before writing UI code | **HIGH** — Use to lock an opinionated infra control-plane aesthetic (reject purple-gradient SaaS clichés). |
| **`shadcn` MCP Server** | [ui.shadcn.com/docs/mcp](https://ui.shadcn.com/docs/mcp) | Official CLI (`npx shadcn@latest mcp`) | Lets agents query live shadcn/third-party registries, inspect real component source/props, and install via CLI without hallucinating APIs | **HIGH (if adopting B/C)** — Eliminates outdated Radix vs Base UI prop hallucinations during migration. |
| **`VoltAgent/awesome-design-md`** / `getdesign.md` | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | ~148k+ / MIT | Curated brand-extracted `DESIGN.md` specs (Linear, Vercel, Stripe, etc.) | **HIGH (as template)** — Author a single root `DESIGN.md` for NextPanel (OKLCH tokens, CJK font stack, spacing, hairline rules, anti-patterns) so every future agent edit stays cohesive. |
| **`nextlevelbuilder/ui-ux-pro-max-skill`** | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | ~175k+ / MIT | Local BM25-searchable design DB (styles, palettes, font pairings, chart types) | **MEDIUM** — Helpful for brainstorming, but noisy/generic if unchecked; override with NextPanel's own `DESIGN.md`. |
| **`alexpate/awesome-design-systems`** | [alexpate/awesome-design-systems](https://github.com/alexpate/awesome-design-systems) | ~26.6k+ / MIT (list) | Reference index of real-world production design systems | **LOW–MEDIUM** — Reference reading only, not an execution tool. |
| **Playwright MCP** | [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | ~40.5k–41.7k+ / Apache-2.0 | Accessibility-tree + browser control for AI agents | **HIGH** — Ideal for interactive smoke checks, layout/focus verification, and updating those 22 `ant-` selector lines in Python tests. |
| **Playwright native `toHaveScreenshot`** | Built into Playwright | Free / OSS | Local/CI pixel diffing against Git-tracked PNG baselines | **HIGH (best value for NextPanel)** — Already have Playwright + Chromium locally; zero paid SaaS overhead. Lock Linux/Docker or macOS OS tag to avoid font flakiness. |
| **Storybook v9/v10 + `@storybook/addon-mcp`** | [storybookjs/storybook](https://github.com/storybookjs/storybook) | ~92k+ / MIT | Component workshop (~48% smaller v9, ESM, Vitest integration, RSC) + MCP metadata/state inspection | **MEDIUM** — Worth adding *after* core primitives stabilize (e.g., documenting ~15 shared UI atoms + status/topology nodes), overkill for an 82-file app during rapid migration. |
| **Argos** / **Lost Pixel** | [argos-ci/argos](https://github.com/argos-ci/argos) / [lost-pixel/lost-pixel](https://github.com/lost-pixel/lost-pixel) | Argos ~680+ / OSS core; Lost Pixel OSS core + SaaS | PR visual diff UI on top of Playwright/Storybook (Argos free 5k/mo then $100/mo; Chromatic $179/mo) | **LOW (for now)** — Only add if multi-contributor PR visual review becomes a bottleneck. |

---

## 5. Comparison Matrix & 3 Concrete Migration Architectures

### Side-by-Side Architecture Comparison

| Dimension | **Arch A: Deep AntD 6 Retuning + Tailwind v4 + Motion** | **Arch B: Full Migration (Tailwind v4 + shadcn/ui [Base UI] + TanStack Table + Motion + Lucide + Recharts 3)** | **Arch C: Hybrid Staged Migration (Tailwind v4 + Tokens + Dual-Layer Shell -> Page-by-Page shadcn/ui)** |
| --- | --- | --- | --- |
| **Visual Ceiling (2026 Linear/Vercel craft)** | Medium–High (75–85%): AntD 6 CSS vars + semantic `classNames`/`styles` gets much cleaner, still carries subtle AntD DOM/interaction fingerprints | **Highest (95–100%)**: Total pixel, focus-ring, density, motion, and typography control | **Highest** once completed; temporary visual seam mid-migration |
| **Migration Cost** (given 82 files / 14k LOC / 0 DatePickers) | **Low** (~1–2 focused sprints): keep 62 AntD files, retune `antd-theme.ts` + shell + cards/tables/topology | **Medium** (~3–5 focused sprints): replace 62 files (`Table` x8, `Form` x8, `Select` x11, `Modal` x11, `Drawer` x5, `QRCode` x2) | **Medium** (~4–6 sprints across safe PRs): zero big-bang risk, ships value in sprint 1 |
| **Bundle & Runtime Impact** | Still carries `@ant-design/cssinjs` + `@rc-component/*` (~50–120 KB+ gz per route) + icon pack | **Smallest**: zero CSS-in-JS runtime, Tailwind v4 static CSS, Lucide tree-shaking, only ~60–79 KB gz for core primitives | Temporarily **largest** (both AntD + Tailwind/shadcn loaded) until AntD is removed |
| **Chinese (CJK) UX Maturity** | **Best out-of-box** (`zhCN` locale, pagination/empty/confirm copy, CJK line-height defaults) | **Good with explicit setup**: pin `Inter`/`Geist` + `PingFang SC`/`Microsoft YaHei`/`Noto Sans SC` fallback, `tabular-nums`, local Chinese strings for table/empty/confirm (trivial since no `DatePicker`!) | Safe transition: keeps `zhCN` on unmigrated pages while testing CJK tuning on new primitives |
| **Playwright E2E Risk** (`scripts/tests/*.py`) | **Near zero** (22 `.ant-*` selector lines keep working) | **Low & bounded**: exactly **22 lines across 7 Python scripts** (mostly `.ant-select-*`) must switch to ARIA roles / `data-testid` | **Incremental & verifiable**: update selectors per-page as each route migrates, CI stays green every PR |
| **AI-Agent Velocity Going Forward** | Medium (agents still wrestle AntD v6 semantic overrides & cssinjs specificity) | **Highest** (`DESIGN.md` + `shadcn` MCP + Tailwind v4 is the best-supported agent workflow in 2026) | High after foundation PR lands |
| **Long-term Maintenance** | Dependent on AntD major cycles | Full code ownership; tiny dependency surface (Base UI or Radix + TanStack Table + RHF/Zod) | Clean once AntD is uninstalled |

### Recommendation

1. **Best Strategic Target for NextPanel: Architecture B executed via Architecture C's staged discipline (i.e., C → B), NOT a big-bang rewrite and NOT permanent AntD.**
   - Why? NextPanel's repo scan changes the textbook verdict: with **only 14,031 LOC, 0 DatePickers/Calendars/Cascaders, only 2 QRCodes, and only 22 `.ant-*` selector lines in Playwright tests**, the usual reasons teams stay locked into AntD ("we'll have to rebuild 40 complex enterprise grids and lunar date pickers and rewrite 500 Selenium tests") **do not apply here**.
   - **Recommended target stack:**
     - Styling & tokens: **Tailwind CSS v4** (`@theme`, OKLCH light+dark semantic tokens) + root **`DESIGN.md`**
     - Primitives: **shadcn/ui** on **Base UI** (default, active MUI/Floating UI backing, native Combobox/NumberField) — *alternative: Radix UI if trimming ~15–20 KB gz matters more than Base UI's built-in Combobox*
     - Dense controls: cherry-pick from **coss ui** (Base UI inputs/buttons) + **Kibo UI** only when a specialized pattern is needed (skip Magic UI / Aceternity UI)
     - Data & forms: **TanStack Table** (1 shared `<DataTable>` wrapper), **React Hook Form + Zod v4**, **cmdk**, **Sonner**, **Vaul** (mobile 390px sheets), **qrcode.react** (replaces AntD `QRCode`)
     - Icons: **Lucide** (`lucide-react`)
     - Motion: CSS transitions (120–180ms) + **Motion** (`motion/react` via `LazyMotion`, `<MotionConfig reducedMotion="user">`); adopt `<ViewTransition>` later
     - Viz & topology: **Keep Recharts 3.7** + add shadcn `chart.tsx` wrapper (skip ECharts 6 unless canvas perf becomes an issue); **keep `@xyflow/react` 12** + add **`@dagrejs/dagre`** for auto-layout (step up to `elkjs` only if multi-port/compound grouping is needed)
     - Next.js 16: **Separate PR** — do not bundle with the UI migration; first fix the `@next/bundle-analyzer ^16.2.10` / `next ^15.1.3` mismatch (or upgrade `next` -> 16 + `react` -> 19.2+ in its own isolated PR after UI parity lands).
2. **Staged Execution Order (keeps CI green at every commit):**
   - **Stage 0 (Foundation):** Write `DESIGN.md`, install Tailwind v4 (with CSS `@layer` isolation so AntD v6 resets don't collide), Lucide, Sonner, shadcn MCP; add `data-testid`/ARIA hooks in the 7 Python Playwright scripts ahead of swapping components.
   - **Stage 1 (Shell & High-Impact Visuals):** Redesign `/login`, dashboard shell (sidebar rail, top bar, theme toggle, `cmdk` palette), KPI cards, and `/usage` (Recharts 3 + shadcn `chart.tsx`).
   - **Stage 2 (Core Tables & Topology):** Shared `<DataTable>` + mobile cards/Vaul drawers for `/servers`, `/subscriptions` (`qrcode.react`), and `/nodes` + `@xyflow/react` + Dagre topology polish.
   - **Stage 3 (Forms & Overlays Cleanup):** Replace remaining 8 `Form` / 11 `Select` / 11 `Modal` / 5 `Drawer` files (CF Access, XHTTP profiles, presets), uninstall `antd`, `@ant-design/icons`, `@ant-design/nextjs-registry`, verify bundle drop via `@next/bundle-analyzer`.
   - **Stage 4 (Separate PR):** Upgrade Next.js 15 → 16 (Turbopack default) + React 19.2/19.3, evaluate `<ViewTransition>`.
3. **When to pick Architecture A instead:** Only if the priority is a **<1-week cosmetic refresh with zero component rewrites** (retune `antd-theme.ts` OKLCH tokens, drop bare `Card` sprawl, unify spacing/CJK mono fonts, add `@dagrejs/dagre` + Recharts custom tooltips + Tailwind v4 utility layer via AntD v6 semantic `classNames`). That buys ~75–80% of the visual lift at ~25% of the effort, keeping an option open to migrate to B later.
