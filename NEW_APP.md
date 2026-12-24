# Adding a New Instrument (5-Minute Checklist)

1. Copy the starter folder: `cp -R apps/_starter apps/<slug>` and remove `apps/<slug>/ecosystem.sample.json`.
2. Open `apps/<slug>/app.json`, delete `"ecosystemFile"`, and set `slug`, `name`, `version`, `meta`, and `links`.
3. Define your 4 accent tokens in `palette` (`accent`, `accentInk`, `accentTextGraphite`, `accentTextPaper`). The build script enforces WCAG AA (`>= 4.5:1` text, `>= 3:1` graphics).
4. Replace `brand.iconSvg` and `brand.faviconSvg` (`512×512`, `rx="92"` squircle, `#141413` / `#A8A69D` / `{{ACCENT}}`).
5. Fill the 4 `telemetry` cells, 3 `architecture.principles`, and 1–3 `install.blocks` + `install.note`.
6. Update `arch-mobile.svg` (`320×340`) and `arch-desktop.svg` (`900×170`) using only `var(--surface)`, `var(--line-strong)`, `var(--ink)`, `var(--muted)`, `var(--accent)`, `var(--accent-text)`.
7. Implement `stage.html`, `stage.css`, and `stage.js` inside `.stage-frame` (use `InstrumentUI.createStageStatus` and `InstrumentUI.bindStageHotkeys`), or omit interactivity and place a capture in `architecture.shot` (`.shot-frame`).
8. Register the app in `data/ecosystem.json` with `status` (`active` | `beta` | `wip` | `archived`), `order`, `palette`, URLs, and `iconSvg`.
9. Run `node scripts/build.mjs` — this rebuilds every app (updating `03 / INSTRUMENT FAMILY` everywhere) and verifies WCAG AA contrast.
10. Open `dist/<slug>/index.html` directly via `file://` to verify Graphite/Paper themes, copy buttons, and mobile width (`320px–1280px`), then deploy `dist/<slug>/index.html` to `<user>.github.io/<slug>/`.
