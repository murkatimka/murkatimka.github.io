# Design System — murkatimka.github.io

A quiet, precision Swiss-grid design system for a native macOS instrument suite. Monochrome structural chrome at rest; per-project accents appear only inside app icons and on active/selected/hover states.

## 1. Color Themes (Preserve Both)

### Graphite (Dark — Default, `[data-theme="graphite"]`)
- `--bg`: `#111214` (page canvas, code blocks, diagram canvas)
- `--surface`: `#17181B` (cards, cells, primary panels)
- `--surface-alt`: `#1D1F23` (section headers, menubars, hover fills)
- `--line`: `#27292E` (1px structural grid hairlines and dividers)
- `--line-strong`: `#3A3D45` (interactive control borders, stage frame)
- `--ink`: `#EEEDE8` (primary text and headings)
- `--muted`: `#9698A0` (secondary text, captions, metadata — >= 5.5:1 on `--surface-alt`)
- `--wire`: `#23252A` (diagram muted lines / secondary fills)
- `--wire-strong`: `#353840` (diagram structural strokes)

### Paper (Light — `[data-theme="paper"]`)
- `--bg`: `#F7F7F4` (page canvas, code blocks, diagram canvas)
- `--surface`: `#FFFFFF` (cards, cells, primary panels)
- `--surface-alt`: `#EFEFE9` (section headers, menubars, hover fills)
- `--line`: `#DFDFD8` (1px structural grid hairlines and dividers)
- `--line-strong`: `#C2C2B8` (interactive control borders, stage frame)
- `--ink`: `#141413` (primary text and headings)
- `--muted`: `#5C5B56` (secondary text, captions, metadata — >= 6.0:1 on `--surface-alt`)
- `--wire`: `#E6E6DF` (diagram muted lines / secondary fills)
- `--wire-strong`: `#C8C8BF` (diagram structural strokes)

### Semantic Accent Rules
- Hub shell defaults: `--accent: var(--ink)`, `--accent-ink: var(--bg)`, `--accent-text: var(--ink)`.
- Per-app accents are resolved by `scripts/lib/palette.mjs` (`--card-accent`, `--card-accent-ink`, `--card-accent-text`).
- **Never** hardcode hex values in CSS outside token definitions (exception: squircle app icon base `#F2F1EC` / `#D2D0C6` / `#141413` / `#A8A69D`).
- Minimum contrast: `>= 4.5:1` for all body/metadata text, `>= 3:1` for UI control boundaries and large headings.

## 2. Typography Scale (No Sub-11px Text)
- **Sans (`--sans`):** `-apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif`
- **Mono (`--mono`):** `ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace` (always `font-variant-numeric: tabular-nums` for numbers/versions/stats)
- **Scale:**
  - Hero `h1`: `clamp(1.75rem, 4.5vw, 2.5rem)`, weight `500`, line-height `1.1`, tracking `-0.025em`
  - Section heading / Inspector title: `16px`, weight `600`, line-height `1.25`
  - Card title: `16px`, weight `600`, line-height `1.25`, tracking `-0.015em`
  - Body & descriptions: `14px`–`15px`, weight `400`, line-height `1.55`
  - UI controls / buttons / nav: `12px`, weight `500`–`600` (sentence case or Title Case — **do not** force ALL-CAPS on body controls or descriptions)
  - Technical labels / badges / section kickers: `11px` minimum, mono, max tracking `0.04em`. **Zero `9px` or `9.5px` text anywhere.**

## 3. Layout, Grid & Surface Discipline
- **Max shell width:** `1160px` (`--shell-max`), centered, with `1px solid var(--line)` left/right rails at `>= 860px`.
- **Border radius:** `0px` for structural frames, grids, buttons, and cards (strict instrument geometry). Only app icons use their internal SVG squircle (`rx="92"` in `512×512`).
- **Shadows:** `none`. Hierarchy comes strictly from surface steps (`--bg` -> `--surface` -> `--surface-alt`) and `1px` hairlines (`--line` / `--line-strong`).
- **No nested boxed cards:** Sections, telemetry rows, hub cards, principles, install blocks, and ecosystem strips use flat `1px` hairline grids (`gap: 1px; background-color: var(--line)`), NOT floating bordered cards inside padded boxes.
- **Spacing scale:** `4, 8, 12, 16, 20, 24, 32, 40px`.

## 4. Unified Hub Card & Inspector Bay Anatomy
- **At rest:** Monochrome `--surface` cells separated by `1px` `--line` hairlines. No permanently colored borders, no double borders (`::after` disabled or unified). Color lives strictly inside the `44×44` squircle icon.
- **Selected / Hover / Focus:** Subtle `--surface-alt` fill + single top `2px` accent bar (`.hub-card-rail`) + accent text on index (`01`) and primary action link. Focus ring: `2px solid var(--card-accent, var(--accent-text))`, `outline-offset: -2px` (or `2px` on standalone controls).
- **WIP cards (`.is-wip`):** Muted `--bg` fill with subtle dashed top/status indicator; no heavy double-dashed box.
- **Card internal rhythm:**
  1. Top row: index (`01`) left, status badge + optional star count right.
  2. Header: `44×44` icon + title (`16px` `600`, wraps cleanly up to 2 lines without breaking grid height) + 1-line stack (`12px` mono muted, ellipsis).
  3. Body: description (`14px` muted, `flex: 1` so footers align across rows).
  4. Footer: `1px` top hairline, version left, action link (`Open →`) right.
- **Inspector Bay (`#hubInspectorDock`):** Integrated cleanly below `#hubGrid` with a `1px solid var(--line-strong)` border and `--surface` background—flush with the grid width, **no** pulsing dot animations (static dot only for sync state), **no** nested outer-bordered mini-boxes inside it (use simple `1px` internal hairlines for the 4 stats).

## 5. SVG Architecture Diagrams (`arch-desktop.svg`, `arch-mobile.svg`)
- Preserve exact `viewBox` and geometric layout.
- Use CSS custom properties (`var(--bg)`, `var(--surface)`, `var(--surface-alt)`, `var(--line)`, `var(--line-strong)`, `var(--ink)`, `var(--muted)`, `var(--accent)`, `var(--accent-text)`, `var(--wire)`, `var(--wire-strong)`) so diagrams adapt natively to both Graphite and Paper.
- Minimum readable SVG text size equivalent to `11px` at standard viewport widths; monospace (`var(--mono)`).

## 6. Anti-AI-Slop Ban List
- No gradients, gradient text, blur/backdrop-filter glassmorphism, or glowing shadows.
- No ALL-CAPS eyebrow kickers with colored accent prefixes above `<h1>` (keep hero meta plain, quiet, or integrated cleanly without screaming uppercase).
- No pulsing/bouncing/floating animations (`@keyframes hubPulse` removed; transitions strictly `<= 160ms` on color/background/border/transform, disabled under `prefers-reduced-motion`).
- No UI-explaining microcopy ("Click a card to inspect...", "Explore our tools").
- No modifying frozen files (`install.sh`, `data/ecosystem.json`, `apps/*/app.json`, `scripts/add-app.mjs`, `scripts/build*.mjs`, `scripts/sync-github.mjs`) or JS DOM hooks.
