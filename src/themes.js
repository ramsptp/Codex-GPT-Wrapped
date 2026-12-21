import fs from 'node:fs';

const readJson = file => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
export const THEMES = readJson('./themes.json');
export const STYLES = Object.keys(THEMES);
export const BADGES = readJson('./badges.json');

export function normalizeStyle(value) {
  if (value == null) return null;
  const aliases = { 'risograph-zine': 'zine', risograph: 'zine' };
  const style = Object.hasOwn(aliases, value) ? aliases[value] : value;
  if (!Object.hasOwn(THEMES, style)) throw new Error('Unknown style. Choose ' + STYLES.join(', ') + '.');
  return style;
}

export function fontFaces() {
  const manifest = readJson('./fonts/manifest.json');
  return manifest.map(({ family, weight, file, license }) => {
    const bytes = fs.readFileSync(new URL('./fonts/' + file, import.meta.url)).toString('base64');
    const terms = fs.readFileSync(new URL('./fonts/' + license, import.meta.url), 'utf8')
      .replaceAll('*/', '* /').replaceAll('<', '&lt;');
    return `/* ${terms} */\n@font-face { font-family: "${family}"; font-weight: ${weight}; font-style: normal; font-display: swap; src: url(data:font/woff2;base64,${bytes}) format("woff2"); }`;
  }).join('\n');
}

export function themeCss() {
  return Object.entries(THEMES).map(([id, t]) => {
    const vars = {
      paper: t.paper, panel: t.panel, 'surface-alt': t.surfaceAlt, ink: t.ink, muted: t.muted,
      line: t.line, accent: t.primary, 'accent-ink': t.onPrimary, secondary: t.accent, soft: t.soft,
      chart: t.accent, 'display-font': '"' + t.display + '", system-ui, sans-serif',
      'sub-font': '"' + (t.sub ?? t.display) + '", system-ui, sans-serif',
      font: '"' + t.body + '", system-ui, sans-serif', 'mono-font': '"' + t.mono + '", monospace',
    };
    const fields = Object.entries(vars).map(([key, value]) => '  --' + key + ': ' + value + ';').join('\n');
    const root = id === 'precision' ? ':root, ' : '';
    return root + '[data-theme="' + id + '"] {\n  color-scheme: ' + (t.dark ? 'dark' : 'light') + ';\n' + fields +
      '\n}\n[data-theme-pick="' + id + '"] .swatch { background: linear-gradient(135deg, ' + t.paper + ' 50%, ' + t.accent + ' 50%); }';
  }).join('\n');
}
