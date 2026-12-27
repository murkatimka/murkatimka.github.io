# murkatimka.github.io — Showcase Hub

Static project showcase hub built with vanilla HTML, CSS, JS, SVG architecture diagrams, and Node.js `.mjs` build scripts. No frontend framework or bundler.

## Repository Map
- `design-system/core.css`, `design-system/core.js` — shared design system styles and behavior
- `scripts/lib/palette.mjs` — defines the two existing color themes and palette helpers
- `template/hub.template.html`, `template/index.template.html` — hub shell and app page templates
- `apps/bspm/`, `apps/hykl/` — interactive app showcases (`stage.html`, `stage.css`, `stage.js`, `app.json`, `arch-desktop.svg`, `arch-mobile.svg`; `hykl` also includes `bench.html`)
- `apps/_starter/` — blueprint for adding new apps (sync last so new projects inherit the final visual system)
- `HUB_SPEC.md`, `NEW_APP.md` — architecture and app-creation specs

## Frozen Files & Behavior Guardrails (Do Not Break)
- Do NOT modify `install.sh`, `data/ecosystem.json`, or `apps/*/app.json`.
- Do NOT modify `scripts/add-app.mjs`, `scripts/build-hub.mjs`, `scripts/build.mjs`, or `scripts/sync-github.mjs`.
- Do NOT alter state management, event handlers, routing, or DOM hooks (`id`, `data-*`, JS-bound class names) in `design-system/core.js` or `apps/*/stage.js` during visual refactors.

## Visual System & Anti-Slop Rules
- Source of truth order: `DESIGN.md` (repo root) -> `design-system/core.css` and `scripts/lib/palette.mjs` -> legacy style wording in `HUB_SPEC.md` or `NEW_APP.md`.
- Preserve **both existing color themes**. Keep their core identity colors and fill only missing semantic roles (surfaces, text hierarchy, borders, focus rings, accent states, and readable contrast pairs).
- For any UI design, audit, or restyle task, follow the `anti-ui-slop` skill in `.github/skills/anti-ui-slop/`.
- Keep `arch-desktop.svg` and `arch-mobile.svg` aligned with the theme tokens while preserving `viewBox`, layout geometry, and readability in both themes.
- Avoid stray hardcoded hex values outside token definitions.

## Verification Before Finishing
- Check `HUB_SPEC.md` for the exact build command and run the build scripts (`scripts/build.mjs` / `scripts/build-hub.mjs`). Confirm zero build errors.
- Review `git diff` to verify no frozen files or JS behavior were modified.
- Note any new tokens, contrast adjustments, or items that need manual visual verification in both themes (desktop and mobile).
