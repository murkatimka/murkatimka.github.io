import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePalette, makeDefaultIconSvg } from './lib/palette.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ALLOWED_STATUSES = new Set(['active', 'beta', 'wip']);

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clipText(str, max) {
  const s = String(str || '').trim();
  if (s.length <= max) return s;
  return s.slice(0, Math.max(1, max - 1)).trimEnd() + '…';
}

function sanitizeHref(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  if (s.startsWith('./') && !s.includes('..') && !/[\s\u0000-\u001F]/.test(s)) {
    return s;
  }
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
  } catch (e) {}
  return '';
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

function parseGithubRepo(url) {
  const m = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(String(url || '').trim());
  if (!m) return null;
  return {
    owner: m[1],
    repo: m[2],
    slug: m[1] + '/' + m[2],
    releasesUrl: 'https://github.com/' + m[1] + '/' + m[2] + '/releases'
  };
}

function normalizeCardIcon(svg, accent) {
  let s = String(svg || '').trim().split('{{ACCENT}}').join(accent);
  if (!/<svg[\s>]/i.test(s)) {
    throw new Error('Invalid iconSvg markup (missing <svg> root)');
  }
  s = s.replace(/<svg\b([^>]*)>/i, function (_, attrs) {
    let clean = attrs.replace(/\sclass\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
    if (!/\saria-hidden\s*=/i.test(clean)) clean += ' aria-hidden="true"';
    return '<svg class="hub-card-icon"' + clean + '>';
  });
  return s;
}

function extractSvgInner(svg, accent) {
  return String(svg || '')
    .trim()
    .split('{{ACCENT}}').join(accent)
    .replace(/^<svg[\s\S]*?>/i, '')
    .replace(/<\/svg>\s*$/i, '');
}

function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, function () { return String.fromCharCode(92) + 'u003c'; })
    .replace(/\u2028/g, function () { return String.fromCharCode(92) + 'u2028'; })
    .replace(/\u2029/g, function () { return String.fromCharCode(92) + 'u2029'; });
}

function loadStatsSeed() {
  const seedPath = path.join(ROOT, 'data', 'github-stats.json');
  if (!fs.existsSync(seedPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  } catch (e) {
    console.warn('[WARN] Could not parse data/github-stats.json:', e.message);
    return null;
  }
}

function validateEcosystem(eco) {
  if (!eco || !Array.isArray(eco.apps) || eco.apps.length === 0) {
    throw new Error('data/ecosystem.json must contain a non-empty "apps" array');
  }
  const seen = new Set();
  return eco.apps.map(function (raw, i) {
    const id = String(raw.id || '').trim();
    if (!/^[a-z0-9][a-z0-9-_]*$/i.test(id)) {
      throw new Error('App #' + (i + 1) + ' has invalid id: ' + JSON.stringify(raw.id));
    }
    if (seen.has(id.toLowerCase())) {
      throw new Error('Duplicate app id in data/ecosystem.json: ' + id);
    }
    seen.add(id.toLowerCase());

    const status = String(raw.status || 'wip').toLowerCase();
    if (!ALLOWED_STATUSES.has(status)) {
      throw new Error('App "' + id + '" has invalid status "' + status + '" (allowed: active, beta, wip)');
    }

    const palette = raw.palette ? resolvePalette(raw.palette) : null;
    if (!raw.iconSvg) {
      throw new Error('App "' + id + '" is missing iconSvg');
    }

    return {
      ...raw,
      id,
      name: String(raw.name || id),
      status,
      order: typeof raw.order === 'number' ? raw.order : (i + 1),
      repoUrl: sanitizeHref(raw.repoUrl || ''),
      liveUrl: sanitizeHref(raw.liveUrl || ''),
      palette,
      source: 'curated'
    };
  }).sort(function (a, b) {
    return (a.order || 0) - (b.order || 0);
  });
}

function mergeDiscovered(curatedApps, seed) {
  const list = (seed && Array.isArray(seed.discoveredApps)) ? seed.discoveredApps : [];
  if (!list.length) return curatedApps;

  const seenIds = new Set(curatedApps.map(function (a) { return a.id.toLowerCase(); }));
  const seenSlugs = new Set();
  curatedApps.forEach(function (a) {
    const info = parseGithubRepo(a.repoUrl);
    if (info) seenSlugs.add(info.slug.toLowerCase());
  });

  const maxOrder = curatedApps.reduce(function (m, a) { return Math.max(m, a.order || 0); }, 0);
  const extras = [];

  list.forEach(function (raw, idx) {
    if (!raw || typeof raw !== 'object') return;
    const id = String(raw.id || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-_]*$/i.test(id) || seenIds.has(id)) return;

    const repoUrl = sanitizeHref(raw.repoUrl || '');
    const info = parseGithubRepo(repoUrl);
    if (!info || seenSlugs.has(info.slug.toLowerCase())) return;

    const status = ALLOWED_STATUSES.has(String(raw.status || '').toLowerCase())
      ? String(raw.status).toLowerCase()
      : 'wip';

    let palette = null;
    if (raw.palette && raw.palette.accent) {
      try { palette = resolvePalette(raw.palette); } catch (e) { palette = null; }
    }

    seenIds.add(id);
    seenSlugs.add(info.slug.toLowerCase());

    extras.push({
      id,
      name: String(raw.name || info.repo),
      status,
      order: maxOrder + idx + 1,
      version: String(raw.version || (status === 'wip' ? 'spec' : '—')),
      stack: String(raw.stack || 'GitHub'),
      shortDesc: String(raw.shortDesc || 'Open-source utility from GitHub.'),
      repoUrl,
      liveUrl: sanitizeHref(raw.liveUrl || ''),
      palette,
      iconSvg: makeDefaultIconSvg(curatedApps.length + extras.length),
      source: 'auto'
    });
  });

  return curatedApps.concat(extras);
}

function renderOgSvg(apps) {
  const frameX = 32;
  const frameY = 32;
  const frameW = 1136;
  const frameH = 566;
  const topH = 44;
  const bodyY = frameY + topH;
  const bodyH = frameH - topH;

  const n = apps.length;
  let rows = [];

  if (n <= 3) {
    rows = [apps.slice(0, n)];
  } else if (n === 4) {
    rows = [apps.slice(0, 2), apps.slice(2, 4)];
  } else if (n === 5) {
    rows = [apps.slice(0, 3), apps.slice(3, 5)];
  } else if (n === 6) {
    rows = [apps.slice(0, 3), apps.slice(3, 6)];
  } else {
    rows = [apps.slice(0, 3), [apps[3], apps[4], { __more: true, count: n - 5 }]];
  }

  const rowH = bodyH / rows.length;
  const iconSize = rows.length === 1 ? 96 : (n === 4 ? 72 : 64);
  const compact = rows.length === 2;
  let markup = '';
  let globalIdx = 0;

  rows.forEach(function (rowItems, rIdx) {
    const ry = bodyY + rIdx * rowH;
    if (rIdx > 0) {
      markup += '<line x1="' + frameX + '" y1="' + ry.toFixed(1) + '" x2="' + (frameX + frameW) + '" y2="' + ry.toFixed(1) + '" stroke="#27292E" stroke-width="1"/>';
    }
    const cellW = frameW / rowItems.length;
    const padX = cellW > 420 ? 36 : 28;
    const nameMax = cellW > 420 ? 28 : 19;
    const stackMax = cellW > 420 ? 48 : 34;

    rowItems.forEach(function (item, cIdx) {
      const cx = frameX + cIdx * cellW;
      if (cIdx > 0) {
        markup += '<line x1="' + cx.toFixed(1) + '" y1="' + ry.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + (ry + rowH).toFixed(1) + '" stroke="#27292E" stroke-width="1"/>';
      }
      const x = cx + padX;
      if (item.__more) {
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 38) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="13" fill="#8B8D94" letter-spacing="1">CATALOG</text>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 128) + '" font-family="-apple-system,Helvetica Neue,Arial,sans-serif" font-size="44" font-weight="600" fill="#EEEDE8">+' + item.count + '</text>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 162) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="13" fill="#8B8D94">MORE INSTRUMENTS</text>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + rowH - 26) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="12" fill="#8B8D94">' + n + ' TOTAL IN SUITE</text>';
        return;
      }

      globalIdx++;
      const idxLabel = String(globalIdx).padStart(2, '0');
      const accent = item.palette ? item.palette.accent : '#A8A69D';
      const innerIcon = extractSvgInner(item.iconSvg, accent);

      if (compact) {
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 36) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="12" fill="#8B8D94" letter-spacing="1">' + idxLabel + ' // ' + escapeHtml(item.status.toUpperCase()) + '</text>';
        markup += '<svg x="' + x.toFixed(1) + '" y="' + (ry + 58) + '" width="' + iconSize + '" height="' + iconSize + '" viewBox="0 0 512 512">' + innerIcon + '</svg>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 58 + iconSize + 40) + '" font-family="-apple-system,Helvetica Neue,Arial,sans-serif" font-size="26" font-weight="600" fill="#EEEDE8">' + escapeHtml(clipText(item.name, nameMax)) + '</text>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 58 + iconSize + 66) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="13" fill="#8B8D94">' + escapeHtml(clipText(item.stack || '', stackMax)) + '</text>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + rowH - 24) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="12" fill="#8B8D94">' + escapeHtml(item.version || '') + '</text>';
      } else {
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 46) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="14" fill="#8B8D94" letter-spacing="1">' + idxLabel + ' // ' + escapeHtml(item.status.toUpperCase()) + '</text>';
        markup += '<svg x="' + x.toFixed(1) + '" y="' + (ry + 84) + '" width="' + iconSize + '" height="' + iconSize + '" viewBox="0 0 512 512">' + innerIcon + '</svg>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 236) + '" font-family="-apple-system,Helvetica Neue,Arial,sans-serif" font-size="32" font-weight="600" fill="#EEEDE8">' + escapeHtml(clipText(item.name, nameMax)) + '</text>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + 270) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="15" fill="#8B8D94">' + escapeHtml(clipText(item.stack || '', stackMax)) + '</text>';
        markup += '<text x="' + x.toFixed(1) + '" y="' + (ry + rowH - 36) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="13" fill="#8B8D94">' + escapeHtml(item.version || '') + '</text>';
      }
    });
  });

  return {
    layout: rows.length + 'x' + rows.map(function (r) { return r.length; }).join('+'),
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">' +
      '<rect width="1200" height="630" fill="#111214"/>' +
      '<rect x="' + frameX + '" y="' + frameY + '" width="' + frameW + '" height="' + frameH + '" fill="#17181B" stroke="#3A3D45" stroke-width="1"/>' +
      '<rect x="' + frameX + '" y="' + frameY + '" width="' + frameW + '" height="' + topH + '" fill="#1D1F23"/>' +
      '<line x1="' + frameX + '" y1="' + bodyY + '" x2="' + (frameX + frameW) + '" y2="' + bodyY + '" stroke="#27292E" stroke-width="1"/>' +
      '<text x="' + (frameX + 20) + '" y="' + (frameY + 27) + '" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="14" font-weight="600" fill="#EEEDE8">INSTRUMENTS</text>' +
      '<text x="' + (frameX + frameW - 20) + '" y="' + (frameY + 27) + '" text-anchor="end" font-family="ui-monospace,SF Mono,Menlo,monospace" font-size="13" fill="#8B8D94" letter-spacing="1">NATIVE MACOS INSTRUMENTS</text>' +
      markup +
      '</svg>\n'
  };
}

function buildHub() {
  const eco = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ecosystem.json'), 'utf8'));
  const seed = loadStatsSeed();
  const curatedApps = validateEcosystem(eco);
  const apps = mergeDiscovered(curatedApps, seed);
  const autoCount = apps.length - curatedApps.length;

  const template = fs.readFileSync(path.join(ROOT, 'template', 'hub.template.html'), 'utf8');
  const coreCss = fs.readFileSync(path.join(ROOT, 'design-system', 'core.css'), 'utf8');
  const coreJs = fs.readFileSync(path.join(ROOT, 'design-system', 'core.js'), 'utf8');

  const activeOnlyCount = apps.filter(function (a) { return a.status === 'active'; }).length;
  const betaCount = apps.filter(function (a) { return a.status === 'beta'; }).length;
  const activeCount = activeOnlyCount + betaCount;
  const wipCount = apps.filter(function (a) { return a.status === 'wip'; }).length;

  const telemetryHtml = [
    { val: String(apps.length), lbl: 'Instruments in family' },
    { val: String(activeCount) + ' / ' + String(wipCount), lbl: 'Active · In development' },
    { val: 'C17', lbl: 'Native core + AppKit' },
    { val: '0', lbl: 'External dependencies' }
  ].map(function (c) {
    return '<div class="tele-cell"><div class="tele-val">' + escapeHtml(c.val) + '</div><div class="tele-lbl">' + escapeHtml(c.lbl) + '</div></div>';
  }).join('\n');

  const filterDefs = [
    { key: 'all', label: 'ALL', count: apps.length, active: true },
    { key: 'active', label: 'ACTIVE', count: activeCount, active: false }
  ];
  if (betaCount > 0) {
    filterDefs.push({ key: 'beta', label: 'BETA', count: betaCount, active: false });
  }
  filterDefs.push({ key: 'wip', label: 'WIP', count: wipCount, active: false });

  const filterTabsHtml = filterDefs.map(function (f) {
    return '<button type="button" class="filter-btn' + (f.active ? ' active' : '') + '" data-filter="' + f.key + '" aria-pressed="' + (f.active ? 'true' : 'false') + '">' +
      f.label + '<span class="filter-count">' + f.count + '</span></button>';
  }).join('\n');

  const accentRules = [];
  const cardsHtml = apps.map(function (item, idx) {
    const id = escapeHtml(item.id);
    const isWip = item.status === 'wip';
    const accent = item.palette ? item.palette.accent : '#A8A69D';
    const accentInk = item.palette ? item.palette.accentInk : '#FFFFFF';

    if (item.palette) {
      accentRules.push('[data-theme="graphite"] .hub-card[data-card-id="' + id + '"] { --card-accent: ' + item.palette.accent + '; --card-accent-ink: ' + accentInk + '; --card-accent-text: ' + item.palette.accentTextGraphite + '; }');
      accentRules.push('[data-theme="paper"] .hub-card[data-card-id="' + id + '"] { --card-accent: ' + item.palette.accent + '; --card-accent-ink: ' + accentInk + '; --card-accent-text: ' + item.palette.accentTextPaper + '; }');
      accentRules.push('[data-theme="graphite"] .hub-inspector[data-active-id="' + id + '"] { --bay-accent: ' + item.palette.accent + '; --bay-accent-ink: ' + accentInk + '; --bay-accent-text: ' + item.palette.accentTextGraphite + '; }');
      accentRules.push('[data-theme="paper"] .hub-inspector[data-active-id="' + id + '"] { --bay-accent: ' + item.palette.accent + '; --bay-accent-ink: ' + accentInk + '; --bay-accent-text: ' + item.palette.accentTextPaper + '; }');
    } else {
      accentRules.push('.hub-card[data-card-id="' + id + '"] { --card-accent: var(--line-strong); --card-accent-ink: var(--bg); --card-accent-text: var(--muted); }');
      accentRules.push('.hub-inspector[data-active-id="' + id + '"] { --bay-accent: var(--line-strong); --bay-accent-ink: var(--bg); --bay-accent-text: var(--muted); }');
    }

    const iconMarkup = normalizeCardIcon(item.iconSvg, accent);
    const hasLocalDist = fs.existsSync(path.join(ROOT, 'apps', item.id, 'app.json'));
    const rawPageHref = isWip
      ? ''
      : (hasLocalDist ? ('./' + item.id + '/index.html') : (item.liveUrl || item.repoUrl || ''));
    const pageHref = sanitizeHref(rawPageHref);
    const pageIsExternal = /^https:\/\//i.test(pageHref);
    const pageExtAttrs = pageIsExternal ? ' target="_blank" rel="noopener noreferrer"' : '';

    const repoInfo = parseGithubRepo(item.repoUrl);
    const cardClass = isWip ? 'hub-card is-wip' : 'hub-card';
    const idxStr = String(idx + 1).padStart(2, '0');
    const verText = item.version || (isWip ? 'spec' : '—');

    const dataAttrs = [
      'data-card-id="' + id + '"',
      'data-source="' + escapeHtml(item.source || 'curated') + '"',
      'data-status="' + escapeHtml(item.status) + '"',
      'data-idx="' + idxStr + '"',
      'data-name="' + escapeHtml(item.name) + '"',
      'data-stack="' + escapeHtml(item.stack || '') + '"',
      'data-base-desc="' + escapeHtml(item.shortDesc || '') + '"',
      'data-version="' + escapeHtml(verText) + '"',
      'data-page-href="' + escapeHtml(pageHref) + '"',
      'data-page-ext="' + (pageIsExternal ? '1' : '0') + '"',
      'data-repo-url="' + escapeHtml(item.repoUrl || '') + '"',
      'data-releases-url="' + escapeHtml(repoInfo ? repoInfo.releasesUrl : '') + '"',
      repoInfo ? ('data-repo-slug="' + escapeHtml(repoInfo.slug) + '"') : ''
    ].filter(Boolean).join(' ');

    const drawerHtml = repoInfo
      ? (
        '<div class="hub-drawer" aria-hidden="true">' +
          '<div class="hub-drawer-inner">' +
            '<div class="hub-drawer-clip">' +
              '<div class="hub-telemetry-bar">' +
                '<span class="hub-sync-tag"><span class="hub-sync-dot" data-gh-dot></span><span data-gh-sync-label>STATIC</span></span>' +
                '<span class="hub-repo-tag">' + escapeHtml(repoInfo.slug) + '</span>' +
              '</div>' +
              '<div class="hub-stats-grid">' +
                '<div class="hub-stat"><span class="hub-stat-k">STARS</span><span class="hub-stat-v" data-gh-stars>—</span></div>' +
                '<div class="hub-stat"><span class="hub-stat-k">LATEST</span><span class="hub-stat-v" data-gh-release>' + escapeHtml(verText) + '</span></div>' +
                '<div class="hub-stat"><span class="hub-stat-k">UPDATED</span><span class="hub-stat-v" data-gh-updated>—</span></div>' +
                '<div class="hub-stat"><span class="hub-stat-k">ISSUES</span><span class="hub-stat-v" data-gh-issues>—</span></div>' +
              '</div>' +
              '<p class="hub-gh-note" data-gh-desc hidden></p>' +
              '<div class="hub-drawer-actions">' +
                (pageHref ? '<a class="hub-act-btn hub-act-primary" href="' + escapeHtml(pageHref) + '"' + pageExtAttrs + '>Open page →</a>' : '') +
                '<a class="hub-act-btn" href="' + escapeHtml(item.repoUrl) + '" target="_blank" rel="noopener noreferrer">GitHub ↗</a>' +
                '<a class="hub-act-btn" href="' + escapeHtml(repoInfo.releasesUrl) + '" target="_blank" rel="noopener noreferrer" data-gh-release-link>Releases ↗</a>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      )
      : (
        '<div class="hub-drawer" aria-hidden="true">' +
          '<div class="hub-drawer-inner">' +
            '<div class="hub-drawer-clip">' +
              '<div class="hub-telemetry-bar">' +
                '<span class="hub-sync-tag"><span class="hub-sync-dot"></span><span>ROADMAP</span></span>' +
                '<span class="hub-repo-tag">no public repo yet</span>' +
              '</div>' +
              '<div class="hub-stats-grid">' +
                '<div class="hub-stat"><span class="hub-stat-k">STAGE</span><span class="hub-stat-v">' + escapeHtml(item.status.toUpperCase()) + '</span></div>' +
                '<div class="hub-stat"><span class="hub-stat-k">TARGET</span><span class="hub-stat-v">macOS · C17</span></div>' +
              '</div>' +
              (item.repoUrl ? (
                '<div class="hub-drawer-actions">' +
                  '<a class="hub-act-btn" href="' + escapeHtml(item.repoUrl) + '" target="_blank" rel="noopener noreferrer">GitHub Profile ↗</a>' +
                '</div>'
              ) : '') +
            '</div>' +
          '</div>' +
        '</div>'
      );

    const footRightHtml = isWip
      ? '<span class="hub-toggle-hint" aria-hidden="true"></span><span class="hub-open hub-open-muted">IN DEV</span>'
      : '<span class="hub-toggle-hint" aria-hidden="true"></span><a class="hub-open hub-open-link" href="' + escapeHtml(pageHref) + '"' + pageExtAttrs + '>OPEN →</a>';

    return '<article class="' + cardClass + '" ' + dataAttrs + ' tabindex="0" aria-expanded="false">' +
      '<span class="hub-card-rail" aria-hidden="true"></span>' +
      '<div class="hub-card-top">' +
        '<span class="hub-index">' + idxStr + '</span>' +
        '<div class="hub-top-right">' +
          '<span class="hub-star-pill" data-gh-star-pill hidden>★ <span data-gh-stars-mini>—</span></span>' +
          '<span class="status-badge" data-status="' + escapeHtml(item.status) + '">' + escapeHtml(item.status) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="hub-card-body-wrap">' +
        '<div class="hub-card-head">' +
          iconMarkup +
          '<div class="hub-card-titles">' +
            '<h3 class="hub-card-title">' + escapeHtml(item.name) + '</h3>' +
            '<div class="hub-card-stack">' + escapeHtml(item.stack || '') + '</div>' +
          '</div>' +
        '</div>' +
        '<p class="hub-card-desc">' + escapeHtml(item.shortDesc || '') + '</p>' +
        drawerHtml +
      '</div>' +
      '<div class="hub-card-foot">' +
        '<span class="hub-foot-ver" data-gh-ver-foot>' + escapeHtml(verText) + '</span>' +
        '<div class="hub-foot-right">' + footRightHtml + '</div>' +
      '</div>' +
      '</article>';
  }).join('\n');

  const safeClientSeed = seed ? {
    generatedAt: seed.generatedAt || null,
    repos: seed.repos || {}
  } : null;

  const seedTag = safeClientSeed
    ? '<script id="github-stats-seed">window.__GITHUB_STATS__ = ' + safeJsonForScript(safeClientSeed) + ';</script>'
    : '';

  const faviconSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect x="50" y="50" width="412" height="412" rx="92" fill="#F2F1EC" stroke="#D2D0C6" stroke-width="1.5"/><rect x="114" y="126" width="84" height="260" fill="#141413"/><rect x="214" y="126" width="84" height="260" fill="none" stroke="#141413" stroke-width="10"/><rect x="314" y="126" width="84" height="260" fill="none" stroke="#A8A69D" stroke-width="10" stroke-dasharray="18 14"/></svg>';

  const firstRepo = (apps.find(function (a) { return a.repoUrl; }) || {}).repoUrl || 'https://github.com/murkatimka';
  const profileUrl = sanitizeHref(firstRepo.replace(/^(https:\/\/github\.com\/[^/]+).*$/, '$1')) || 'https://github.com/murkatimka';

  let out = template;
  const textSlots = {
    '{{PAGE_TITLE}}': 'Instruments — Native macOS Toolchain',
    '{{META_DESCRIPTION}}': 'Catalog of native macOS utilities in pure C17 and AppKit. Zero external dependencies, keyboard-driven design.',
    '{{OG_TITLE}}': 'Instruments — Native macOS Toolchain',
    '{{OG_DESCRIPTION}}': 'Monochrome instrument catalog for native macOS tools built on public Apple frameworks.',
    '{{OG_URL}}': escapeHtml(eco.suiteUrl || 'https://murkatimka.github.io/'),
    '{{OG_IMAGE}}': escapeHtml((eco.suiteUrl || 'https://murkatimka.github.io/') + 'og-hub.svg'),
    '{{FAVICON_DATA_URI}}': escapeHtml(encodeSvgDataUri(faviconSvg)),
    '{{GITHUB_PROFILE_URL}}': escapeHtml(profileUrl)
  };
  for (const [token, val] of Object.entries(textSlots)) {
    out = out.split(token).join(val);
  }

  const blockSlots = {
    '/* SLOT:CORE_CSS */': coreCss,
    '/* SLOT:HUB_CARD_ACCENTS */': accentRules.join('\n'),
    '<!-- SLOT:HUB_TELEMETRY -->': telemetryHtml,
    '<!-- SLOT:HUB_FILTER_TABS -->': filterTabsHtml,
    '<!-- SLOT:HUB_CARDS -->': cardsHtml,
    '<!-- SLOT:GITHUB_STATS_SEED -->': seedTag,
    '/* SLOT:CORE_JS */': coreJs
  };
  for (const [slot, val] of Object.entries(blockSlots)) {
    if (!out.includes(slot)) throw new Error('Hub template missing slot: ' + slot);
    out = out.replace(slot, function () { return val; });
  }

  if (/SLOT:|{{[A-Z0-9_]+}}/.test(out)) {
    throw new Error('Unreplaced slot or placeholder in dist/index.html');
  }

  const og = renderOgSvg(apps);
  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'dist', 'index.html'), out, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'dist', 'og-hub.svg'), og.svg, 'utf8');

  console.log('[OK] Built dist/index.html (' + (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1) + ' KB, ' + curatedApps.length + ' curated + ' + autoCount + ' auto = ' + apps.length + ' total)');
  console.log('[OK] Built dist/og-hub.svg (1200x630, grid ' + og.layout + ')');
}

buildHub();
