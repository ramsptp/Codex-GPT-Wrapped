import { readLines } from './lines.js';
import { countWords, countAssistantWords, emptyWords, addWords } from '../words.js';
import { addPrice } from '../prices.js';
import { rateLimitSnapshot } from '../rate-limits.js';

const TOKEN_FIELDS = ['input_tokens', 'cached_input_tokens', 'cache_write_input_tokens',
  'output_tokens', 'reasoning_output_tokens', 'total_tokens'];
const ACTIVITIES = new Set(['CommandExecution', 'FileChange', 'ImageView', 'ImageGeneration',
  'WebSearch', 'McpToolCall', 'ContextCompaction', 'CollabAgentToolCall', 'Sleep']);
const INJECTED = /^\s*(?:<(?:environment_context|permissions_instructions|skills_instructions|user_instructions|developer|system|app-context|model_instructions|collaboration_mode|turn_aborted|subagent_notification)\b|# AGENTS\.md instructions\b)/i;

function number(value) {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function time(value) {
  const ms = typeof value === 'number' ? (value < 1e12 ? value * 1000 : value) : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function label(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_.:/-]{1,120}$/.test(value) &&
    !['__proto__', 'constructor', 'prototype'].includes(value) ? value : 'unknown';
}

function increment(counts, key, value = 1) {
  counts[key] = (counts[key] ?? 0) + value;
}

function usage(input) {
  const result = Object.fromEntries(TOKEN_FIELDS.map(key => [key, number(input?.[key])]));
  if (!result.total_tokens) result.total_tokens = result.input_tokens + result.output_tokens;
  return result;
}

function accumulate(target, input) {
  for (const k of TOKEN_FIELDS) target[k] += input[k];
}

export function promptParts(content) {
  return Array.isArray(content) ? content.filter(part =>
    (part?.type === 'input_text' || part?.type === 'text') && typeof part.text === 'string' &&
    part.text.trim() && !INJECTED.test(part.text)).map(part => part.text) : [];
}

function localDay(timestamp) {
  const d = new Date(timestamp);
  const pad = n => String(n).padStart(2, '0');
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
}

function newDay() {
  return {
    prompts: 0, replies: 0, responses: 0, interruptions: 0, turns: 0, workMs: 0,
    longestTurnMs: 0, words: emptyWords(), hours: Array(24).fill(0), tools: Object.create(null),
    activities: Object.create(null), models: Object.create(null), efforts: Object.create(null),
    tokens: usage(), timestamps: [], rateLimitSamples: 0, limitHits: Object.create(null),
  };
}

export async function readCodexSession(file, { words = true, maxLineBytes } = {}) {
  const session = { id: null, project: null, startedAt: null, subagent: false,
    client: 'unknown', internalReview: false, days: Object.create(null), tokenSource: 'none', skippedLines: 0 };
  const responses = new Set();
  const calls = new Set();
  const items = new Set();
  const turns = new Set();
  const fallback = new Map();
  const compactionCounts = new Map();
  const compactionIds = new Set();
  let previous = usage();
  let model = 'unknown';
  let effort = 'unknown';
  let startOrdinal = null;

  for await (const line of readLines(file, { maxLineBytes, onSkip: () => session.skippedLines++ })) {
    let record;
    try { record = JSON.parse(line); } catch { session.skippedLines++; continue; }
    const p = record?.payload;
    if (!p || typeof p !== 'object') continue;
    const timestamp = time(record.timestamp ?? p.timestamp);
    if (record.type === 'session_meta') {
      session.id = typeof p.id === 'string' ? p.id : null;
      session.startedAt = time(p.timestamp) ?? timestamp;
      session.project = typeof p.cwd === 'string' ? p.cwd : null;
      session.subagent = Boolean(p.parent_thread_id || p.source?.subagent || p.thread_source?.subagent ||
        (typeof p.source === 'string' && /subagent/i.test(p.source)));
      session.internalReview = p.thread_source === 'guardian_review' || p.source?.subagent === 'guardian_review';
      session.client = p.originator === 'Codex Desktop' ? 'Codex Desktop' : label(p.originator);
      startOrdinal = Number.isInteger(p.subagent_history_start_ordinal) ? p.subagent_history_start_ordinal : null;
      continue;
    }
    if (startOrdinal !== null && Number.isInteger(record.ordinal) && record.ordinal < startOrdinal) continue;
    if (timestamp === null) continue;
    const date = localDay(timestamp);
    const day = () => session.days[date] ??= newDay();
    if (record.type === 'turn_context') {
      model = label(p.model);
      effort = label(p.effort);
      if (!session.project && typeof p.cwd === 'string') session.project = p.cwd;
    } else if (record.type === 'token_usage_record' && p.usage) {
      if (typeof p.response_id === 'string') {
        if (responses.has(p.response_id)) continue;
        responses.add(p.response_id);
      }
      session.tokenSource = 'responses';
      const totals = usage(p.usage);
      const responseModel = label(p.model ?? model);
      accumulate(day().tokens, totals);
      addPrice(day(), responseModel, totals);
      day().responses++;
      increment(day().models, responseModel, totals.total_tokens);
      increment(day().efforts, effort);
    } else if (record.type === 'event_msg' && p.type === 'token_count') {
      if (!session.subagent && !session.internalReview) {
        const limit = rateLimitSnapshot(p.rate_limits);
        if (limit.observed) {
          day().rateLimitSamples++;
          Object.assign(day().limitHits, limit.hits);
        }
      }
      const total = p.info?.total_token_usage;
      let delta;
      if (total) {
        const current = usage(total);
        delta = Object.fromEntries(TOKEN_FIELDS.map(k => [k, Math.max(0, current[k] - previous[k])]));
        previous = current;
      } else if (p.info?.last_token_usage) {
        delta = usage(p.info.last_token_usage);
      }
      if (delta && delta.total_tokens) {
        const entry = fallback.get(date) ?? { tokens: usage(), responses: 0, models: Object.create(null) };
        accumulate(entry.tokens, delta);
        addPrice(entry, model, delta, { allowLong: false });
        entry.responses++;
        increment(entry.models, model, delta.total_tokens);
        fallback.set(date, entry);
      }
    } else if (record.type === 'response_item' && p.type === 'compaction') {
      if (p.id && compactionIds.has(p.id)) continue;
      if (p.id) compactionIds.add(p.id);
      compactionCounts.set(date, (compactionCounts.get(date) ?? 0) + 1);
    } else if (record.type === 'response_item' && p.type === 'message') {
      if (p.role === 'user' && !session.subagent) {
        const parts = promptParts(p.content);
        if (!parts.length && !(Array.isArray(p.content) && p.content.some(part => part?.type === 'input_image'))) continue;
        day().prompts++;
        day().hours[new Date(timestamp).getHours()]++;
        day().timestamps.push(timestamp);
        if (words) addWords(day().words, countWords(parts.join(' ')));
      } else if (p.role === 'assistant') {
        day().replies++;
        day().timestamps.push(timestamp);
        if (words && Array.isArray(p.content)) {
          const text = p.content.filter(part => typeof part?.text === 'string').map(part => part.text).join(' ');
          addWords(day().words, countAssistantWords(text));
        }
      }
    } else if (record.type === 'response_item' && ['custom_tool_call', 'function_call'].includes(p.type)) {
      if (p.call_id && calls.has(p.call_id)) continue;
      if (p.call_id) calls.add(p.call_id);
      increment(day().tools, label(p.name));
    } else if (record.type === 'event_msg') {
      if (p.type === 'turn_aborted') day().interruptions++;
      if (p.type === 'task_complete' && (!p.turn_id || !turns.has(p.turn_id))) {
        if (p.turn_id) turns.add(p.turn_id);
        day().turns++;
        day().workMs += number(p.duration_ms);
        day().longestTurnMs = Math.max(day().longestTurnMs, number(p.duration_ms));
      }
      if (p.type === 'item_completed' && ACTIVITIES.has(p.item?.type)) {
        if (p.item.id && items.has(p.item.id)) continue;
        if (p.item.id) items.add(p.item.id);
        increment(day().activities, p.item.type);
      }
    }
  }
  if (session.tokenSource === 'none' && fallback.size) {
    session.tokenSource = 'cumulative';
    for (const [date, entry] of fallback) {
      const day = session.days[date] ??= newDay();
      Object.assign(day, entry);
    }
  }
  for (const [date, count] of compactionCounts) {
    const day = session.days[date] ??= newDay();
    day.activities.ContextCompaction = Math.max(count, day.activities.ContextCompaction ?? 0);
  }
  return session;
}
