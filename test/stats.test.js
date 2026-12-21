import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { activeTime, dayKey, mergeSources } from '../src/merge.js';
import { computeStats, longestStreak } from '../src/stats.js';
import { readArchive, writeArchive } from '../src/archive.js';
import { resolveRange } from '../src/cli.js';
import { countWords } from '../src/words.js';

const minute = 60000;
const dec1 = new Date(2026, 11, 1, 12).getTime();
const dec2 = new Date(2026, 11, 2, 12).getTime();
const dec3 = new Date(2026, 11, 3, 12).getTime();
const range = { since: '2026-12-01', until: '2026-12-31', today: '2026-12-03' };
const day = (ms, prompts = 1, tokens = 10) => ({
  prompts, replies: 1, responses: 1, words: countWords('please thanks'), hours: Array.from({ length: 24 }, (_, i) => i === 12 ? prompts : 0),
  timestamps: [ms, ms + 10 * minute], tokens: { total_tokens: tokens, input_tokens: tokens - 2, output_tokens: 2 },
  tools: { exec: 1 }, models: { 'gpt-test': tokens },
});
const codex = (id, days, overrides = {}) => ({
  id, startedAt: dec1, project: 'C:/Users/SECRET_PARENT/demo', client: 'Codex Desktop', tokenSource: 'responses',
  days, ...overrides,
});
const chat = {
  id: 'chat-secret-id', startedAt: dec1, tokenSource: 'estimated', days: {
    [dayKey(dec2)]: { prompts: 2, replies: 2, responses: 2, estimatedInputTokens: 30, estimatedOutputTokens: 40,
      regenerations: 1, timestamps: [dec2, dec2 + 20 * minute], hours: Array.from({ length: 24 }, (_, i) => i === 12 ? 2 : 0),
      models: { 'gpt-4o': 40 } },
  },
};

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wrappedstats-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

test('combines products on the same day and separates internal review and agent work', () => {
  const merged = mergeSources({ sessions: [
    codex('human', { [dayKey(dec1)]: day(dec1), [dayKey(dec2)]: day(dec2) }),
    codex('agent', { [dayKey(dec2)]: day(dec2, 0, 4) }, { subagent: true }),
    codex('review', { [dayKey(dec3)]: day(dec3, 0, 1000) }, { subagent: true, internalReview: true }),
  ] }, { conversations: [chat] });
  const stats = computeStats(merged, { ...range, hideProjects: true });
  assert.equal(stats.totals.measuredTokens, 24);
  assert.equal(stats.totals.estimatedTokens, 70);
  assert.equal(stats.totals.internalReviewTokens, 1000);
  assert.equal(stats.totals.sessions, 1);
  assert.equal(stats.totals.agents, 1);
  assert.equal(stats.totals.internalReviews, 1);
  assert.equal(stats.totals.conversations, 1);
  assert.equal(stats.daysActive, 2);
  assert.equal(stats.bothDays, 1);
  assert.equal(stats.totals.activeMs, 40 * minute);
  assert.equal(stats.favoriteHour, 12);
  assert.equal(stats.longestStreak.days, 2);
  assert.equal(stats.projects[0].name, 'Project A');
  assert.equal(stats.sources.codex.totals.measuredTokens, 24);
  assert.equal(stats.sources.chatgpt.totals.estimatedTokens, 70);
  assert.equal(stats.first.codex, '2026-12-01');
  assert.equal(stats.totals.regenerations, 1);
  assert.equal(stats.footprint.water.length, 2);
  assert.doesNotMatch(JSON.stringify(stats), /SECRET_PARENT|chat-secret-id/);
});

test('active time skips idle breaks and midnight gaps are split across dates', () => {
  assert.equal(activeTime([dec1, dec1 + 30 * minute, dec1 + 61 * minute]), 30 * minute);
  const start = new Date(2026, 11, 1, 23, 50).getTime();
  const end = new Date(2026, 11, 2, 0, 10).getTime();
  const merged = mergeSources({ sessions: [codex('late', {
    [dayKey(start)]: { ...day(start), timestamps: [start] },
    [dayKey(end)]: { ...day(end), timestamps: [end] },
  })] });
  assert.equal(merged.sessions[0].days[dayKey(start)].activeMs, 10 * minute);
  assert.equal(merged.sessions[0].days[dayKey(end)].activeMs, 10 * minute);
  assert.deepEqual(longestStreak(['2024-02-28', '2024-02-29', '2024-03-01']), { days: 3, end: '2024-03-01' });
});

test('counts-only archive retains missing dates and replaces overlapping days per session', async t => {
  const dir = await fixture(t);
  const file = path.join(dir, 'archive.json');
  const first = mergeSources({ sessions: [
    codex('SECRET_SESSION', { [dayKey(dec1)]: day(dec1), [dayKey(dec2)]: day(dec2) }),
    codex('SECRET_SECOND', { [dayKey(dec2)]: day(dec2, 1, 30) }),
  ] }, { conversations: [chat] });
  writeArchive(file, first);
  assert.doesNotMatch(await fs.readFile(file, 'utf8'), /SECRET|demo|chat-secret-id|conversation|timestamps/);
  const archive = readArchive(file);
  assert.equal(archive.sessions.length, 2);
  const merged = mergeSources({ sessions: [codex('SECRET_SESSION', { [dayKey(dec2)]: day(dec2, 1, 20) })] }, {}, archive);
  const stats = computeStats(merged, { ...range, words: false, hideProjects: true });
  assert.equal(stats.totals.measuredTokens, 60);
  assert.equal(stats.totals.sessions, 2);
  assert.equal(stats.coverage.archivedDays, 2);
  assert.equal(stats.words, null);
  assert.equal(stats.totals.conversations, 0);
  assert.equal(stats.projects.length, 1);
  assert.doesNotMatch(JSON.stringify(stats), /SECRET|demo/);
});

test('range validation rejects impossible dates and stats include all-time start', () => {
  assert.ok(resolveRange({ since: '2026-02-30' }).error);
  assert.ok(resolveRange({ year: 'bad' }).error);
  const merged = mergeSources({ sessions: [codex('a', { [dayKey(dec2)]: day(dec2) })] });
  const stats = computeStats(merged, { ...range, since: '2026-12-02', until: '2026-12-02' });
  assert.equal(stats.first.codex, '2026-12-01');
  assert.equal(stats.daysActive, 1);
});

test('CLI emits aggregate-only JSON with both datasets and supports date and privacy flags', async t => {
  const dir = await fixture(t);
  const sessions = path.join(dir, 'sessions');
  await fs.mkdir(sessions);
  const timestamp = new Date(dec1).toISOString();
  const records = [
    { timestamp, type: 'session_meta', payload: { id: 'SECRET_ID', cwd: 'C:/SECRET_PATH', timestamp } },
    { timestamp, type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'please SECRET_PROMPT' }] } },
    { timestamp, type: 'token_usage_record', payload: { response_id: 'SECRET_RESPONSE', usage: { input_tokens: 10, output_tokens: 3 } } },
  ];
  await fs.writeFile(path.join(sessions, 'rollout-example.jsonl'), records.map(r => JSON.stringify(r)).join('\n'));
  const file = path.join(dir, 'conversations.json');
  await fs.writeFile(file, JSON.stringify([{ id: 'chat', title: 'SECRET_TITLE', current_node: 'node',
    mapping: { node: { parent: null, message: { author: { role: 'user' }, create_time: dec1 / 1000,
      content: { parts: ['SECRET_MESSAGE'] } } } } }]));
  const result = spawnSync(process.execPath, ['bin/cli.js', '--codex-dir', dir, '--chatgpt', file,
    '--year', '2026', '--hide-projects', '--no-words', '--no-archive', '--json'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /SECRET/);
  const stats = JSON.parse(result.stdout);
  assert.equal(stats.totals.sessions, 1);
  assert.equal(stats.totals.conversations, 1);
  assert.equal(stats.totals.measuredTokens, 13);
  assert.equal(stats.words, null);
});

test('terminal rankings honor privacy flags and distinguish measured and estimated tokens', async () => {
  const { formatSummary } = await import('../src/summary.js');
  const merged = mergeSources({ sessions: [codex('human', { [dayKey(dec1)]: day(dec1) })] }, { conversations: [chat] });
  const stats = computeStats(merged, { ...range, hideProjects: true, words: false });
  const text = formatSummary(stats);
  assert.match(text, /Project A/);
  assert.match(text, /10 measured/);
  assert.match(text, /70 estimated/);
  assert.match(text, /December 2026/);
  assert.doesNotMatch(text, /demo|SECRET|please|\x1b/);
  assert.match(formatSummary(stats, true), /\x1b\[/);
});

test('progress starts immediately, updates counts and clears the line when stopped', async t => {
  const { startProgress } = await import('../src/summary.js');
  t.mock.timers.enable({ apis: ['setInterval'] });
  const output = [];
  const progress = startProgress({ columns: 80, write: text => output.push(text) });
  assert.match(output[0], /Reading history/);
  progress.file();
  progress.chat();
  t.mock.timers.tick(100);
  assert.match(output.at(-1), /1 Codex file.*1 chat/);
  progress.stop();
  const length = output.length;
  t.mock.timers.tick(500);
  assert.equal(output.length, length);
  assert.equal(output.at(-1), '\r\x1b[2K');
});
