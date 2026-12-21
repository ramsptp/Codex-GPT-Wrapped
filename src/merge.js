import { createHash } from 'node:crypto';
import { emptyWords, addWords } from './words.js';

const IDLE_MS = 30 * 60 * 1000;

export function dayKey(ms) {
  const d = new Date(ms);
  const pad = n => String(n).padStart(2, '0');
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
}

export function displayPath(value) {
  let normalized = value.replace(/\\/g, '/').replace(/\/+$/, '');
  normalized = normalized.replace(/^\/mnt\/([a-z])(?=\/)/i, '$1:');
  if (/^[a-z]:/.test(normalized)) normalized = normalized[0].toUpperCase() + normalized.slice(1);
  return normalized || value;
}

function projectKey(value) {
  if (!value || /[\\/](scratch-workspaces|\.codex[\\/]tmp)[\\/]/i.test(value)) return null;
  const normalized = displayPath(value);
  return /^[A-Z]:/i.test(normalized) ? normalized.toLowerCase() : normalized;
}

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function activeTime(timestamps) {
  const sorted = [...timestamps].filter(Number.isFinite).sort((a, b) => a - b);
  let total = 0;
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i] - sorted[i - 1];
    if (gap <= IDLE_MS) total += gap;
  }
  return total;
}

// Split short gaps at local midnight rather than assigning an entire gap to one day.
function activeByDay(timestamps) {
  const result = Object.create(null);
  const sorted = [...timestamps].filter(Number.isFinite).sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    let cursor = sorted[i - 1];
    const end = sorted[i];
    if (end - cursor > IDLE_MS) continue;
    while (cursor < end) {
      const next = new Date(cursor);
      next.setHours(24, 0, 0, 0);
      const stop = Math.min(end, next.getTime());
      const day = dayKey(cursor);
      result[day] = (result[day] ?? 0) + stop - cursor;
      cursor = stop;
    }
  }
  return result;
}

export function emptyDay() {
  return {
    prompts: 0, replies: 0, responses: 0, interruptions: 0, regenerations: 0, edits: 0,
    turns: 0, activeMs: 0, workMs: 0, longestTurnMs: 0, measuredTokens: 0, estimatedInputTokens: 0,
    estimatedOutputTokens: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0,
    cacheWriteTokens: 0, reasoningTokens: 0, words: emptyWords(),
    apiCostUsd: 0, apiCacheSavedUsd: 0, apiPricedTokens: 0, rateLimitSamples: 0, limitHits: {},
    hours: Array(24).fill(0), tools: {}, activities: {}, models: {}, efforts: {},
  };
}

const DAY_TEMPLATE = emptyDay();
const NUMERIC = Object.keys(DAY_TEMPLATE).filter(k => typeof DAY_TEMPLATE[k] === 'number');
const MAPS = ['tools', 'activities', 'models', 'efforts'];

export function addDay(target, day) {
  for (const key of NUMERIC) {
    if (key === 'longestTurnMs') target[key] = Math.max(target[key], day[key] ?? 0);
    else target[key] += day[key] ?? 0;
  }
  addWords(target.words, day.words);
  for (let h = 0; h < 24; h++) target.hours[h] += day.hours?.[h] ?? 0;
  for (const key of MAPS) {
    for (const [name, count] of Object.entries(day[key] ?? {})) {
      if (Object.hasOwn(Object.prototype, name)) continue;
      target[key][name] = (target[key][name] ?? 0) + count;
    }
  }
  return target;
}

function normalizeDay(day) {
  const result = addDay(emptyDay(), day);
  for (const [id, minutes] of Object.entries(day.limitHits ?? {})) {
    if (/^[0-9a-f]{64}$/.test(id) && Number.isFinite(minutes) && minutes > 0) result.limitHits[id] = minutes;
  }
  if (day.tokens) {
    result.measuredTokens = day.tokens.total_tokens ?? 0;
    result.inputTokens = day.tokens.input_tokens ?? 0;
    result.outputTokens = day.tokens.output_tokens ?? 0;
    result.cachedInputTokens = day.tokens.cached_input_tokens ?? 0;
    result.cacheWriteTokens = day.tokens.cache_write_input_tokens ?? 0;
    result.reasoningTokens = day.tokens.reasoning_output_tokens ?? 0;
  }
  return result;
}

function normalizeSession(session, source, projectNames, words) {
  const kind = source === 'chatgpt' ? 'conversation' : session.internalReview ? 'review' :
    session.subagent ? 'agent' : 'session';
  const project = source === 'codex' && projectKey(session.project);
  const projectId = project ? hash(project) : null;
  if (projectId) projectNames[projectId] = displayPath(session.project);
  const times = kind === 'review' || kind === 'agent' ? [] :
    Object.values(session.days).flatMap(day => day.timestamps ?? []);
  const active = activeByDay(times);
  const days = Object.create(null);
  for (const [date, day] of Object.entries(session.days)) {
    days[date] = normalizeDay(day);
    if (!words) days[date].words = emptyWords();
  }
  for (const [date, ms] of Object.entries(active)) (days[date] ??= emptyDay()).activeMs = ms;
  return {
    id: hash(source + ':' + session.id), source, kind, projectId,
    startedDate: Number.isFinite(session.startedAt) ? dayKey(session.startedAt) : Object.keys(days).sort()[0] ?? null,
    client: source === 'codex' ? session.client ?? 'unknown' : null,
    tokenSource: session.tokenSource, days,
  };
}

// Preserve dates missing from live files on a per-session basis. The archive stores
// daily counts and hashed identities only, so overlapping source files cannot double count.
export function mergeSources(codex = {}, chatgpt = {}, archive = null, { words = true } = {}) {
  const projectNames = Object.create(null);
  const sessions = new Map((archive?.sessions ?? []).map(s => [s.id, s]));
  const liveDays = new Map();
  for (const source of ['codex', 'chatgpt']) {
    const items = source === 'codex' ? codex.sessions ?? [] : chatgpt.conversations ?? [];
    for (const item of items) {
      const live = normalizeSession(item, source, projectNames, words);
      liveDays.set(live.id, new Set(Object.keys(live.days)));
      const previous = sessions.get(live.id);
      if (source === 'codex' && previous) {
        const days = { ...previous.days, ...live.days };
        if (!words) for (const [date, day] of Object.entries(previous.days)) {
          if (live.days[date]) days[date] = { ...days[date], words: day.words };
        }
        sessions.set(live.id, { ...live, startedDate: [previous.startedDate, live.startedDate].filter(Boolean).sort()[0] ?? null, days });
      } else sessions.set(live.id, live);
    }
  }
  const archivedDays = [...sessions.values()].reduce((sum, session) =>
    sum + Object.keys(session.days).filter(date => !liveDays.get(session.id)?.has(date)).length, 0);
  return { sessions: [...sessions.values()], projectNames, coverage: {
    codexFiles: codex.files ?? 0, codexUnreadable: codex.unreadable ?? 0,
    chatgptFiles: chatgpt.files ?? 0, chatgptUnreadable: chatgpt.unreadable ?? 0,
    skippedConversations: chatgpt.skippedConversations ?? 0,
    skippedLines: (codex.sessions ?? []).reduce((sum, s) => sum + (s.skippedLines ?? 0), 0),
    archiveSessions: archive?.sessions?.length ?? 0,
    archivedDays,
    sqliteSnapshots: codex.projections?.length ?? 0,
    sqliteThreadSummaries: (codex.projections ?? []).reduce((sum, p) => sum + p.turns.length, 0),
  } };
}
