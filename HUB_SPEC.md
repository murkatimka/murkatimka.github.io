# Hub Gallery Specification (`<user>.github.io/`)

The root portfolio hub reuses `design-system/core.css`, `design-system/core.js`, and `data/ecosystem.json` without modifying the core system.

## 1. Visual Discipline (Monochrome Shell + Per-Card Accent)
- The hub itself sets no global brand accent: `core.css` defaults `--accent` to `var(--ink)` and `--accent-text` to `var(--ink)`.
- Reuse `.masthead`, `.theme-switch` (`Graphite | Paper`), `.shell-bordered`, `.section-head`, and `.site-footer`.
- In `01 / INSTRUMENTS`, place `.filter-tabs` (`ALL`, `ACTIVE`, `WIP`) inside `.section-head` on the right.

## 2. Card Grid & Hover Choreography
- Render `data/ecosystem.json` (`apps` sorted by `order`) into `.hub-grid` (`1` col mobile, `2` cols `>= 520px`, `3` cols `>= 860px`).
- Each card is `<a class="hub-card" style="--card-accent: <accent>; --card-accent-text: <accentText>">` (or adds `.is-wip` for `status === "wip"`).
- **At rest:** strictly monochrome chrome (`--ink`, `--muted`, `--line`); the only color visible is inside each `512×512` squircle icon.
- **On `:hover` / `:focus-visible`:** `::after` 1px frame, `.hub-index` (`01`, `02`, `03`), and `.hub-open` (`OPEN →`) illuminate with `--card-accent` / `--card-accent-text`.
- **WIP cards (`.hub-card.is-wip`):** dashed inner frame matching the `Spirk` icon aesthetic, status badge `WIP`, footer label `IN DEVELOPMENT`.
- Update `--card-accent-text` when toggling themes by attaching `data-accent-graphite` / `data-accent-paper` (or via two tiny CSS rules per card id generated at build time).

## 3. Filtering Logic
- `.filter-btn[data-filter="all|active|wip"]` toggles `.active` and sets `hidden` on non-matching `.hub-card[data-status]`.
- Keep all cards in the static HTML so crawlers and no-JS environments see the full catalog.

## 4. `og:image` Technical Spec (`1200×630`)
- Background: `#111214` (Graphite `--bg`) with a 1px outer technical frame (`#3A3D45`) inset by `32px`.
- Top bar (`height: 44px`, `#1D1F23`, bottom 1px `#27292E`): suite wordmark left, `NATIVE MACOS INSTRUMENTS` mono right.
- Body: `1px` grid cells displaying the `512×512` squircle icons at `96×96`, app name in sans `600`, one-line stack in mono `#8B8D94`. No gradients, shadows, or blur.
