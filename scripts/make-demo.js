#!/usr/bin/env node
/**
 * Build a demo report from made-up history, and screenshot its slides for the README.
 *
 *   node scripts/make-demo.js            writes docs/demo/report.html
 *   node scripts/make-demo.js --shots    also writes docs/images/slide-*.png (needs Chrome or Edge)
 *
 * Everything here is fictional: no real sessions, prompts or projects.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const YEAR = 2026;

// Seeded random numbers, so the demo is the same every run.
let seed = 2026;
const rand = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = (xs) => xs[Math.floor(rand() * xs.length)];
const weighted = (pairs) => {
  let r = rand() * pairs.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of pairs) if ((r -= w) <= 0) return v;
  return pairs[0][0];
};

const PROJECTS = ['/work/orbit-api', '/work/pixel-garden', '/work/ledger-lite', '/work/trail-notes', '/work/sandbox'];
const CODEX_MODELS = [['gpt-6.2-sol', 6], ['gpt-6.1-sol', 3], ['gpt-6.2-astra', 1.2], ['gpt-5.6-terra', 1]];
const CHAT_MODELS = [['gpt-6.2-sol', 5], ['gpt-6-luna', 2], ['gpt-6.2-astra', 1]];
const TOOLS = [['shell', 9], ['apply_patch', 5], ['web_search', 1], ['view_image', 0.4]];
const ACTIVITY = { shell: 'CommandExecution', apply_patch: 'FileChange', web_search: 'WebSearch', view_image: 'ImageView' };
const PROMPTS = [
  'please add tests for the parser', 'thanks, now refactor the router', 'go on', 'can you fix the failing build please',
  'it still does not work', 'explain this error', 'make the cards responsive', 'ship it', 'rename this module please',
  'why is this slow', 'continue', 'add dark mode thanks', 'write the migration', 'clean up the CSS please',
];
const REPLY = 'Done. I updated the module, ran the tests and everything passes now. Here is a short summary of the change.';
// Night-owl hours, so the demo lands on The Night Shift like the README cards.
const HOURS = [[22, 5], [23, 6], [0, 5], [1, 3], [2, 1.5], [21, 3], [20, 2], [10, 1.5], [14, 1.5], [16, 1.2], [18, 1]];

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'wrappedgpt-demo-'));
const codexDir = path.join(work, '.codex');
const chatDir = path.join(work, 'chatgpt');
fs.mkdirSync(chatDir, { recursive: true });

// Active days: busier in the second half of the year, with a few long streaks.
const days = [];
for (let d = new Date(Date.UTC(YEAR, 0, 3)); d.getUTCFullYear() === YEAR && d < new Date(Date.UTC(YEAR, 11, 19)); d.setUTCDate(d.getUTCDate() + 1)) {
  const month = d.getUTCMonth();
  const chance = 0.25 + month * 0.04 + ((month === 9 || month === 10) ? 0.25 : 0);
  if (rand() < chance) days.push(new Date(d));
}

let sessionCount = 0, resp = 0, call = 0, turnId = 0;
const iso = (ms) => new Date(ms).toISOString();
const rec = (ms, type, payload) => JSON.stringify({ timestamp: iso(ms), type, payload });

for (const day of days) {
  for (let s = 0, n = weighted([[1, 5], [2, 3], [3, 1]]); s < n; s++) {
    const id = `demo-${++sessionCount}`;
    const hour = weighted(HOURS);
    let t = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, int(0, 50));
    const project = weighted(PROJECTS.map((p, i) => [p, 5 - i]));
    const model = weighted(CODEX_MODELS);
    const lines = [rec(t, 'session_meta', { id, timestamp: iso(t), cwd: project, originator: rand() < 0.6 ? 'Codex Desktop' : 'codex_cli_rs' })];
    for (let k = 0, turns = int(2, 14); k < turns; k++) {
      const turn = `turn-${++turnId}`;
      lines.push(rec(t, 'turn_context', { model, effort: weighted([['medium', 5], ['high', 3], ['low', 1]]) }));
      lines.push(rec(t, 'response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: pick(PROMPTS) }] }));
      for (let c = 0, calls = int(1, 6); c < calls; c++) {
        const name = weighted(TOOLS);
        t += int(4, 40) * 1000;
        lines.push(rec(t, 'response_item', { type: 'function_call', name, call_id: `call-${++call}` }));
        lines.push(rec(t, 'event_msg', { type: 'item_completed', item: { id: `item-${call}`, type: ACTIVITY[name] } }));
      }
      const input = int(9000, 60000);
      lines.push(rec(t, 'token_usage_record', { response_id: `resp-${++resp}`, model,
        usage: { input_tokens: input, cached_input_tokens: Math.round(input * 0.7), output_tokens: int(400, 4000), reasoning_output_tokens: int(100, 1500) } }));
      lines.push(rec(t, 'response_item', { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: REPLY }] }));
      const duration = int(20, 600) * 1000;
      lines.push(rec(t, 'event_msg', { type: 'task_complete', turn_id: turn, duration_ms: duration }));
      if (rand() < 0.03) lines.push(rec(t, 'event_msg', { type: 'turn_aborted' }));
      t += duration + int(1, 12) * 60000;
    }
    // Now and then a long night runs into the 5-hour limit, and twice a year the weekly one.
    const usedFive = rand() < 0.07 ? 100 : int(20, 90);
    const usedWeek = sessionCount % 97 === 0 ? 100 : int(10, 80);
    lines.push(rec(t, 'event_msg', { type: 'token_count', rate_limits: {
      limit_id: 'codex',
      primary: { used_percent: usedFive, window_minutes: 300, resets_at: Math.floor(t / 1000) + 3600 },
      secondary: { used_percent: usedWeek, window_minutes: 10080, resets_at: Math.floor(t / 1000 / 604800) * 604800 + 604800 },
    } }));
    const dir = path.join(codexDir, 'sessions', String(day.getUTCFullYear()), String(day.getUTCMonth() + 1).padStart(2, '0'), String(day.getUTCDate()).padStart(2, '0'));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `rollout-${iso(day).slice(0, 10)}-${id}.jsonl`), lines.join('\n') + '\n');
  }
}

// ChatGPT: shorter conversations, mostly daytime.
const conversations = [];
for (const day of days.concat(days.filter(() => rand() < 0.5))) {
  if (rand() < 0.3) continue;
  const start = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), weighted([[9, 2], [12, 3], [15, 2], [19, 2], [23, 2]]), int(0, 59)) / 1000;
  const mapping = { root: { id: 'root', parent: null, children: [], message: null } };
  let parent = 'root', time = start;
  const model = weighted(CHAT_MODELS);
  for (let k = 0, n = int(2, 10); k < n; k++) {
    for (const role of ['user', 'assistant']) {
      const id = `m${conversations.length}-${k}-${role}`;
      mapping[id] = { id, parent, children: [], message: { id, author: { role }, create_time: time,
        content: { content_type: 'text', parts: [role === 'user' ? pick(PROMPTS) : REPLY.repeat(int(4, 16))] },
        metadata: role === 'assistant' ? { model_slug: model } : {} } };
      mapping[parent].children.push(id);
      parent = id;
      time += int(20, 240);
    }
  }
  conversations.push({ id: `conv-${conversations.length}`, title: 'Demo chat', create_time: start, update_time: time, current_node: parent, mapping });
}
fs.writeFileSync(path.join(chatDir, 'conversations.json'), JSON.stringify(conversations));

const outDir = path.join(ROOT, 'docs', 'demo');
fs.mkdirSync(outDir, { recursive: true });
const report = path.join(outDir, 'report.html');
execFileSync(process.execPath, [path.join(ROOT, 'bin', 'cli.js'), '--year', String(YEAR), '--codex-dir', codexDir,
  '--chatgpt', chatDir, '--no-archive', '--no-open', '--hide-projects', '--out', report], { stdio: 'inherit', env: { ...process.env, TZ: 'UTC' } });
fs.rmSync(work, { recursive: true, force: true });
console.log(`\nDemo: ${sessionCount} Codex sessions and ${conversations.length} ChatGPT chats over ${days.length} days -> ${path.relative(ROOT, report)}`);

if (process.argv.includes('--shots')) {
  const browsers = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium',
  ];
  const browser = browsers.find((b) => fs.existsSync(b));
  if (!browser) {
    console.error('No Chrome or Edge found; skipping screenshots.');
    process.exit(0);
  }
  const images = path.join(ROOT, 'docs', 'images');
  fs.mkdirSync(images, { recursive: true });
  const url = pathToFileURL(report).href;
  // [file, section id, theme]
  const shots = [
    ['slide-intro.png', 'intro', 'precision'],
    ['slide-chai.png', 'chai', 'terminal'],
    ['slide-rhythm.png', 'rhythm', 'terminal'],
    ['slide-calendar.png', 'calendar', 'precision'],
    ['slide-limits.png', 'limits', 'blueprint'],
    ['slide-cost.png', 'cost', 'zine'],
    ['slide-habits.png', 'habits', 'phosphor'],
    ['slide-personality.png', 'personality', 'zine'],
  ];
  for (const [file, id, theme] of shots) {
    const out = path.join(images, file);
    execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      '--window-size=1440,900', '--virtual-time-budget=5000', `--screenshot=${out}`, `${url}#shot=${id}&style=${theme}`], { stdio: 'ignore' });
    console.log('wrote', path.relative(ROOT, out));
  }
}
