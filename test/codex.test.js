import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { readCodexSession } from '../src/sources/codex.js';
import { loadCodex } from '../src/sources/index.js';
import { readCodexProjection } from '../src/sources/codex-projection.js';
import { DatabaseSync } from 'node:sqlite';

const timestamp = '2026-12-05T12:00:00Z';
const record = (type, payload) => JSON.stringify({ timestamp, type, payload });
const meta = (id, source = 'vscode') => record('session_meta', {
  id, source, timestamp, cwd: '/work/demo', git: { repository_url: 'SECRET_URL' },
});
const user = text => record('response_item', {
  type: 'message', role: 'user', content: [{ type: 'input_text', text }],
});
const token = (id, n) => record('token_usage_record', {
  response_id: id, model: 'gpt-test', usage: { input_tokens: n, output_tokens: 2 },
});
const fallback = n => record('event_msg', {
  type: 'token_count', info: { total_token_usage: { input_tokens: n, output_tokens: 2 } },
});
const day = session => Object.values(session.days)[0];

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wrappedcodex-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, 'sessions'), { recursive: true });
  await fs.mkdir(path.join(dir, 'archived_sessions'), { recursive: true });
  return dir;
}

test('streams zstd and regular files, deduplicates, ignores credentials and injected context', async t => {
  const dir = await fixture(t);
  const lines = [
    meta('thread-1'),
    user('<environment_context>SECRET_INJECTED</environment_context>'),
    user('# AGENTS.md instructions SECRET_AGENTS'),
    user('please thanks SECRET_PROMPT'),
    record('response_item', { type: 'message', role: 'assistant', content: [{ text: 'SECRET_REPLY' }] }),
    token('response-1', 10), token('response-1', 10), fallback(10000),
    record('response_item', { type: 'function_call', name: 'exec', call_id: 'call', arguments: 'SECRET_CODE' }),
    record('event_msg', { type: 'item_completed', item: { type: 'CommandExecution', id: 'command' } }),
    record('event_msg', { type: 'turn_aborted' }),
    JSON.stringify({ type: 'ignored', payload: 'x'.repeat(5000) }),
    token('response-2', 5),
  ].join('\n');
  await fs.writeFile(path.join(dir, 'sessions', 'rollout-primary.jsonl.zst'), zstdCompressSync(Buffer.from(lines)));
  await fs.writeFile(path.join(dir, 'archived_sessions', 'rollout-duplicate.jsonl'), lines);
  await fs.writeFile(path.join(dir, 'sessions', 'rollout-agent.jsonl'), [meta('agent', { subagent: {} }), user('SECRET_AGENT'), token('agent-response', 1)].join('\n'));
  await fs.writeFile(path.join(dir, 'auth.json'), 'SECRET_AUTH');
  const result = await loadCodex({ dir, maxLineBytes: 1024 });
  assert.equal(result.files, 3);
  assert.equal(result.sessions.length, 2);
  const primary = result.sessions.find(s => s.id === 'thread-1');
  assert.equal(primary.skippedLines, 1);
  assert.equal(primary.tokenSource, 'responses');
  assert.deepEqual(day(primary).tokens, {
    input_tokens: 15, cached_input_tokens: 0, cache_write_input_tokens: 0,
    output_tokens: 4, reasoning_output_tokens: 0, total_tokens: 19,
  });
  assert.equal(day(primary).prompts, 1);
  assert.equal(day(primary).words.please, 1);
  assert.equal(day(primary).words.thanks, 1);
  assert.equal(day(primary).tools.exec, 1);
  assert.equal(day(primary).activities.CommandExecution, 1);
  assert.equal(day(primary).interruptions, 1);
  assert.equal(result.sessions.find(s => s.id === 'agent').subagent, true);
  assert.equal(day(result.sessions.find(s => s.id === 'agent')).prompts, 0);
  assert.doesNotMatch(JSON.stringify(result), /SECRET/);
});

test('fallback uses cumulative deltas and no-words disables word counts', async t => {
  const dir = await fixture(t);
  const file = path.join(dir, 'sessions', 'rollout-fallback.jsonl');
  await fs.writeFile(file, [meta('fallback'), user('please thanks'), fallback(10), fallback(10), fallback(20)].join('\n'));
  const result = await readCodexSession(file, { words: false });
  assert.equal(result.tokenSource, 'cumulative');
  assert.equal(day(result).tokens.total_tokens, 22);
  assert.equal(day(result).responses, 2);
  assert.equal(day(result).words.total, 0);
});

test('SQLite projection returns only aggregate metadata', async t => {
  const dir = await fixture(t);
  const db = new DatabaseSync(path.join(dir, 'thread_history_1.sqlite'));
  db.exec(`
    CREATE TABLE thread_turns(thread_id TEXT, duration_ms INTEGER, error_json TEXT);
    CREATE TABLE thread_items(thread_id TEXT, item_type TEXT, item_json TEXT);
    INSERT INTO thread_turns VALUES ('thread', 100, 'SECRET_ERROR'), ('thread', 200, 'SECRET_ERROR');
    INSERT INTO thread_items VALUES ('thread', 'commandExecution', 'SECRET_COMMAND');
    INSERT INTO thread_items VALUES ('thread', 'userMessage', 'SECRET_PROMPT');
  `);
  db.close();
  const result = await readCodexProjection(dir);
  assert.deepEqual(result.turns.map(row => ({ ...row })), [
    { id: 'thread', turns: 2, timedTurns: 2, workMs: 300, longestTurnMs: 200 },
  ]);
  assert.deepEqual(result.activity.map(row => ({ ...row })), [
    { id: 'thread', type: 'commandExecution', count: 1 },
  ]);
  assert.doesNotMatch(JSON.stringify(result), /SECRET/);
});
