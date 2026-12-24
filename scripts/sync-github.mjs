import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ECO_PATH = path.join(ROOT, 'data', 'ecosystem.json');
const OUT_PATH = path.join(ROOT, 'data', 'github-stats.json');
const NO_BUILD = process.argv.includes('--no-build');
const DISCOVERY_ENABLED = process.env.GITHUB_DISCOVERY !== '0';

const OWNER_RE = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i;
const REPO_RE = /^[a-z0-9._-]+$/i;
const TOPIC_RE = /^[a-z0-9][a-z0-9-]*$/i;
const SLUG_RE = /^[a-z0-9-]+\/[a-z0-9._-]+$/i;

function sanitizeText(val, maxLen) {
  const clean = String(val == null ? '' : val)
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!maxLen || clean.length <= maxLen) return clean;
  return clean.slice(0, Math.max(1, maxLen - 1)).trimEnd() + '…';
}

function validateHttpsUrl(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
  } catch (e) {}
  return '';
}

function parseRepoSlug(url) {
  const m = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(String(url || '').trim());
  if (!m) return null;
  return m[1] + '/' + m[2];
}

function slugifyId(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function detectOwner(eco) {
  const fromEnv = String(process.env.GITHUB_OWNER || '').trim();
  if (OWNER_RE.test(fromEnv)) return fromEnv;

  const fromCfg = String(eco.githubOwner || '').trim();
  if (OWNER_RE.test(fromCfg)) return fromCfg;

  for (const app of eco.apps || []) {
    const slug = parseRepoSlug(app.repoUrl);
    if (slug) return slug.split('/')[0];
  }

  const suiteMatch = /^https:\/\/([a-z0-9-]+)\.github\.io(?:\/|$)/i.exec(String(eco.suiteUrl || '').trim());
  if (suiteMatch && OWNER_RE.test(suiteMatch[1])) return suiteMatch[1];

  return 'murkatimka';
}

function detectTopic(eco) {
  const raw = String(
    process.env.GITHUB_TOPIC ||
    (eco.discovery && eco.discovery.topic) ||
    'instrument'
  ).trim().toLowerCase();
  return TOPIC_RE.test(raw) ? raw : 'instrument';
}

function buildHeaders() {
  const h = {
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'instruments-gallery-sync'
  };
  if (process.env.GITHUB_TOKEN) {
    h.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  }
  return h;
}

let rateLimited = false;

async function fetchJson(url, timeoutMs) {
  if (rateLimited) throw new Error('RATE_LIMITED');
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 10000);
  try {
    const res = await fetch(url, { headers: buildHeaders(), signal: ctrl.signal });
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (res.status === 429 || (res.status === 403 && remaining === '0')) {
      rateLimited = true;
      const err = new Error('RATE_LIMITED (HTTP ' + res.status + ')');
      err.status = res.status;
      throw err;
    }
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOwnerRepos(owner) {
  const collected = [];
  for (let page = 1; page <= 5; page++) {
    const url = 'https://api.github.com/users/' + encodeURIComponent(owner) +
      '/repos?per_page=100&type=owner&sort=pushed&page=' + page;
    const batch = await fetchJson(url, 10000);
    if (!Array.isArray(batch) || batch.length === 0) break;
    collected.push(...batch);
    if (batch.length < 100) break;
  }
  return collected;
}

async function fetchLatestRelease(slug) {
  if (!SLUG_RE.test(slug)) return { releaseTag: '', releaseUrl: '' };
  try {
    const rel = await fetchJson('https://api.github.com/repos/' + slug + '/releases/latest', 8000);
    return {
      releaseTag: sanitizeText(rel && rel.tag_name, 32),
      releaseUrl: validateHttpsUrl(rel && rel.html_url)
    };
  } catch (err) {
    if (err.status === 404) {
      try {
        const tags = await fetchJson('https://api.github.com/repos/' + slug + '/tags?per_page=1', 7000);
        if (Array.isArray(tags) && tags[0] && tags[0].name) {
          return { releaseTag: sanitizeText(tags[0].name, 32), releaseUrl: '' };
        }
      } catch (tagErr) {
        return { releaseTag: '', releaseUrl: '' };
      }
      return { releaseTag: '', releaseUrl: '' };
    }
    return { releaseTag: '', releaseUrl: '' };
  }
}

function inferStatus(topics, releaseTag) {
  if (topics.includes('wip')) return 'wip';
  if (topics.includes('beta')) return 'beta';
  if (topics.includes('active')) return 'active';
  return releaseTag ? 'active' : 'wip';
}

function inferAccent(topics) {
  for (const t of topics) {
    const m = /^accent-([0-9a-f]{6})$/i.exec(t);
    if (m) return { accent: '#' + m[1].toUpperCase() };
  }
  return null;
}

function loadPreviousSnapshot() {
  if (!fs.existsSync(OUT_PATH)) return { repos: {}, discoveredApps: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
    return {
      generatedAt: parsed.generatedAt || null,
      repos: (parsed.repos && typeof parsed.repos === 'object') ? parsed.repos : {},
      discoveredApps: Array.isArray(parsed.discoveredApps) ? parsed.discoveredApps : []
    };
  } catch (e) {
    return { repos: {}, discoveredApps: [] };
  }
}

function maybeBuildHub() {
  if (!NO_BUILD) {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-hub.mjs')], { stdio: 'inherit' });
  }
}

async function main() {
  const eco = JSON.parse(fs.readFileSync(ECO_PATH, 'utf8'));
  const owner = detectOwner(eco);
  const topic = detectTopic(eco);
  const prev = loadPreviousSnapshot();

  const manualApps = Array.isArray(eco.apps) ? eco.apps : [];
  const manualIds = new Set(manualApps.map(function (a) { return String(a.id || '').toLowerCase(); }));
  const manualSlugs = new Map();
  for (const a of manualApps) {
    const slug = parseRepoSlug(a.repoUrl);
    if (slug) manualSlugs.set(slug.toLowerCase(), slug);
  }

  const ownerRepoMap = new Map();
  let listSucceeded = false;

  if (DISCOVERY_ENABLED || manualSlugs.size > 0) {
    try {
      const list = await fetchOwnerRepos(owner);
      listSucceeded = true;
      for (const r of list) {
        if (!r || typeof r.full_name !== 'string' || !SLUG_RE.test(r.full_name)) continue;
        ownerRepoMap.set(r.full_name.toLowerCase(), r);
      }
      console.log('[DISCOVER] Scanned ' + ownerRepoMap.size + ' public repos for @' + owner + ' (topic: "' + topic + '")');
    } catch (err) {
      console.warn('[WARN] Repo listing skipped (' + err.message + '); falling back to snapshot/static data.');
    }
  }

  const reposMap = new Map();
  for (const [k, v] of Object.entries(prev.repos || {})) {
    if (SLUG_RE.test(k) && v && typeof v === 'object') {
      reposMap.set(k, v);
    }
  }

  // 1. Sync configured ecosystem.json repos
  let syncedCount = 0;
  for (const [lowerSlug, canonicalSlug] of manualSlugs.entries()) {
    try {
      let repoObj = ownerRepoMap.get(lowerSlug) || null;
      if (!repoObj && !rateLimited) {
        repoObj = await fetchJson('https://api.github.com/repos/' + canonicalSlug, 8000);
      }
      if (!repoObj) continue;

      const rel = await fetchLatestRelease(canonicalSlug);
      const prevEntry = reposMap.get(canonicalSlug) || {};
      const entry = {
        stars: typeof repoObj.stargazers_count === 'number' ? repoObj.stargazers_count : null,
        openIssues: typeof repoObj.open_issues_count === 'number' ? repoObj.open_issues_count : null,
        pushedAt: sanitizeText(repoObj.pushed_at, 32),
        description: sanitizeText(repoObj.description, 240),
        releaseTag: rel.releaseTag || (prevEntry.releaseTag || ''),
        releaseUrl: rel.releaseUrl || (prevEntry.releaseUrl || '')
      };
      reposMap.set(canonicalSlug, entry);
      syncedCount++;
      console.log('[SYNC]', canonicalSlug, '★' + entry.stars, entry.releaseTag || '—');
    } catch (err) {
      console.warn('[WARN]', canonicalSlug, '->', err.message);
    }
  }

  // 2. Auto-discover new public repos carrying the target topic
  let discoveredApps = prev.discoveredApps;
  if (DISCOVERY_ENABLED && listSucceeded) {
    const nextDiscovered = [];
    const seenDiscoveredIds = new Set(manualIds);
    const pagesRepoName = (owner + '.github.io').toLowerCase();

    for (const [lowerSlug, repoObj] of ownerRepoMap.entries()) {
      if (manualSlugs.has(lowerSlug)) continue;
      if (repoObj.private || repoObj.fork || repoObj.archived || repoObj.disabled) continue;
      if (String(repoObj.name || '').toLowerCase() === pagesRepoName) continue;

      const topics = Array.isArray(repoObj.topics)
        ? repoObj.topics.map(function (t) { return String(t || '').toLowerCase(); })
        : [];
      if (!topics.includes(topic)) continue;
      if (topics.includes('gallery-ignore')) continue;

      const parts = String(repoObj.full_name).split('/');
      if (parts.length !== 2 || !OWNER_RE.test(parts[0]) || !REPO_RE.test(parts[1])) continue;
      const canonicalSlug = parts[0] + '/' + parts[1];

      let id = slugifyId(parts[1]);
      if (!id || !/^[a-z0-9][a-z0-9-_]*$/i.test(id)) continue;
      if (seenDiscoveredIds.has(id)) continue;
      seenDiscoveredIds.add(id);

      const rel = await fetchLatestRelease(canonicalSlug);
      const status = inferStatus(topics, rel.releaseTag);
      const lang = sanitizeText(repoObj.language, 24);
      const safeRepoUrl = 'https://github.com/' + canonicalSlug;
      const safeLiveUrl = validateHttpsUrl(repoObj.homepage);

      reposMap.set(canonicalSlug, {
        stars: typeof repoObj.stargazers_count === 'number' ? repoObj.stargazers_count : null,
        openIssues: typeof repoObj.open_issues_count === 'number' ? repoObj.open_issues_count : null,
        pushedAt: sanitizeText(repoObj.pushed_at, 32),
        description: sanitizeText(repoObj.description, 240),
        releaseTag: rel.releaseTag || '',
        releaseUrl: rel.releaseUrl || ''
      });
      syncedCount++;

      nextDiscovered.push({
        id,
        name: sanitizeText(parts[1], 40),
        status,
        version: rel.releaseTag || (status === 'wip' ? 'spec' : '—'),
        stack: lang ? (lang + ' · GitHub') : 'GitHub',
        shortDesc: sanitizeText(repoObj.description, 150) || 'Open-source utility from GitHub.',
        repoUrl: safeRepoUrl,
        liveUrl: safeLiveUrl,
        palette: inferAccent(topics),
        pushedAt: sanitizeText(repoObj.pushed_at, 32),
        discovered: true
      });
      console.log('[AUTO]', canonicalSlug, 'status=' + status, rel.releaseTag || '—');
    }

    nextDiscovered.sort(function (a, b) {
      const ta = Date.parse(a.pushedAt || '') || 0;
      const tb = Date.parse(b.pushedAt || '') || 0;
      if (tb !== ta) return tb - ta;
      return a.name.localeCompare(b.name);
    });

    discoveredApps = nextDiscovered;
  }

  if (syncedCount === 0 && !listSucceeded && !prev.generatedAt) {
    console.warn('[WARN] GitHub sync unavailable and no previous snapshot found; continuing with static ecosystem.json.');
    maybeBuildHub();
    return;
  }

  const snapshot = {
    generatedAt: (syncedCount > 0 || listSucceeded) ? new Date().toISOString() : prev.generatedAt,
    owner,
    topic,
    repos: Object.fromEntries(reposMap),
    discoveredApps
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  console.log('[OK] Saved data/github-stats.json (' + reposMap.size + ' stats, ' + discoveredApps.length + ' auto-discovered)');

  maybeBuildHub();
}

main().catch(function (err) {
  console.warn('[WARN] sync-github failed safely:', err.message);
  if (!NO_BUILD) {
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-hub.mjs')], { stdio: 'inherit' });
    } catch (buildErr) {
      process.exit(1);
    }
  }
});
