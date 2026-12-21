import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Script, runInNewContext } from 'node:vm';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildReport, safeJson, STYLES } from '../src/report.js';
import { BADGES, THEMES, normalizeStyle, fontFaces } from '../src/themes.js';
import { mergeSources } from '../src/merge.js';
import { computeStats } from '../src/stats.js';

const timestamp = new Date(2026, 6, 1, 12).getTime();
const range = { since: '2026-01-01', until: '2026-12-31', today: '2026-07-01' };

function fixtureStats() {
  return computeStats(mergeSources({ sessions: [{
    id: 'PRIVATE_ID', startedAt: timestamp, project: '/private/demo', client: 'Codex Desktop',
    tokenSource: 'responses', days: { '2026-07-01': {
      prompts: 2, replies: 1, responses: 1, tokens: { total_tokens: 10000 },
      timestamps: [timestamp, timestamp + 60000],
    } },
  }] }), { ...range, hideProjects: true });
}

test('report is a single offline document with exact CSP hashes and embedded safe data', () => {
  const stats = fixtureStats();
  const html = buildReport(stats);
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /font-src data:/);
  assert.match(csp, /img-src data: blob:/);
  assert.match(csp, /connect-src 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  for (const source of [css, script]) {
    const hash = createHash('sha256').update(source).digest('base64');
    assert.ok(csp.includes("'sha256-" + hash + "'"));
  }
  assert.doesNotThrow(() => new Script(script));
  assert.doesNotMatch(html, /<script\s+src=|<link\s+[^>]*href=|<img\s+[^>]*src=/i);
  assert.doesNotMatch(html, /PRIVATE_ID|\/private\/demo/);
  assert.match(html, /Project A/);
  for (const id of ['intro', 'started', 'glance', 'tokens', 'rhythm', 'streak',
    'favorites', 'projects', 'deep-work', 'manners', 'footprint', 'personality', 'coverage', 'outro'])
    assert.match(html, new RegExp('id="' + id + '"'));
  for (const source of ['both', 'codex', 'chatgpt']) assert.match(html, new RegExp('data-source="' + source + '"'));
});

test('user-controlled strings cannot terminate the embedded script', () => {
  const attack = '</script><img src=x onerror=alert(1)>';
  assert.equal(JSON.parse(safeJson({ value: attack })).value, attack);
  const stats = fixtureStats();
  stats.projects[0].name = attack;
  const html = buildReport(stats);
  assert.equal((html.match(/<\/script>/g) ?? []).length, 1);
  assert.doesNotMatch(html, /<img src=x/);
});

test('five revised themes, ten badges and open-license fonts are embedded', () => {
  assert.deepEqual(STYLES, ['precision', 'terminal', 'blueprint', 'zine', 'phosphor']);
  assert.equal(Object.keys(BADGES).length, 10);
  assert.equal(normalizeStyle('risograph-zine'), 'zine');
  assert.throws(() => normalizeStyle('unknown'), /Unknown style/);
  assert.throws(() => normalizeStyle('archive'), /Unknown style/);
  const fonts = fontFaces();
  assert.equal((fonts.match(/@font-face/g) ?? []).length, 9);
  assert.equal((fonts.match(/src: url\(data:font\/woff2;base64,/g) ?? []).length, 9);
  assert.match(fonts, /SIL OPEN FONT LICENSE/i);
  const html = buildReport(fixtureStats(), { style: 'phosphor' });
  assert.match(html, /const REPORT_STYLE = "phosphor"/);
  for (const theme of STYLES) assert.match(html, new RegExp('\\[data-theme="' + theme + '"\\]'));
  assert.match(html, /id="share-canvas" width="1080" height="1350"/);
  assert.match(html, /scroll-snap-type: y mandatory/);
  assert.match(html, /scroll-snap-stop: always/);
  assert.match(html, /min-height: 100svh/);
  assert.match(html, /id="story-next"/);
  assert.match(html, /\.motion-enabled \.reveal/);
  assert.match(html, /prefers-reduced-motion: reduce/);
  assert.match(html, /id="glance-hero"/);
  assert.match(html, /id="rhythm-hero"/);
  assert.match(html, /id="calendar"/);
  for (const id of ['cost', 'chai', 'limits', 'habits', 'comparisons', 'birthday-month', 'outro-title'])
    assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /class="repo-link"/);
  assert.doesNotMatch(html, /cdn\.tailwindcss\.com|fonts\.googleapis\.com\/css/);
});

test('scroll reveals replay and chart effects play once, with exact final count and reduced-motion support', async () => {
  const script = await fs.readFile(new URL('../src/motion-client.js', import.meta.url), 'utf8');
  const observers = [];
  const frames = [];
  let reduce = false;
  const classes = () => {
    const values = new Set();
    return { toggle: (name, on) => on ? values.add(name) : values.delete(name), add: (...names) => names.forEach(name => values.add(name)), contains: name => values.has(name) };
  };
  const item = (data = {}) => ({ dataset: data, classList: classes(), closest: () => null, isConnected: true });
  const heading = item();
  const counter = item({ countTo: '3.8B' });
  counter.textContent = '3.8B';
  const graph = item();
  const inner = { ...item(), children: [heading, counter, graph] };
  const root = { classList: classes() };
  class Observer {
    constructor(callback) { this.callback = callback; this.items = new Set(); observers.push(this); }
    observe(node) { this.items.add(node); }
    unobserve(node) { this.items.delete(node); }
    disconnect() { this.items.clear(); }
    enter(node) { if (this.items.has(node)) this.callback([{ target: node, isIntersecting: true }], this); }
  }
  const context = {
    window: { IntersectionObserver: Observer, matchMedia: () => ({ matches: reduce }),
      requestAnimationFrame: callback => frames.push(callback) },
    document: { documentElement: root, querySelectorAll: selector => selector === '.chapter .inner' ? [inner] : [counter, graph] },
  };
  runInNewContext(script + '\nrefreshMotion();', context);
  const [reveal, effect] = observers;
  assert.equal(root.classList.contains('motion-enabled'), true);
  assert.equal(heading.classList.contains('reveal'), true);
  assert.equal(counter.classList.contains('delay-1'), true);
  reveal.enter(heading);
  assert.equal(heading.classList.contains('in'), true);
  reveal.callback([{ target: heading, isIntersecting: false }]);
  assert.equal(heading.classList.contains('in'), false);
  reveal.enter(heading);
  assert.equal(heading.classList.contains('in'), true);
  effect.enter(graph);
  assert.equal(graph.classList.contains('grown'), true);
  effect.enter(counter);
  assert.equal(counter.textContent, '0.0B');
  frames.shift()(0);
  frames.shift()(625);
  assert.notEqual(counter.textContent, '3.8B');
  frames.shift()(1250);
  assert.equal(counter.textContent, '3.8B');
  assert.equal(effect.items.has(counter), false);
  effect.enter(counter);
  assert.equal(frames.length, 0);
  reduce = true;
  runInNewContext('refreshMotion()', context);
  assert.equal(observers.length, 2);
});

test('share-card drawing uses a six-metric allowlist and never paints private project values', async () => {
  const script = await fs.readFile(new URL('../src/share-client.js', import.meta.url), 'utf8');
  const stats = fixtureStats();
  stats.projects = [{ name: 'SECRET_PROJECT_NAME', count: 100 }];
  stats.conversationTitle = 'SECRET_CONVERSATION_TITLE';
  const painted = [];
  const noop = () => {};
  const ctx = {
    fillText: text => painted.push(text),
    measureText: text => ({ width: text.length * 12 }),
    clearRect: noop, fillRect: noop, strokeRect: noop, beginPath: noop,
    moveTo: noop, lineTo: noop, stroke: noop, save: noop, restore: noop,
    translate: noop, rotate: noop, ellipse: noop, drawImage: noop,
  };
  const context = {
    stats, BADGES, THEMES, ctx,
    number: n => String(n), compact: n => String(n), duration: ms => ms + ' ms',
  };
  const data = runInNewContext(script + '\ncardModel(stats);', context);
  assert.equal(data.metrics.length, 6);
  assert.match(JSON.stringify(data), /measured/);
  assert.doesNotMatch(JSON.stringify(data), /SECRET/);
  for (const id of STYLES) runInNewContext(`drawCard(ctx, cardModel(stats), THEMES["${id}"], "${id}", {}, "", null);`, context);
  assert.ok(painted.includes('npx wrappedcodex'));
  assert.doesNotMatch(painted.join(' '), /SECRET/);
  stats.source = 'chatgpt';
  const chat = runInNewContext('cardModel(stats)', context);
  assert.match(JSON.stringify(chat), /estimated/);
  assert.doesNotMatch(JSON.stringify(chat), /measured|Codex/);
});

test('theme picker honors explicit style, persists selection and updates all five buttons', async () => {
  const script = await fs.readFile(new URL('../src/share-client.js', import.meta.url), 'utf8');
  const buttons = [];
  const storage = new Map([['wrappedcodex-style', 'terminal']]);
  const makeElement = tag => ({
    tag, dataset: {}, attributes: {}, children: [], handlers: {},
    setAttribute(key, value) { this.attributes[key] = value; },
    addEventListener(key, handler) { this.handlers[key] = handler; },
    append(...children) { this.children.push(...children); },
  });
  const context = {
    THEMES, BADGES, REPORT_STYLE: 'blueprint',
    document: { body: { dataset: {} }, querySelectorAll: () => buttons },
    element: makeElement,
    byId: () => ({ append: button => buttons.push(button) }),
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  };
  runInNewContext(script + '\ninitThemePicker();', context);
  assert.equal(buttons.length, 5);
  assert.equal(context.document.body.dataset.theme, 'blueprint');
  for (const id of STYLES) {
    const button = buttons.find(b => b.dataset.themePick === id);
    button.handlers.click();
    assert.equal(context.document.body.dataset.theme, id);
    assert.equal(storage.get('wrappedcodex-style'), id);
    assert.equal(button.attributes['aria-pressed'], 'true');
    assert.equal(buttons.filter(b => b.attributes['aria-pressed'] === 'true').length, 1);
  }
});

test('report controls redraw the preview and request a local PNG download', async () => {
  const stats = computeStats(mergeSources({ sessions: [{
    id: 'codex', startedAt: timestamp, days: { '2026-07-01': {
      prompts: 3, replies: 2, responses: 2, tokens: { total_tokens: 1200 },
      apiCostUsd: 100, apiPricedTokens: 1200, apiCacheSavedUsd: 12, rateLimitSamples: 3,
      limitHits: { ['a'.repeat(64)]: 300 },
      timestamps: [timestamp, timestamp + 60000],
    } },
  }] }, { conversations: [{
    id: 'chat', startedAt: timestamp, days: { '2026-07-01': {
      prompts: 2, replies: 2, responses: 2, estimatedInputTokens: 30, estimatedOutputTokens: 50,
      apiCostUsd: .1, apiPricedTokens: 80,
      timestamps: [timestamp, timestamp + 120000],
    } },
  }] }), range);
  const html = buildReport(stats, { style: 'precision' });
  const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const nodes = new Map();
  const downloads = [];
  const painted = [];
  const windowHandlers = {};
  let scrollTop = 0;
  const noop = () => {};
  const context2d = {
    fillText: text => painted.push(text), measureText: text => ({ width: text.length * 12 }),
    clearRect: noop, fillRect: noop, strokeRect: noop, beginPath: noop,
    moveTo: noop, lineTo: noop, stroke: noop, save: noop, restore: noop,
    translate: noop, rotate: noop, ellipse: noop, drawImage: noop, arc: noop, clip: noop,
  };
  let requestedType;
  function makeElement(tag) {
    return {
      tag, dataset: {}, attributes: {}, children: [], handlers: {}, value: '',
      setAttribute(key, value) { this.attributes[key] = String(value); },
      addEventListener(key, handler) { this.handlers[key] = handler; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      click() { if (this.download) downloads.push(this.download); },
      remove: noop,
      getContext: () => context2d,
      toBlob(callback, type) { requestedType = type; callback({ type }); },
    };
  }
  for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) nodes.set(id, makeElement('div'));
  const chapters = [...html.matchAll(/<(?:section|div) id="([^"]+)" class="chapter[^"]*"/g)].map(([, id]) => {
    const page = nodes.get(id);
    page.id = id;
    page.closest = () => page.hidden ? page : null;
    return page;
  });
  for (const page of chapters) {
    const visibleIndex = () => chapters.filter(item => !item.hidden).indexOf(page);
    page.getBoundingClientRect = () => ({ top: visibleIndex() * 900 - scrollTop, bottom: (visibleIndex() + 1) * 900 - scrollTop });
    page.scrollIntoView = () => { scrollTop = visibleIndex() * 900; windowHandlers.scroll(); };
  }
  const sourceButtons = ['both', 'codex', 'chatgpt'].map(source => ({ ...makeElement('button'), dataset: { source } }));
  const doc = {
    body: makeElement('body'), fonts: { load: () => Promise.resolve([]) },
    getElementById: id => nodes.get(id), createElement: makeElement,
    createElementNS: (_, tag) => makeElement(tag),
    querySelectorAll: selector => selector === '[data-source]' ? sourceButtons :
      selector === 'main .chapter' ? chapters : nodes.get('theme-picker').children,
  };
  const vm = {
    document: doc, localStorage: { getItem: () => null, setItem: noop },
    Image: class { set src(value) { this.url = value; this.onload(); } },
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL: noop },
    createImageBitmap: async () => ({ width: 32, height: 32, close: noop }),
    window: { innerHeight: 900, requestAnimationFrame: fn => setImmediate(fn),
      addEventListener: (event, fn) => { windowHandlers[event] = fn; } },
    setTimeout: fn => fn(),
  };
  runInNewContext(code, vm);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  const canvas = nodes.get('share-canvas');
  assert.match(canvas.attributes['aria-label'], /Codex & GPT/);
  assert.equal(nodes.get('download-card').disabled, false);
  assert.equal(nodes.get('cost').hidden, false);
  assert.equal(nodes.get('chai').hidden, false);
  assert.equal(nodes.get('limits').hidden, false);
  assert.match(nodes.get('cost-hero').children[0].textContent, /^\$/);
  assert.match(nodes.get('chai-note').textContent, /INR/);
  assert.match(nodes.get('water-title').textContent, /litres of water/);
  assert.equal(nodes.get('chai-rain').children.length, 14);
  const birthdayMonth = nodes.get('birthday-month');
  const birthdayDay = nodes.get('birthday-day');
  birthdayMonth.value = '07';
  birthdayMonth.handlers.change();
  birthdayDay.value = '01';
  birthdayDay.handlers.change();
  assert.match(nodes.get('birthday-result').textContent, /birthday with AI/);
  assert.equal(nodes.get('story-prev').disabled, true);
  assert.match(nodes.get('story-position').textContent, /^1 \/ /);
  nodes.get('story-next').handlers.click();
  await settle();
  assert.match(nodes.get('story-position').textContent, /^2 \/ /);
  nodes.get('story-prev').handlers.click();
  await settle();
  assert.match(nodes.get('story-position').textContent, /^1 \/ /);
  sourceButtons[2].handlers.click();
  await settle();
  assert.match(canvas.attributes['aria-label'], /ChatGPT/);
  assert.equal(nodes.get('projects').hidden, true);
  assert.equal(nodes.get('limits').hidden, true);
  assert.equal(nodes.get('cost').hidden, false);
  const theme = nodes.get('theme-picker').children.find(button => button.dataset.themePick === 'phosphor');
  theme.handlers.click();
  await settle();
  assert.equal(doc.body.dataset.theme, 'phosphor');
  const footer = nodes.get('hide-footer');
  assert.ok(painted.includes('npx wrappedcodex'));
  painted.length = 0;
  footer.checked = true;
  footer.handlers.change();
  await settle();
  assert.ok(painted.length > 0);
  assert.doesNotMatch(painted.join(' '), /github\.com|npx wrappedcodex/);
  const name = nodes.get('share-name');
  name.value = 'Sample name';
  name.handlers.input();
  await settle();
  assert.ok(painted.includes('Sample name'));
  await runInNewContext('choosePhoto({ type: "image/png", size: 100 })', vm);
  assert.equal(nodes.get('remove-photo').hidden, false);
  nodes.get('remove-photo').handlers.click();
  await settle();
  assert.equal(nodes.get('remove-photo').hidden, true);
  nodes.get('download-card').handlers.click();
  assert.equal(requestedType, 'image/png');
  assert.deepEqual(downloads, ['wrappedcodex-chatgpt-phosphor.png']);
  assert.equal(nodes.get('card-status').textContent, 'PNG download started.');
});

test('CLI generates a private self-contained report with --out and --no-open', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wrapped-report-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const codex = path.join(dir, 'codex');
  const sessions = path.join(codex, 'sessions');
  await fs.mkdir(sessions, { recursive: true });
  const file = path.join(sessions, 'rollout-test.jsonl');
  const date = new Date(timestamp).toISOString();
  const events = [
    { timestamp: date, type: 'session_meta', payload: { id: 'SECRET_ID', cwd: 'C:/SECRET_PATH', timestamp: date } },
    { timestamp: date, type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'SECRET_PROMPT please' }] } },
    { timestamp: date, type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'SECRET_REPLY' }] } },
    { timestamp: date, type: 'token_usage_record', payload: { response_id: 'SECRET_RESPONSE', usage: { total_tokens: 100 } } },
  ];
  await fs.writeFile(file, events.map(event => JSON.stringify(event)).join('\n'));
  const output = path.join(dir, 'wrapped.html');
  const args = ['bin/cli.js', '--codex-dir', codex, '--year', '2026', '--hide-projects', '--no-archive', '--no-open', '--style', 'zine', '--out'];
  const result = spawnSync(process.execPath, [...args, output], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const html = await fs.readFile(output, 'utf8');
  assert.doesNotMatch(html, /SECRET_/);
  assert.match(html, /Report|Wrapped/);
  assert.match(html, /const REPORT_STYLE = "zine"/);
  const forbidden = spawnSync(process.execPath, [...args, path.join(codex, 'wrapped.html')], { encoding: 'utf8' });
  assert.equal(forbidden.status, 1);
});
