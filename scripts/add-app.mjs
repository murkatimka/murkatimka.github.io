import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolvePalette, contrastRatio, makeDefaultIconSvg } from './lib/palette.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ECO_PATH = path.join(ROOT, 'data', 'ecosystem.json');

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      args._.push(token);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next == null || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

function readEco() {
  return JSON.parse(fs.readFileSync(ECO_PATH, 'utf8'));
}

function saveEco(eco) {
  eco.apps.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  fs.writeFileSync(ECO_PATH, JSON.stringify(eco, null, 2) + '\n', 'utf8');
}

function rebuildHub() {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-hub.mjs')], { stdio: 'inherit' });
}

function printList(eco) {
  const sorted = [...eco.apps].sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  console.log('\nInstruments in data/ecosystem.json (' + sorted.length + '):');
  console.log('------------------------------------------------------------------------');
  sorted.forEach(function (a) {
    const page = fs.existsSync(path.join(ROOT, 'apps', a.id, 'app.json')) ? 'local' : (a.liveUrl ? 'ext' : '—');
    const accent = a.palette ? a.palette.accent : 'mono   ';
    console.log(
      String(a.order || 0).padStart(2, ' ') + ' | ' +
      String(a.id).padEnd(12, ' ') + ' | ' +
      String(a.status).padEnd(6, ' ') + ' | ' +
      String(a.version || '—').padEnd(8, ' ') + ' | ' +
      String(accent).padEnd(7, ' ') + ' | ' +
      'page:' + page.padEnd(5, ' ') + ' | ' +
      a.name
    );
  });
  console.log('------------------------------------------------------------------------\n');
}

function slugify(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function loadIcon(iconArg, fallbackIdx) {
  if (!iconArg) return makeDefaultIconSvg(fallbackIdx);
  const full = path.resolve(ROOT, iconArg);
  if (!fs.existsSync(full)) {
    throw new Error('Icon file not found: ' + full);
  }
  const svg = fs.readFileSync(full, 'utf8').trim();
  if (!/<svg[\s>]/i.test(svg)) {
    throw new Error('Icon file does not contain <svg>: ' + full);
  }
  return svg;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const eco = readEco();

  if (args.help || args.h) {
    console.log([
      'Usage:',
      '  node scripts/add-app.mjs                                  # interactive wizard',
      '  node scripts/add-app.mjs --list                           # list instruments',
      '  node scripts/add-app.mjs --remove <id>                    # remove instrument',
      '  node scripts/add-app.mjs --id foo --name "Foo" [options]  # add or --update',
      '',
      'Options:',
      '  --id <slug>          unique id (lowercase letters, digits, - or _)',
      '  --name <title>       display name',
      '  --stack <text>       one-line stack, e.g. "C17 · AppKit"',
      '  --desc <text>        short card description',
      '  --status <state>     active | beta | wip (default: wip)',
      '  --version <ver>      e.g. v0.1.0 or spec',
      '  --accent <hex>       accent hex color, e.g. #10B981 (auto WCAG AA text)',
      '  --repo <url>         GitHub repository URL',
      '  --live <url>         external landing URL (optional)',
      '  --order <num>        sort order (default: append)',
      '  --icon <file.svg>    path to 512x512 SVG icon (optional)',
      '  --update             update existing entry with same --id'
    ].join('\n'));
    return;
  }

  if (args.list) {
    printList(eco);
    return;
  }

  if (typeof args.remove === 'string' && args.remove.trim()) {
    const targetId = args.remove.trim();
    const before = eco.apps.length;
    eco.apps = eco.apps.filter(function (a) { return a.id !== targetId; });
    if (eco.apps.length === before) {
      console.error('Not found:', targetId);
      process.exit(1);
    }
    saveEco(eco);
    console.log('[REMOVED]', targetId);
    rebuildHub();
    return;
  }

  let data = {
    id: args.id ? slugify(args.id) : '',
    name: typeof args.name === 'string' ? args.name.trim() : '',
    stack: typeof args.stack === 'string' ? args.stack.trim() : '',
    shortDesc: typeof args.desc === 'string' ? args.desc.trim() : '',
    status: typeof args.status === 'string' ? args.status.trim().toLowerCase() : '',
    version: typeof args.version === 'string' ? args.version.trim() : '',
    accent: typeof args.accent === 'string' ? args.accent.trim() : '',
    repoUrl: typeof args.repo === 'string' ? args.repo.trim() : '',
    liveUrl: typeof args.live === 'string' ? args.live.trim() : '',
    order: args.order != null && args.order !== true ? Number(args.order) : null,
    icon: typeof args.icon === 'string' ? args.icon.trim() : ''
  };

  if (!data.id && !args.update) {
    const rl = readline.createInterface({ input, output });
    try {
      console.log('\n=== Add Instrument to Gallery ===');
      data.name = (await rl.question('Name (e.g. Kestrel): ')).trim();
      if (!data.name) throw new Error('Name is required');
      const suggestedId = slugify(data.name);
      const idAns = (await rl.question('ID [' + suggestedId + ']: ')).trim();
      data.id = slugify(idAns || suggestedId);
      const stAns = (await rl.question('Status (active / beta / wip) [wip]: ')).trim().toLowerCase();
      data.status = stAns || 'wip';
      data.stack = (await rl.question('Stack [C17 · AppKit]: ')).trim() || 'C17 · AppKit';
      data.shortDesc = (await rl.question('Short description: ')).trim() || (data.name + ' native utility for macOS.');
      data.version = (await rl.question('Version [' + (data.status === 'wip' ? 'spec' : 'v0.1.0') + ']: ')).trim() || (data.status === 'wip' ? 'spec' : 'v0.1.0');
      data.accent = (await rl.question('Accent hex (empty = monochrome, e.g. #0EA5E9): ')).trim();
      data.repoUrl = (await rl.question('GitHub URL (optional): ')).trim();
      data.liveUrl = (await rl.question('External live URL (optional): ')).trim();
      data.icon = (await rl.question('SVG icon path (empty = auto geometric): ')).trim();
    } finally {
      rl.close();
    }
  }

  if (!data.id) throw new Error('--id is required');
  const existingIdx = eco.apps.findIndex(function (a) { return a.id === data.id; });

  if (existingIdx !== -1 && !args.update) {
    throw new Error('App "' + data.id + '" already exists. Pass --update to edit it.');
  }

  if (existingIdx !== -1 && args.update) {
    const cur = eco.apps[existingIdx];
    const nextPalette = data.accent
      ? resolvePalette({ accent: data.accent })
      : cur.palette;
    eco.apps[existingIdx] = {
      ...cur,
      name: data.name || cur.name,
      stack: data.stack || cur.stack,
      shortDesc: data.shortDesc || cur.shortDesc,
      status: data.status || cur.status,
      version: data.version || cur.version,
      repoUrl: data.repoUrl || cur.repoUrl,
      liveUrl: data.liveUrl || cur.liveUrl,
      order: data.order != null && isFinite(data.order) ? data.order : cur.order,
      palette: nextPalette,
      iconSvg: data.icon ? loadIcon(data.icon, existingIdx) : cur.iconSvg
    };
    saveEco(eco);
    console.log('[UPDATED]', data.id);
    if (nextPalette) {
      console.log('          WCAG AA: ink=' + contrastRatio(nextPalette.accentInk, nextPalette.accent).toFixed(2) + ':1 | graphite=' + contrastRatio(nextPalette.accentTextGraphite, '#17181B').toFixed(2) + ':1 | paper=' + contrastRatio(nextPalette.accentTextPaper, '#F7F7F4').toFixed(2) + ':1');
    }
    rebuildHub();
    return;
  }

  const status = data.status || 'wip';
  if (!['active', 'beta', 'wip'].includes(status)) {
    throw new Error('Invalid status: ' + status + ' (allowed: active, beta, wip)');
  }
  const maxOrder = eco.apps.reduce(function (m, a) { return Math.max(m, a.order || 0); }, 0);
  const palette = data.accent ? resolvePalette({ accent: data.accent }) : null;

  const entry = {
    id: data.id,
    name: data.name || data.id,
    status,
    order: data.order != null && isFinite(data.order) ? data.order : maxOrder + 1,
    version: data.version || (status === 'wip' ? 'spec' : 'v0.1.0'),
    stack: data.stack || 'C17 · AppKit',
    shortDesc: data.shortDesc || ((data.name || data.id) + ' native utility for macOS.'),
    repoUrl: data.repoUrl || '',
    liveUrl: data.liveUrl || '',
    palette,
    iconSvg: loadIcon(data.icon, eco.apps.length)
  };

  eco.apps.push(entry);
  saveEco(eco);
  console.log('[ADDED]', entry.id, '(' + entry.name + ', status=' + entry.status + ', order=' + entry.order + ')');
  if (palette) {
    console.log('        WCAG AA: ink=' + contrastRatio(palette.accentInk, palette.accent).toFixed(2) + ':1 | graphite=' + contrastRatio(palette.accentTextGraphite, '#17181B').toFixed(2) + ':1 | paper=' + contrastRatio(palette.accentTextPaper, '#F7F7F4').toFixed(2) + ':1');
  }
  rebuildHub();
  console.log('Tip: to give "' + entry.id + '" its own landing page, copy apps/_starter/ -> apps/' + entry.id + '/ and edit app.json.');
}

main().catch(function (err) {
  console.error('[ERROR]', err.message);
  process.exit(1);
});
