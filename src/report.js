import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { THEMES, BADGES, STYLES, normalizeStyle, fontFaces, themeCss } from './themes.js';

const TEMPLATE = new URL('./template.html', import.meta.url);
const SCRIPT = new URL('./report-client.js', import.meta.url);
const SHARE_SCRIPT = new URL('./share-client.js', import.meta.url);
const MOTION_SCRIPT = new URL('./motion-client.js', import.meta.url);
const CSS = new URL('./report.css', import.meta.url);

export const REPO_URL = 'https://github.com/ramsptp/Codex-GPT-Wrapped';
export { STYLES };

export function safeJson(data) {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, char =>
    '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
}

function hash(content) {
  return "'sha256-" + createHash('sha256').update(content, 'utf8').digest('base64') + "'";
}

export function buildReport(stats, { style = null } = {}) {
  const template = fs.readFileSync(TEMPLATE, 'utf8').replaceAll('\r\n', '\n');
  const css = [fontFaces(), themeCss(), fs.readFileSync(CSS, 'utf8')].join('\n').replaceAll('\r\n', '\n');
  const client = fs.readFileSync(SCRIPT, 'utf8').replaceAll('\r\n', '\n');
  const share = fs.readFileSync(SHARE_SCRIPT, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
  const motion = fs.readFileSync(MOTION_SCRIPT, 'utf8').replaceAll('\r\n', '\n');
  const script = [
    'const REPORT = ' + safeJson(stats) + ';',
    'const THEMES = ' + safeJson(THEMES) + ';',
    'const BADGES = ' + safeJson(BADGES) + ';',
    'const REPORT_STYLE = ' + safeJson(normalizeStyle(style)) + ';',
    share,
    motion,
    client,
  ].join('\n');
  const policy = [
    "default-src 'none'", "base-uri 'none'", "form-action 'none'", "connect-src 'none'",
    "font-src data:", "img-src data: blob:", "style-src " + hash(css), "script-src " + hash(script),
  ].join('; ');
  return template.replace('<!-- CSP -->', () => '<meta http-equiv="Content-Security-Policy" content="' + policy + '">')
    .replace('/* CSS */', () => css).replace('/* SCRIPT */', () => script);
}
