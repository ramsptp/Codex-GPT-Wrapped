import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { priceUsage } from '../src/prices.js';
import { rateLimitSnapshot } from '../src/rate-limits.js';
import { readCodexSession } from '../src/sources/codex.js';
import { summarizeConversation } from '../src/sources/chatgpt.js';
import { mergeSources } from '../src/merge.js';
import { computeStats } from '../src/stats.js';
import { readArchive, writeArchive } from '../src/archive.js';

test('API equivalent respects distinct input, cache reads, writes, output and long requests', () => {
  const price = priceUsage('gpt-6.1-sol', {
    input_tokens: 100000, cached_input_tokens: 50000, cache_write_input_tokens: 5000, output_tokens: 10000,
    reasoning_output_tokens: 3000,
  });
  assert.ok(Math.abs(price.usd - .2075) < 1e-9);
  assert.ok(Math.abs(price.saved - .095) < 1e-9);
  assert.equal(price.pricedTokens, 110000);
  assert.ok(Math.abs(priceUsage('gpt-6.1-sol', { input_tokens: 300000, cached_input_tokens: 100000, output_tokens: 10000 }).usd - .97) < 1e-9);
  assert.ok(Math.abs(priceUsage('gpt-6.1-sol', { input_tokens: 300000, cached_input_tokens: 100000, output_tokens: 10000 }, { allowLong: false }).usd - .51) < 1e-9);
  assert.equal(priceUsage('gpt-6.1-sol-2026-09-29', { input_tokens: 1e6 }).usd, 4);
  assert.equal(priceUsage('SECRET_UNKNOWN_MODEL', { input_tokens: 1e6 }).pricedTokens, 0);
});

test('rate limit snapshots count only observable exhausted windows with stable identities', () => {
  const quota = { limit_id: 'SECRET_LIMIT_ID', primary: { used_percent: 100, resets_at: 1797500000, window_minutes: 300 },
    secondary: { used_percent: 90, resets_at: 1798000000, window_minutes: 10080 } };
  const first = rateLimitSnapshot(quota);
  const second = rateLimitSnapshot({ ...quota, primary: { ...quota.primary, resets_at: 1797500000000 } });
  assert.equal(first.observed, true);
  assert.deepEqual(Object.keys(first.hits), Object.keys(second.hits));
  assert.deepEqual(Object.values(first.hits), [300]);
  assert.doesNotMatch(JSON.stringify(first), /SECRET/);
  assert.equal(Object.keys(rateLimitSnapshot({ primary: { used_percent: 100, window_minutes: 300 } }).hits).length, 0);
  assert.equal(rateLimitSnapshot(null).observed, false);
});

test('rollouts, archives, source merge and date filtering deduplicate quota windows', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wrappedcodex-extras-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const day1 = new Date(2026, 11, 25, 12).toISOString();
  const day2 = new Date(2026, 11, 29, 12).toISOString();
  const quota = { limit_id: 'SECRET_LIMIT', primary: { used_percent: 100, resets_at: 1798400000, window_minutes: 300 } };
  function line(timestamp, type, payload) { return JSON.stringify({ timestamp, type, payload }); }
  async function session(id, day) {
    const file = path.join(dir, id + '.jsonl');
    await fs.writeFile(file, [
      line(day, 'session_meta', { id, timestamp: day }),
      line(day, 'response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'go on' }] }),
      line(day, 'token_usage_record', { response_id: id, model: 'gpt-6.1-sol', usage: { input_tokens: 100000, cached_input_tokens: 50000, output_tokens: 1000 } }),
      line(day, 'event_msg', { type: 'token_count', rate_limits: quota }),
      line(day, 'event_msg', { type: 'token_count', rate_limits: quota }),
      line(day, 'response_item', { type: 'compaction', id: 'c' }),
      line(day, 'event_msg', { type: 'item_completed', item: { type: 'ContextCompaction', id: 'c' } }),
    ].join('\n'));
    return readCodexSession(file);
  }
  const a = await session('one', day1), b = await session('two', day2);
  const merged = mergeSources({ sessions: [a, b] });
  const stats = computeStats(merged, { since: '2026-12-01', until: '2026-12-31', today: '2026-12-31' });
  assert.equal(stats.limits.samples, 4);
  assert.equal(stats.limits.exhaustedWindows, 1);
  assert.deepEqual(stats.limits.byDuration, [{ minutes: 300, count: 1 }]);
  assert.equal(stats.activities.ContextCompaction, 2);
  assert.equal(stats.fun.longestBreak.days, 3);
  assert.equal(stats.fun.holidays[0].name, 'Christmas Day');
  assert.equal(stats.words.goOn, 2);
  assert.equal(stats.costs.codex.pricedTokens, 202000);
  assert.equal(stats.costs.chatgpt.pricedTokens, 0);
  const file = path.join(dir, 'archive.json');
  writeArchive(file, merged);
  assert.doesNotMatch(await fs.readFile(file, 'utf8'), /SECRET/);
  const archive = readArchive(file);
  const recovered = computeStats(mergeSources({ sessions: [b] }, {}, archive), {
    since: '2026-12-01', until: '2026-12-31', today: '2026-12-31',
  });
  assert.equal(recovered.limits.exhaustedWindows, 1);
  const later = computeStats(merged, { since: '2026-12-28', until: '2026-12-31', today: '2026-12-31' });
  assert.equal(later.limits.exhaustedWindows, 0);
});

test('ChatGPT pricing assigns estimated user text to the next known assistant model', () => {
  const a = 1796500000;
  const conversation = summarizeConversation({ id: 'a', current_node: 'assistant', mapping: {
    root: { parent: null, children: ['user'], message: null },
    user: { parent: 'root', children: ['assistant'], message: {
      author: { role: 'user' }, create_time: a, content: { parts: ['hello please'] },
    } },
    assistant: { parent: 'user', children: [], message: {
      author: { role: 'assistant' }, create_time: a + 10, content: { parts: ['You are absolutely right'] }, metadata: { model_slug: 'gpt-4o' },
    } },
  } });
  const day = Object.values(conversation.days)[0];
  assert.equal(day.apiPricedTokens, day.estimatedInputTokens + day.estimatedOutputTokens);
  assert.ok(day.apiCostUsd > 0);
  assert.equal(day.words.absolutelyRight, 1);
});
