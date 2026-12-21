import { addDay, dayKey, emptyDay } from './merge.js';
import { pickPersonality } from './personality.js';
import { estimateFootprint, FOOTPRINT_SOURCES } from './footprint.js';
import { PRICE_CHECKED, PRICE_URL, CHAI } from './prices.js';

const DAY_MS = 86400000;
const sum = values => values.reduce((a, b) => a + b, 0);
const fraction = (n, d) => d ? n / d : 0;
const nextDay = date => new Date(Date.parse(date + 'T00:00:00Z') + DAY_MS).toISOString().slice(0, 10);
const HOLIDAYS = {
  '01-01': "New Year's Day", '01-26': 'Republic Day (India)', '02-14': "Valentine's Day",
  '08-15': 'Independence Day (India)', '10-31': 'Halloween', '11-01': 'Kerala Piravi',
  '12-25': 'Christmas Day', '12-31': "New Year's Eve",
};

function longestBreak(dates) {
  let longest = { days: 0, from: null, to: null };
  for (let i = 1; i < dates.length; i++) {
    const days = Math.round((Date.parse(dates[i]) - Date.parse(dates[i - 1])) / DAY_MS) - 1;
    if (days > longest.days) longest = { days, from: dates[i - 1], to: dates[i] };
  }
  return longest;
}

function emptyCost() {
  return { usd: 0, pricedTokens: 0, totalTokens: 0, cacheSavedUsd: 0 };
}

function collectCost(target, day, estimated) {
  target.usd += day.apiCostUsd ?? 0;
  target.pricedTokens += day.apiPricedTokens ?? 0;
  target.cacheSavedUsd += day.apiCacheSavedUsd ?? 0;
  target.totalTokens += estimated ? day.estimatedInputTokens + day.estimatedOutputTokens : day.measuredTokens;
}

export function longestStreak(dates) {
  let longest = 0;
  let current = 0;
  let previous = null;
  let end = null;
  for (const date of [...new Set(dates)].sort()) {
    current = previous && nextDay(previous) === date ? current + 1 : 1;
    if (current > longest) { longest = current; end = date; }
    previous = date;
  }
  return { days: longest, end };
}

const TOOL_NAMES = {
  exec: 'Shell', shell: 'Shell', shell_command: 'Shell', exec_command: 'Shell',
  wait: 'Wait', write_stdin: 'Terminal input', sleep: 'Sleep', apply_patch: 'Apply patch',
  request_user_input_async: 'Ask user', request_user_input: 'Ask user',
};

function rank(counts, limit = Infinity) {
  return Object.entries(counts).filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit).map(([name, count]) => ({ name, count }));
}

function increment(map, key, amount = 1) {
  map[key] = (map[key] ?? 0) + amount;
}

function letters(index) {
  let n = index + 1;
  let label = '';
  while (n) {
    n--;
    label = String.fromCharCode(65 + n % 26) + label;
    n = Math.floor(n / 26);
  }
  return label;
}

function nameProjects(projects, names, hide) {
  const ranked = rank(projects);
  const counts = Object.create(null);
  for (const { name: id } of ranked) {
    const name = names[id]?.split('/').at(-1);
    if (name) increment(counts, name);
  }
  return ranked.map(({ name: id, count }, i) => {
    const parts = names[id]?.split('/');
    const base = parts?.at(-1);
    const duplicate = base && counts[base] > 1;
    const name = hide ? 'Project ' + letters(i) :
      base ? (duplicate ? parts.slice(-2).join('/') : base) : 'Archived project ' + letters(i);
    return { name, count };
  });
}

function statsFor(merged, opts, source) {
  const { since, until, today, words, hideProjects, top } = opts;
  const within = date => date >= since && date <= until;
  const totals = { ...emptyDay(), sessions: 0, conversations: 0, agents: 0, internalReviews: 0,
    internalReviewTokens: 0, internalReviewWorkMs: 0, messages: 0, toolCalls: 0 };
  const days = Object.create(null);
  const projects = Object.create(null);
  const models = { codex: Object.create(null), chatgpt: Object.create(null) };
  const clients = Object.create(null);
  const first = { codex: null, chatgpt: null };
  const usageDays = { codex: new Set(), chatgpt: new Set() };
  const tokenSources = Object.create(null);
  const costs = { codex: emptyCost(), chatgpt: emptyCost(), review: emptyCost() };
  const limitWindows = new Map();
  let limitSamples = 0;
  let longestSession = null;

  for (const s of merged.sessions) {
    if (source !== 'both' && s.source !== source) continue;
    const human = s.kind === 'session' || s.kind === 'conversation';
    if (s.kind === 'session' && s.source === 'codex') {
      for (const [date, day] of Object.entries(s.days)) {
        if (within(date)) limitSamples += day.rateLimitSamples ?? 0;
        for (const [id, minutes] of Object.entries(day.limitHits ?? {})) {
          const old = limitWindows.get(id);
          if (!old || date < old.date) limitWindows.set(id, { date, minutes });
        }
      }
    }
    if (human && s.startedDate && (!first[s.source] || s.startedDate < first[s.source])) first[s.source] = s.startedDate;
    const selected = Object.entries(s.days).filter(([date]) => within(date));
    if (!selected.length) continue;
    if (s.kind === 'review') {
      totals.internalReviews++;
      for (const [, day] of selected) {
        totals.internalReviewTokens += day.measuredTokens;
        totals.internalReviewWorkMs += day.workMs;
        collectCost(costs.review, day, false);
      }
      continue;
    }
    if (s.kind === 'session') totals.sessions++;
    else if (s.kind === 'conversation') totals.conversations++;
    else totals.agents++;
    if (s.source === 'codex') increment(tokenSources, s.tokenSource ?? 'none');
    if (s.kind === 'session' && s.client) increment(clients, s.client);
    const subtotal = emptyDay();
    for (const [date, day] of selected) {
      addDay(subtotal, day);
      collectCost(costs[s.source], day, s.source === 'chatgpt');
      addDay(days[date] ??= emptyDay(), day);
      if (human && (day.prompts || day.replies || day.activeMs || day.turns)) usageDays[s.source].add(date);
      for (const [model, count] of Object.entries(day.models)) increment(models[s.source], model, count);
    }
    addDay(totals, subtotal);
    if (human && s.projectId && subtotal.prompts + subtotal.replies) increment(projects, s.projectId, subtotal.prompts + subtotal.replies);
    if (human && (!longestSession || subtotal.activeMs > longestSession.durationMs)) {
      longestSession = { source: s.source, durationMs: subtotal.activeMs, messages: subtotal.prompts + subtotal.replies,
        date: selected.map(([date]) => date).sort()[0] };
    }
  }
  totals.messages = totals.prompts + totals.replies;
  const toolCounts = Object.create(null);
  for (const [name, count] of Object.entries(totals.tools)) increment(toolCounts, TOOL_NAMES[name] ?? name, count);
  totals.toolCalls = sum(Object.values(toolCounts));
  const estimatedTokens = totals.estimatedInputTokens + totals.estimatedOutputTokens;
  const activity = Object.create(null);
  const months = Object.create(null);
  const activeDates = [...new Set([...usageDays.codex, ...usageDays.chatgpt])].sort();
  let weekdayMessages = 0;
  let weekendMessages = 0;
  let lateNights = 0;
  let busiestDay = null;
  for (const date of activeDates) {
    const day = days[date];
    const messages = day.prompts + day.replies;
    activity[date] = messages;
    increment(months, date.slice(0, 7), messages);
    if ([0, 6].includes(new Date(date + 'T12:00:00').getDay())) weekendMessages += messages;
    else weekdayMessages += messages;
    if (sum(day.hours.slice(0, 5))) lateNights++;
    if (!busiestDay || messages > busiestDay.messages) busiestDay = { date, messages };
  }
  const busiest = rank(months, 1)[0];
  const spanStart = since === '0000-00-00' ? activeDates[0] : since;
  const spanEnd = until < today ? until : today;
  const rangeDays = spanStart && spanEnd >= spanStart ? Math.round((Date.parse(spanEnd) - Date.parse(spanStart)) / DAY_MS) + 1 : 0;
  const projectList = nameProjects(projects, merged.projectNames, hideProjects);
  const modelNames = new Set([...Object.keys(models.codex), ...Object.keys(models.chatgpt)].filter(name => name !== 'unknown'));
  const bothDays = [...usageDays.codex].filter(date => usageDays.chatgpt.has(date)).length;
  const limitCounts = Object.create(null);
  for (const { date, minutes } of limitWindows.values()) if (within(date)) increment(limitCounts, minutes);
  const holidays = activeDates.filter(date => HOLIDAYS[date.slice(5)])
    .map(date => ({ date, name: HOLIDAYS[date.slice(5)], messages: activity[date] }));
  const estimatedBill = costs.codex.usd + costs.chatgpt.usd;
  const rupees = estimatedBill * CHAI.inrPerUsd;
  const stats = {
    range: { since, until }, source, first,
    firstDate: activeDates[0] ?? null, lastDate: activeDates.at(-1) ?? null,
    daysActive: activeDates.length, rangeDays, oneDayIn: activeDates.length ? Math.max(1, rangeDays / activeDates.length) : null,
    totals: {
      sessions: totals.sessions, conversations: totals.conversations, agents: totals.agents, internalReviews: totals.internalReviews,
      internalReviewTokens: totals.internalReviewTokens, internalReviewWorkMs: totals.internalReviewWorkMs,
      projects: projectList.length, prompts: totals.prompts, replies: totals.replies, responses: totals.responses, messages: totals.messages,
      measuredTokens: totals.measuredTokens, estimatedTokens, estimatedInputTokens: totals.estimatedInputTokens,
      estimatedOutputTokens: totals.estimatedOutputTokens, inputTokens: totals.inputTokens, outputTokens: totals.outputTokens,
      cachedInputTokens: totals.cachedInputTokens, cacheWriteTokens: totals.cacheWriteTokens, reasoningTokens: totals.reasoningTokens,
      activeMs: totals.activeMs, workMs: totals.workMs, turns: totals.turns, longestTurnMs: totals.longestTurnMs,
      toolCalls: totals.toolCalls, interruptions: totals.interruptions, regenerations: totals.regenerations, edits: totals.edits,
    },
    tokenSources, words: words ? totals.words : null, hours: totals.hours,
    favoriteHour: sum(totals.hours) ? totals.hours.indexOf(Math.max(...totals.hours)) : null,
    nightShare: fraction(sum([22, 23, 0, 1, 2, 3, 4].map(h => totals.hours[h])), sum(totals.hours)),
    lateNights, weekdayMessages, weekendMessages, weekendShare: fraction(weekendMessages, weekdayMessages + weekendMessages),
    longestStreak: longestStreak(activeDates), busiestDay, busiestMonth: busiest ? { month: busiest.name, messages: busiest.count } : null,
    activity, months: Object.fromEntries(Object.entries(months).sort()), longestSession,
    tools: rank(toolCounts, top), projects: projectList.slice(0, top), models: {
      codex: rank(models.codex, top), chatgpt: rank(models.chatgpt, top),
    },
    modelCount: modelNames.size, clients: rank(clients, top), efforts: rank(totals.efforts, top), activities: totals.activities,
    bothDays, sourceDays: { codex: usageDays.codex.size, chatgpt: usageDays.chatgpt.size },
    costs: { ...costs, usd: estimatedBill, rupees, chaiCups: Math.round(rupees / CHAI.priceInr),
      biryanis: Math.round(rupees / 150), movieTickets: Math.round(rupees / 200),
      checked: PRICE_CHECKED, pricingUrl: PRICE_URL, chai: CHAI },
    limits: { samples: limitSamples, exhaustedWindows: sum(Object.values(limitCounts)),
      byDuration: Object.entries(limitCounts).map(([minutes, count]) => ({ minutes: Number(minutes), count }))
        .sort((a, b) => a.minutes - b.minutes) },
    fun: { movies: Math.floor(totals.activeMs / 7200000), longestBreak: longestBreak(activeDates), holidays,
      shellCalls: toolCounts.Shell ?? 0,
      novelsTyped: words ? totals.words.total / 80000 : null },
    footprint: estimateFootprint(totals.responses), footprintSources: FOOTPRINT_SOURCES,
    coverage: merged.coverage,
  };
  stats.personality = pickPersonality(stats);
  return stats;
}

export function computeStats(merged, { since = '0000-00-00', until = '9999-99-99',
  today = dayKey(Date.now()), hideProjects = false, words = true, top = 10 } = {}) {
  const opts = { since, until, today, hideProjects, words, top };
  const both = statsFor(merged, opts, 'both');
  return { ...both, sources: { codex: statsFor(merged, opts, 'codex'), chatgpt: statsFor(merged, opts, 'chatgpt') } };
}
