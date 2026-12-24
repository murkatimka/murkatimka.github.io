export function normalizeHex(hex) {
  const raw = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return '#' + raw.split('').map(function (c) { return c + c; }).join('').toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    return '#' + raw.toUpperCase();
  }
  return null;
}

function hexToRgb(hex) {
  const h = normalizeHex(hex);
  if (!h) throw new Error('Invalid hex color: ' + hex);
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16)
  ];
}

function rgbToHex(rgb) {
  return '#' + rgb.map(function (v) {
    return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  }).join('').toUpperCase();
}

function mixHex(a, b, t) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return rgbToHex([
    ra[0] + (rb[0] - ra[0]) * t,
    ra[1] + (rb[1] - ra[1]) * t,
    ra[2] + (rb[2] - ra[2]) * t
  ]);
}

function relLuminance(hex) {
  const rgb = hexToRgb(hex).map(function (c) {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function contrastRatio(hexA, hexB) {
  const l1 = relLuminance(hexA);
  const l2 = relLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function pickReadable(baseHex, targetHex, bgList, minRatio) {
  let candidate = normalizeHex(baseHex);
  for (let i = 0; i <= 20; i++) {
    const ok = bgList.every(function (bg) { return contrastRatio(candidate, bg) >= minRatio; });
    if (ok) return candidate;
    candidate = mixHex(baseHex, targetHex, (i + 1) * 0.05);
  }
  return normalizeHex(targetHex);
}

export function resolvePalette(palette) {
  if (!palette || !palette.accent) return null;
  const accent = normalizeHex(palette.accent);
  if (!accent) throw new Error('Invalid palette.accent: ' + palette.accent);

  const whiteContrast = contrastRatio(accent, '#FFFFFF');
  const darkContrast = contrastRatio(accent, '#111214');
  const autoInk = whiteContrast >= darkContrast ? '#FFFFFF' : '#111214';

  const accentInk = normalizeHex(palette.accentInk) || autoInk;
  const accentTextGraphite = normalizeHex(palette.accentTextGraphite) ||
    pickReadable(accent, '#FFFFFF', ['#111214', '#17181B'], 4.6);
  const accentTextPaper = normalizeHex(palette.accentTextPaper) ||
    pickReadable(accent, '#111214', ['#F7F7F4', '#FFFFFF'], 4.6);

  return { accent, accentInk, accentTextGraphite, accentTextPaper };
}

export function makeDefaultIconSvg(variantIndex) {
  const idx = Math.abs(variantIndex || 0) % 4;
  let marks = '';
  if (idx === 0) {
    marks = '<rect x="122" y="136" width="124" height="240" fill="#141413"/>' +
      '<rect x="266" y="136" width="124" height="112" fill="{{ACCENT}}"/>' +
      '<rect x="266" y="264" width="124" height="112" fill="none" stroke="#141413" stroke-width="10"/>';
  } else if (idx === 1) {
    marks = '<rect x="118" y="136" width="276" height="58" fill="#141413"/>' +
      '<rect x="118" y="226" width="184" height="58" fill="{{ACCENT}}"/>' +
      '<rect x="320" y="226" width="74" height="58" fill="none" stroke="#141413" stroke-width="10"/>' +
      '<rect x="118" y="316" width="276" height="60" fill="none" stroke="#A8A69D" stroke-width="10" stroke-dasharray="16 12"/>';
  } else if (idx === 2) {
    marks = '<circle cx="256" cy="256" r="118" fill="none" stroke="#141413" stroke-width="14"/>' +
      '<line x1="256" y1="108" x2="256" y2="404" stroke="#A8A69D" stroke-width="8"/>' +
      '<line x1="108" y1="256" x2="404" y2="256" stroke="#A8A69D" stroke-width="8"/>' +
      '<circle cx="256" cy="256" r="34" fill="{{ACCENT}}"/>';
  } else {
    marks = '<rect x="124" y="136" width="84" height="240" fill="none" stroke="#141413" stroke-width="10"/>' +
      '<rect x="224" y="196" width="164" height="120" fill="#141413"/>' +
      '<rect x="308" y="136" width="80" height="44" fill="{{ACCENT}}"/>' +
      '<rect x="224" y="332" width="164" height="44" fill="none" stroke="#A8A69D" stroke-width="10"/>';
  }
  return '<svg class="eco-icon" viewBox="0 0 512 512" aria-hidden="true">' +
    '<rect x="50" y="50" width="412" height="412" rx="92" fill="#F2F1EC" stroke="#D2D0C6" stroke-width="1.5"/>' +
    marks +
    '<circle cx="375" cy="96" r="5" fill="#141413" opacity="0.25"/>' +
    '</svg>';
}
