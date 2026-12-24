import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const NEUTRALS = {
  graphiteBg: '#111214',
  graphiteSurface: '#17181B',
  paperBg: '#F7F7F4',
  paperSurface: '#FFFFFF'
};

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function assertSafeUrl(url, ctx) {
  if (typeof url !== 'string' || !/^(https?:\/\/|mailto:|#)/i.test(url.trim())) {
    throw new Error('Invalid URL in ' + ctx + ': ' + String(url));
  }
  return url.trim();
}

function parseHex(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) throw new Error('Invalid hex color: ' + String(hex));
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex) {
  const [r, g, b] = parseHex(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function validatePalette(label, palette) {
  const required = ['accent', 'accentInk', 'accentTextGraphite', 'accentTextPaper'];
  for (const key of required) {
    if (!palette || typeof palette[key] !== 'string') {
      throw new Error(label + ': missing palette.' + key);
    }
    parseHex(palette[key]);
  }

  const checks = [
    { name: 'accentInk on accent', fg: palette.accentInk, bg: palette.accent, min: 4.5 },
    { name: 'accentTextGraphite on graphite --bg', fg: palette.accentTextGraphite, bg: NEUTRALS.graphiteBg, min: 4.5 },
    { name: 'accentTextGraphite on graphite --surface', fg: palette.accentTextGraphite, bg: NEUTRALS.graphiteSurface, min: 4.5 },
    { name: 'accentTextPaper on paper --bg', fg: palette.accentTextPaper, bg: NEUTRALS.paperBg, min: 4.5 },
    { name: 'accentTextPaper on paper --surface', fg: palette.accentTextPaper, bg: NEUTRALS.paperSurface, min: 4.5 },
    { name: 'accent graphic on graphite --surface', fg: palette.accent, bg: NEUTRALS.graphiteSurface, min: 3.0 },
    { name: 'accent graphic on paper --surface', fg: palette.accent, bg: NEUTRALS.paperSurface, min: 3.0 }
  ];

  const failures = [];
  const summary = [];
  for (const c of checks) {
    const ratio = contrastRatio(c.fg, c.bg);
    summary.push(c.name + '=' + ratio.toFixed(2) + ':1');
    if (ratio < c.min) {
      failures.push('  FAIL [' + c.name + ']: ' + c.fg + ' vs ' + c.bg + ' = ' + ratio.toFixed(2) + ':1 (required >= ' + c.min + ':1)');
    }
  }

  if (failures.length) {
    throw new Error('WCAG AA contrast check failed for ' + label + ':\n' + failures.join('\n'));
  }
  return summary;
}

function assertFields(obj, fields, ctx) {
  for (const f of fields) {
    if (obj == null || obj[f] === undefined || obj[f] === null || obj[f] === '') {
      throw new Error('Missing required field "' + f + '" in ' + ctx);
    }
  }
}

function renderSegments(segments, links, ctx) {
  if (!Array.isArray(segments)) {
    throw new Error('Expected segment array in ' + ctx);
  }
  return segments.map((seg) => {
    if (typeof seg === 'string') return escapeHtml(seg);
    if (seg.code !== undefined) return '<code>' + escapeHtml(seg.code) + '</code>';
    if (seg.linkKey !== undefined) {
      const href = assertSafeUrl(links[seg.linkKey], ctx + '.linkKey:' + seg.linkKey);
      const isExt = /^https?:\/\//i.test(href);
      const extAttr = isExt ? ' target="_blank" rel="noopener noreferrer"' : '';
      return '<a href="' + escapeHtml(href) + '"' + extAttr + '>' + escapeHtml(seg.label) + '</a>';
    }
    if (seg.text !== undefined) return escapeHtml(seg.text);
    throw new Error('Unknown segment type in ' + ctx);
  }).join('');
}

function encodeSvgDataUri(svgString) {
  const compact = svgString.replace(/\s+/g, ' ').trim();
  const encoded = encodeURIComponent(compact)
    .replace(/%20/g, ' ')
    .replace(/%3D/g, '=')
    .replace(/%3A/g, ':')
    .replace(/%2F/g, '/')
    .replace(/'/g, '%27');
  return 'data:image/svg+xml,' + encoded;
}

function renderThemeVars(palette) {
  return [
    ':root, [data-theme="graphite"] {',
    '  --accent: ' + palette.accent + ';',
    '  --accent-ink: ' + palette.accentInk + ';',
    '  --accent-text: ' + palette.accentTextGraphite + ';',
    '}',
    '[data-theme="paper"] {',
    '  --accent: ' + palette.accent + ';',
    '  --accent-ink: ' + palette.accentInk + ';',
    '  --accent-text: ' + palette.accentTextPaper + ';',
    '}'
  ].join('\n');
}

let _ghStatsCache = null;
function loadGithubStats() {
  if (_ghStatsCache !== null) return _ghStatsCache;
  const statsPath = path.join(ROOT, 'data', 'github-stats.json');
  if (!fs.existsSync(statsPath)) {
    _ghStatsCache = {};
    return _ghStatsCache;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
    const map = {};
    for (const [k, v] of Object.entries((raw && raw.repos) || {})) {
      map[k.toLowerCase()] = v;
    }
    _ghStatsCache = map;
  } catch {
    _ghStatsCache = {};
  }
  return _ghStatsCache;
}

function resolveGithubVersion(repoUrl, fallback) {
  if (typeof repoUrl !== 'string') return fallback;
  const m = repoUrl.match(/github\.com\/([^/]+\/[^/?#]+)/i);
  if (!m) return fallback;
  const slug = m[1].replace(/\.git$/i, '').toLowerCase();
  const entry = loadGithubStats()[slug];
  return (entry && entry.releaseTag) ? entry.releaseTag : fallback;
}

function replaceVersionTokens(node, version) {
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      if (typeof node[i] === 'string') {
        node[i] = node[i].replace(/\{\{APP_VERSION\}\}/g, version);
      } else if (node[i] && typeof node[i] === 'object') {
        replaceVersionTokens(node[i], version);
      }
    }
    return;
  }
  if (node && typeof node === 'object') {
    for (const k of Object.keys(node)) {
      if (typeof node[k] === 'string') {
        node[k] = node[k].replace(/\{\{APP_VERSION\}\}/g, version);
      } else if (node[k] && typeof node[k] === 'object') {
        replaceVersionTokens(node[k], version);
      }
    }
  }
}

function renderEcosystem(ecoData, currentSlug) {
  assertFields(ecoData, ['apps'], 'ecosystem.json');
  const sorted = [...ecoData.apps].sort((a, b) => (a.order || 0) - (b.order || 0));

  return sorted.map((item) => {
    assertFields(item, ['id', 'name', 'status', 'shortDesc', 'iconSvg'], 'ecosystem.apps[' + item.id + ']');
    if (item.palette) {
      validatePalette('ecosystem:' + item.id, item.palette);
    }

    const accent = item.palette ? item.palette.accent : '#A8A69D';
    const iconMarkup = item.iconSvg.replace(/\{\{ACCENT\}\}/g, accent);
    const isCurrent = item.id === currentSlug;
    const isWip = item.status === 'wip';

    const statusBadge = (isCurrent || item.status === 'beta' || item.status === 'archived')
      ? ' <span class="status-badge" data-status="' + escapeHtml(item.status) + '">' + escapeHtml(item.status) + '</span>'
      : '';

    const bodyHtml =
      iconMarkup +
      '<div class="eco-body">' +
        '<div class="eco-name">' + escapeHtml(item.name) + statusBadge + '</div>' +
        '<div class="eco-desc">' + escapeHtml(item.shortDesc) + '</div>' +
      '</div>';

    if (isCurrent) {
      return '<div class="eco-card is-current">' + bodyHtml + '<span class="eco-arrow mono">CURRENT</span></div>';
    }

    const liveUrl = !isWip && typeof item.liveUrl === 'string' && item.liveUrl.trim()
      ? item.liveUrl.trim()
      : null;
    const href = assertSafeUrl(liveUrl || item.repoUrl, 'ecosystem:' + item.id + (liveUrl ? '.liveUrl' : '.repoUrl'));
    const suiteBase = typeof ecoData.suiteUrl === 'string' && ecoData.suiteUrl.trim()
      ? ecoData.suiteUrl.trim().replace(/\/?$/, '/')
      : '';
    const isSameSite = Boolean(liveUrl && suiteBase && href.startsWith(suiteBase));
    const extAttr = isSameSite ? '' : ' target="_blank" rel="noopener noreferrer"';
    const arrowText = isWip ? 'SOON →' : (liveUrl ? 'OPEN →' : 'GITHUB →');
    return '<a class="eco-card" href="' + escapeHtml(href) + '"' + extAttr + '>' +
      bodyHtml +
      '<span class="eco-arrow mono">' + arrowText + '</span>' +
      '</a>';
  }).join('\n');
}

function buildApp(slug) {
  const appDir = path.join(ROOT, 'apps', slug);
  const appJsonPath = path.join(appDir, 'app.json');
  if (!fs.existsSync(appJsonPath)) {
    throw new Error('Missing ' + appJsonPath);
  }

  const app = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  app.version = resolveGithubVersion(app.links && app.links.github, app.version);
  replaceVersionTokens(app, app.version);
  assertFields(app, ['slug', 'name', 'version', 'palette', 'meta', 'links', 'brand', 'nav', 'hero', 'telemetry', 'architecture', 'install', 'ecosystem', 'footer'], slug + '/app.json');
  assertFields(app.meta, ['title', 'description', 'ogTitle', 'ogDescription', 'ogUrl'], slug + '/app.json#meta');
  assertFields(app.links, ['github'], slug + '/app.json#links');
  assertFields(app.brand, ['backLabel', 'iconSvg', 'faviconSvg'], slug + '/app.json#brand');
  assertFields(app.hero, ['kickerAccent', 'kickerRest', 'title', 'subtitle', 'actions'], slug + '/app.json#hero');

  if (app.telemetry.length !== 4) {
    throw new Error(slug + ': telemetry must contain exactly 4 cells');
  }
  if (app.architecture.principles.length !== 3 && app.architecture.principles.length !== 6) {
    throw new Error(slug + ': architecture.principles must contain 3 or 6 items');
  }
  if (app.install.blocks.length < 1 || app.install.blocks.length > 3) {
    throw new Error(slug + ': install.blocks must contain 1 to 3 items');
  }

  const contrastSummary = validatePalette('app:' + slug, app.palette);

  const template = fs.readFileSync(path.join(ROOT, 'template', 'index.template.html'), 'utf8');
  const coreCss = fs.readFileSync(path.join(ROOT, 'design-system', 'core.css'), 'utf8');
  const coreJs = fs.readFileSync(path.join(ROOT, 'design-system', 'core.js'), 'utf8');

  const stageHtml = fs.readFileSync(path.join(appDir, 'stage.html'), 'utf8');
  const stageCss = fs.existsSync(path.join(appDir, 'stage.css'))
    ? fs.readFileSync(path.join(appDir, 'stage.css'), 'utf8')
    : '';
  const stageJs = fs.existsSync(path.join(appDir, 'stage.js'))
    ? fs.readFileSync(path.join(appDir, 'stage.js'), 'utf8')
    : '';

  const archMobile = fs.readFileSync(path.join(appDir, 'arch-mobile.svg'), 'utf8');
  const archDesktop = fs.readFileSync(path.join(appDir, 'arch-desktop.svg'), 'utf8');
  let benchHtml = fs.existsSync(path.join(appDir, 'bench.html'))
    ? fs.readFileSync(path.join(appDir, 'bench.html'), 'utf8')
    : '';

  const ecoPath = app.ecosystemFile
    ? path.resolve(ROOT, app.ecosystemFile)
    : path.join(ROOT, 'data', 'ecosystem.json');
  const ecoData = JSON.parse(fs.readFileSync(ecoPath, 'utf8'));
  for (const ecoApp of (ecoData.apps || [])) {
    if (ecoApp && ecoApp.repoUrl && ecoApp.status !== 'wip') {
      ecoApp.version = resolveGithubVersion(ecoApp.repoUrl, ecoApp.version);
    }
  }

  if (typeof playgroundHtml === 'string') playgroundHtml = playgroundHtml.replace(/\{\{APP_VERSION\}\}/g, escapeHtml(app.version));
  if (typeof benchHtml === 'string') benchHtml = benchHtml.replace(/\{\{APP_VERSION\}\}/g, escapeHtml(app.version));
  const brandIcon = app.brand.iconSvg.replace(/\{\{ACCENT\}\}/g, app.palette.accent);
  const faviconSvg = app.brand.faviconSvg.replace(/\{\{ACCENT\}\}/g, app.palette.accent);
  const faviconDataUri = encodeSvgDataUri(faviconSvg);

  const navHtml = app.nav.map((item) => {
    const href = assertSafeUrl(item.href, slug + '.nav');
    return '<a href="' + escapeHtml(href) + '">' + escapeHtml(item.label) + '</a>';
  }).join('\n');

  const heroActionsHtml = app.hero.actions.map((act) => {
    const href = act.linkKey
      ? assertSafeUrl(app.links[act.linkKey], slug + '.hero.actions.' + act.linkKey)
      : assertSafeUrl(act.href, slug + '.hero.actions');
    const isExt = /^https?:\/\//i.test(href);
    const extAttr = isExt ? ' target="_blank" rel="noopener noreferrer"' : '';
    const cls = act.primary ? 'btn btn-primary' : 'btn';
    return '<a class="' + cls + '" href="' + escapeHtml(href) + '"' + extAttr + '>' + escapeHtml(act.label) + '</a>';
  }).join('\n');

  const telemetryHtml = app.telemetry.map((cell) => {
    assertFields(cell, ['value', 'label'], slug + '.telemetry');
    return '<div class="tele-cell">' +
      '<div class="tele-val">' + escapeHtml(cell.value) + '</div>' +
      '<div class="tele-lbl">' + escapeHtml(cell.label) + '</div>' +
      '</div>';
  }).join('\n');

  const principlesHtml = app.architecture.principles.map((p) => {
    assertFields(p, ['title', 'body'], slug + '.architecture.principles');
    return '<article class="principle-card">' +
      '<h3 class="principle-title">' + escapeHtml(p.title) + '</h3>' +
      '<p class="principle-body">' + renderSegments(p.body, app.links, slug + '.principle') + '</p>' +
      '</article>';
  }).join('\n');

  const shotHtml = app.architecture.shot
    ? '<figure class="shot-frame">' +
        (app.architecture.shot.src
          ? '<img src="' + escapeHtml(app.architecture.shot.src) + '" alt="' + escapeHtml(app.architecture.shot.alt) + '" loading="lazy" />'
          : '<div class="shot-media">' + app.architecture.shot.inlineSvg + '</div>') +
        '<figcaption><span>' + escapeHtml(app.architecture.shot.caption) + '</span><span>' + escapeHtml(app.architecture.shot.meta || '') + '</span></figcaption>' +
      '</figure>'
    : '';

  const installBlocksHtml = app.install.blocks.map((blk, idx) => {
    assertFields(blk, ['title', 'code', 'ariaLabel'], slug + '.install.blocks[' + idx + ']');
    const id = 'code-block-' + idx;
    const isPrimary = blk.primary === true || (idx === 0 && app.install.blocks.length === 3);
    return '<div class="install-col' + (isPrimary ? ' install-col--primary' : '') + '">' +
      '<div class="install-head mono">' +
        '<span class="install-title">' + escapeHtml(blk.title) + '</span>' +
        '<button type="button" class="copy-btn" data-copy="' + id + '" aria-label="' + escapeHtml(blk.ariaLabel) + '">COPY</button>' +
      '</div>' +
      '<pre class="code-block mono" id="' + id + '">' + escapeHtml(blk.code) + '</pre>' +
      '</div>';
  }).join('\n');

  const footerLinksHtml = app.footer.links.map((fl) => {
    const href = assertSafeUrl(app.links[fl.linkKey], slug + '.footer.' + fl.linkKey);
    return '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(fl.label) + '</a>';
  }).join(' · ');

  let out = template;
  const textSlots = {
    '{{PAGE_TITLE}}': escapeHtml(app.meta.title),
    '{{META_DESCRIPTION}}': escapeHtml(app.meta.description),
    '{{OG_TITLE}}': escapeHtml(app.meta.ogTitle),
    '{{OG_DESCRIPTION}}': escapeHtml(app.meta.ogDescription),
    '{{OG_URL}}': escapeHtml(assertSafeUrl(app.meta.ogUrl, slug + '.meta.ogUrl')),
    '{{FAVICON_DATA_URI}}': escapeHtml(faviconDataUri),
    '{{BRAND_BACK_LABEL}}': escapeHtml(app.brand.backLabel),
    '{{APP_NAME}}': escapeHtml(app.name),
    '{{APP_VERSION}}': escapeHtml(app.version),
    '{{GITHUB_URL}}': escapeHtml(assertSafeUrl(app.links.github, slug + '.links.github')),
    '{{HERO_KICKER_ACCENT}}': escapeHtml(app.hero.kickerAccent),
    '{{HERO_KICKER_REST}}': escapeHtml(app.hero.kickerRest),
    '{{HERO_TITLE}}': escapeHtml(app.hero.title),
    '{{TELEMETRY_ARIA}}': escapeHtml(app.telemetryAria || (app.name + ' specifications')),
    '{{ARCH_NUM}}': benchHtml ? '02' : '01',
    '{{INSTALL_NUM}}': benchHtml ? '03' : '02',
    '{{ECO_NUM}}': benchHtml ? '04' : '03',
    '{{ARCH_META}}': escapeHtml(app.architecture.meta),
    '{{INSTALL_META}}': escapeHtml(app.install.meta),
    '{{ECO_META}}': escapeHtml(app.ecosystem.meta || ecoData.suiteName || 'Native macOS toolchain'),
    '{{FOOTER_SUMMARY}}': escapeHtml(app.footer.summary)
  };

  for (const [token, val] of Object.entries(textSlots)) {
    out = out.split(token).join(val);
  }

  const blockSlots = {
    '/* SLOT:CORE_CSS */': coreCss,
    '/* SLOT:THEME_VARS */': renderThemeVars(app.palette),
    '/* SLOT:STAGE_CSS */': stageCss,
    '<!-- SLOT:BRAND_ICON -->': brandIcon,
    '<!-- SLOT:NAV -->': navHtml,
    '<!-- SLOT:HERO_SUB -->': renderSegments(app.hero.subtitle, app.links, slug + '.hero.subtitle'),
    '<!-- SLOT:HERO_ACTIONS -->': heroActionsHtml,
    '<!-- SLOT:STAGE -->': stageHtml,
    '<!-- SLOT:TELEMETRY -->': telemetryHtml,
    '<!-- SLOT:BENCHMARKS -->': benchHtml,
    '<!-- SLOT:ARCH_MOBILE -->': archMobile,
    '<!-- SLOT:ARCH_DESKTOP -->': archDesktop,
    '<!-- SLOT:SHOT_SLOT -->': shotHtml,
    '<!-- SLOT:PRINCIPLES -->': principlesHtml,
    '<!-- SLOT:INSTALL_BLOCKS -->': installBlocksHtml,
    '<!-- SLOT:INSTALL_NOTE -->': renderSegments(app.install.note, app.links, slug + '.install.note'),
    '<!-- SLOT:ECOSYSTEM -->': renderEcosystem(ecoData, app.slug),
    '<!-- SLOT:FOOTER_LINKS -->': footerLinksHtml,
    '/* SLOT:CORE_JS */': coreJs,
    '/* SLOT:STAGE_JS */': stageJs
  };

  for (const [slot, val] of Object.entries(blockSlots)) {
    if (!out.includes(slot)) {
      throw new Error('Template missing slot: ' + slot);
    }
    out = out.replace(slot, () => val);
  }

  const outDir = path.join(ROOT, 'dist', slug);
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'index.html');
  fs.writeFileSync(outPath, out, 'utf8');

  console.log('[OK] Built dist/' + slug + '/index.html (' + (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1) + ' KB)');
  console.log('     WCAG AA: ' + contrastSummary.slice(0, 3).join(' | '));
  console.log('              ' + contrastSummary.slice(3).join(' | '));
}

function runVerification() {
  console.log('\n--- Running automated self-checks ---');
  const leakPatterns = [/bspm/i, /bspc/i, /#2563EB/i];
  const cleanFiles = [
    path.join(ROOT, 'design-system', 'core.css'),
    path.join(ROOT, 'design-system', 'core.js'),
    path.join(ROOT, 'template', 'index.template.html'),
    path.join(ROOT, 'dist', '_starter', 'index.html')
  ];

  for (const file of cleanFiles) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pat of leakPatterns) {
      if (pat.test(content)) {
        throw new Error('Leak detected (' + pat + ') in ' + path.relative(ROOT, file));
      }
    }
  }
  console.log('[PASS] Zero bspm/bspc/#2563EB leaks in design-system/, template/, and dist/_starter/index.html');

  const distDirs = fs.readdirSync(path.join(ROOT, 'dist'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const slug of distDirs) {
    const html = fs.readFileSync(path.join(ROOT, 'dist', slug, 'index.html'), 'utf8');
    if (/SLOT:|{{[A-Z0-9_]+}}/.test(html)) {
      throw new Error('Unreplaced slot or placeholder in dist/' + slug + '/index.html');
    }
    if (!html.includes('class="skip-link mono"')) {
      throw new Error('Missing skip-link in dist/' + slug + '/index.html');
    }
    if (!/<h2[^>]+id="sec-arch-title"/.test(html) || !/<h3 class="principle-title">/.test(html)) {
      throw new Error('Broken heading hierarchy in dist/' + slug + '/index.html');
    }
    const blankLinks = html.match(/<a\b[^>]*target="_blank"[^>]*>/g) || [];
    for (const tag of blankLinks) {
      if (!/rel="noopener noreferrer"/.test(tag)) {
        throw new Error('External link missing rel="noopener noreferrer" in dist/' + slug + '/index.html: ' + tag);
      }
    }
  }
  console.log('[PASS] All dist/*/index.html pass slot, heading hierarchy, skip-link, and rel="noopener noreferrer" checks');
}

const args = process.argv.slice(2);
const verifyOnly = args.includes('--verify');
const targetSlugs = args.filter((a) => !a.startsWith('--'));

if (!verifyOnly) {
  const slugs = targetSlugs.length
    ? targetSlugs
    : fs.readdirSync(path.join(ROOT, 'apps'), { withFileTypes: true })
        .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, 'apps', d.name, 'app.json')))
        .map((d) => d.name)
        .sort();

  for (const slug of slugs) {
    buildApp(slug);
  }
}

runVerification();
