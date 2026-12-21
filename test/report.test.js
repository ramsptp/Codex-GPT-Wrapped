import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildReport, safeJson } from '../src/report.js';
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
  const args = ['bin/cli.js', '--codex-dir', codex, '--year', '2026', '--hide-projects', '--no-archive', '--no-open', '--out'];
  const result = spawnSync(process.execPath, [...args, output], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const html = await fs.readFile(output, 'utf8');
  assert.doesNotMatch(html, /SECRET_/);
  assert.match(html, /Report|Wrapped/);
  const forbidden = spawnSync(process.execPath, [...args, path.join(codex, 'wrapped.html')], { encoding: 'utf8' });
  assert.equal(forbidden.status, 1);
});
