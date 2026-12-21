'use strict';

const byId = id => document.getElementById(id);
const number = value => Math.round(value ?? 0).toLocaleString('en-US');
const percent = value => Math.round((value ?? 0) * 100) + '%';
const duration = ms => ms >= 3600000 ? (ms / 3600000).toFixed(1) + ' hr' : number(ms / 60000) + ' min';
const compact = value => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value ?? 0);
const dateText = value => value ? new Date(value + 'T12:00:00Z').toLocaleDateString('en-US', {
  year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
}) : 'Unavailable';
const monthText = value => value ? new Date(value + '-01T12:00:00Z').toLocaleDateString('en-US', {
  year: 'numeric', month: 'long', timeZone: 'UTC',
}) : 'Unavailable';
const hourText = h => h == null ? 'Unavailable' : (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
const set = (id, value) => { byId(id).textContent = value; };
const visible = (id, show) => { byId(id).hidden = !show; };
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function metrics(id, rows) {
  const nodes = rows.map(([label, value, detail]) => {
    const dl = element('dl', null, 'metric');
    const text = String(value);
    const dd = element('dd', text);
    if (/^\d[\d,.]*(?:\s?(?:%|K|M|B|T|hr|min|days?))?$/.test(text)) {
      dd.dataset.countTo = text;
      dd.setAttribute('aria-label', text);
    }
    dl.append(element('dt', label), dd);
    if (detail) dl.append(element('small', detail, 'metric-detail'));
    return dl;
  });
  byId(id).replaceChildren(...nodes);
}

function storyStat(id, value, unit = '', animate = true) {
  const text = String(value);
  const main = element('span', text);
  if (animate && /^\$?\d[\d,.]*$/.test(text)) {
    main.dataset.countTo = text;
    main.setAttribute('aria-label', text);
  }
  const nodes = [main];
  if (unit) nodes.push(element('small', unit));
  byId(id).replaceChildren(...nodes);
}

function durationStat(id, milliseconds) {
  const value = duration(milliseconds);
  const space = value.lastIndexOf(' ');
  storyStat(id, value.slice(0, space), value.slice(space + 1) === 'hr' ? 'hours' : 'minutes');
}

function usd(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: value >= 100 ? 0 : 2 }).format(value);
}

function dayOption(value, label) {
  const option = element('option', label);
  option.value = value;
  return option;
}

function updateBirthday(stats) {
  const month = byId('birthday-month').value;
  const day = byId('birthday-day').value;
  if (!month || !day || !stats) { set('birthday-result', ''); return; }
  const suffix = '-' + month + '-' + day;
  const entries = Object.entries(stats.activity).filter(([date]) => date.endsWith(suffix));
  const messages = entries.reduce((sum, [, count]) => sum + count, 0);
  if (entries.length) set('birthday-result', 'You spent your birthday with AI: ' + number(messages) + ' messages. Happy birthday from both of us.');
  else {
    const year = Number(stats.range.since.slice(0, 4));
    const lastYear = Number(stats.range.until.slice(0, 4));
    let covered = false;
    for (let y = year; y <= lastYear; y++) {
      const date = String(y).padStart(4, '0') + suffix;
      const ms = Date.parse(date + 'T00:00:00Z');
      if (Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date &&
          date >= stats.range.since && date <= stats.range.until &&
          date >= (stats.firstDate ?? stats.range.since) && date <= (stats.lastDate ?? stats.range.until)) covered = true;
    }
    set('birthday-result', covered ? 'No recorded birthday messages. Enjoy the cake.' : 'Your birthday falls outside the available activity period.');
  }
}

function initBirthday() {
  const month = byId('birthday-month');
  const day = byId('birthday-day');
  for (let i = 1; i <= 12; i++) {
    const label = new Date(Date.UTC(2024, i - 1, 1)).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
    month.append(dayOption(String(i).padStart(2, '0'), label));
  }
  month.addEventListener('change', () => {
    const selected = Number(month.value);
    const options = [dayOption('', 'Choose day')];
    const days = selected ? new Date(Date.UTC(2024, selected, 0)).getUTCDate() : 0;
    for (let i = 1; i <= days; i++) options.push(dayOption(String(i).padStart(2, '0'), String(i)));
    day.replaceChildren(...options);
    day.value = '';
    day.disabled = !selected;
    updateBirthday(currentStats);
  });
  day.addEventListener('change', () => updateBirthday(currentStats));
}

function makeChaiCups() {
  const cups = [];
  for (let i = 0; i < 14; i++) {
    const cup = element('span', null, 'chai-cup cup-' + i);
    const svg = svgNode('svg', { viewBox: '0 0 32 40', 'aria-hidden': 'true' });
    svg.append(
      svgNode('path', { d: 'M10 3q-2 3 0 5M16 1q-2 4 0 7M22 3q-2 3 0 5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
      svgNode('path', { d: 'M5 12h22l-3 25H8Z', class: 'chai-glass', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
      svgNode('path', { d: 'M7 18h18l-2 17H9Z', fill: '#b97638' }),
    );
    cup.append(svg);
    cups.push(cup);
  }
  byId('chai-rain').replaceChildren(...cups);
}

function renderExtras(s, codex, chatgpt, year) {
  const t = s.totals;
  const f = s.fun;
  const holidays = f.holidays ?? [];
  metrics('holiday-grid', holidays.map(h => [h.name, number(h.messages) + ' messages', dateText(h.date)]));
  set('holiday-copy', holidays.length ? 'You made time for AI on ' + number(holidays.length) + ' of these marked calendar days.' :
    'No recorded activity on the marked holidays in this range.');
  updateBirthday(s);

  const limits = s.limits;
  visible('limits', codex && limits.samples > 0);
  if (codex && limits.samples) {
    const n = limits.exhaustedWindows;
    storyStat('limits-hero', number(n), n === 1 ? 'exhausted window' : 'exhausted windows');
    byId('limits').dataset.exhausted = String(n > 0);
    set('limits-copy', n ? 'You kept going until the quota had other plans.' : 'No exhausted quota windows appeared in the available snapshots.');
    metrics('limits-grid', limits.byDuration.map(w => [
      w.minutes % 1440 === 0 ? number(w.minutes / 1440) + '-day window' :
        w.minutes % 60 === 0 ? number(w.minutes / 60) + '-hour window' : number(w.minutes) + '-minute window',
      number(w.count),
    ]));
    set('limits-note', 'Based on ' + number(limits.samples) + ' recorded quota snapshots. Repeated readings of the same reset window count once. Unrecorded exhaustion events are unavailable.');
  }

  const cost = s.costs;
  const showCost = cost.codex.pricedTokens + cost.chatgpt.pricedTokens > 0;
  visible('cost', showCost);
  visible('chai', showCost && cost.chaiCups >= 1);
  if (showCost) {
    const sum = cost.usd >= 100 ? number(cost.usd) : cost.usd.toFixed(2);
    storyStat('cost-hero', '$' + sum);
    set('cost-copy', 'Approximate standard-rate API cost for the tokens we could price. Your actual subscription or API charges may differ.');
    const rows = [];
    if (codex && cost.codex.pricedTokens) rows.push(['Codex token estimate', usd(cost.codex.usd), 'Recorded token quantities']);
    if (chatgpt && cost.chatgpt.pricedTokens) rows.push(['ChatGPT text estimate', usd(cost.chatgpt.usd), 'Estimated visible text only']);
    if (codex && cost.codex.cacheSavedUsd > 0) rows.push(['Cache read discount', usd(cost.codex.cacheSavedUsd), 'Compared with uncached input']);
    if (codex && cost.review.totalTokens) rows.push(['Internal review estimate',
      cost.review.pricedTokens ? usd(cost.review.usd) : 'Unavailable',
      cost.review.pricedTokens ? 'Separate from the headline' : 'No published matching model rate']);
    metrics('cost-grid', rows);
    const sections = [];
    if (codex && cost.codex.totalTokens) sections.push('Codex: ' + percent(cost.codex.pricedTokens / cost.codex.totalTokens) + ' of recorded tokens priced.');
    if (chatgpt && cost.chatgpt.totalTokens) sections.push('ChatGPT: ' + percent(cost.chatgpt.pricedTokens / cost.chatgpt.totalTokens) + ' of estimated text tokens priced.');
    if (codex && cost.review.totalTokens) sections.push('Internal review: ' + percent(cost.review.pricedTokens / cost.review.totalTokens) + ' priced separately.');
    set('price-coverage', sections.join(' ') + ' Unpriced models or missing token breakdowns are excluded.');
    set('price-date', dateText(cost.checked));
    byId('price-link').href = cost.pricingUrl;
    if (cost.chaiCups >= 1) {
      storyStat('chai-hero', number(cost.chaiCups), 'cups of chai');
      set('chai-copy', 'What if you spent that whole API bill at the chai stall instead?');
      metrics('chai-grid', [['Days of chai', number(Math.floor(cost.chaiCups / 2)), 'Two cups a day'],
        ['Plates of biryani', number(cost.biryanis)], ['Movie tickets', number(cost.movieTickets)]]);
      set('chai-note', 'We converted the API estimate to about INR ' + number(cost.rupees) + ' at INR ' + cost.chai.inrPerUsd + ' per US dollar on ' + dateText(cost.chai.rateDate) + '. We priced a chai at INR ' + cost.chai.priceInr + ', a biryani at INR 150 and a movie ticket at INR 200. Each comparison uses the whole amount.');
      byId('chai-rate-link').href = cost.chai.rateUrl;
      makeChaiCups();
    }
  }

  visible('habits', !!s.words);
  if (s.words) {
    const w = s.words;
    metrics('habits-grid', [
      ['Quick approvals', number(w.goOn), 'Short replies like "go on", "yes" and "continue".'],
      ['Still broken', number(w.stillBroken), 'Prompts with trouble-shooting phrases.'],
      ['ALL CAPS prompts', number(w.yells), 'The keyboard heard you.'],
      ['Swear words', number(w.swears), w.swears ? 'Debugging can be a journey.' : 'Remarkably civil.'],
      ...(codex ? [['Interrupted turns', number(t.interruptions), 'You had a better idea.']] : []),
      ...(chatgpt ? [['Regenerations and edits', number(t.regenerations + t.edits), 'One more version, please.']] : []),
    ]);
  }
  storyStat('movies-hero', number(f.movies), 'movies');
  set('movies-copy', 'At two hours per movie, that is what your recorded active time could have fit.');
  const comparisons = [
    ['Longest break', number(f.longestBreak.days) + ' days', 'Between recorded active days'],
    ...(codex ? [['Shell tool calls', number(f.shellCalls)],
      ['Codex working time', duration(t.workMs)], ['Internal reviews', number(t.internalReviews)],
      ['Delegated sub-agents', number(t.agents)],
      ['Context compactions', number(s.activities.ContextCompaction ?? 0)]] : []),
  ];
  if (s.words) comparisons.push(['Words typed', number(s.words.total)],
    ['Words written by AI', number(s.words.assistantWords)],
    ['80,000-word novels typed', (f.novelsTyped ?? 0).toFixed(1)]);
  metrics('comparisons-grid', comparisons);
  set('comparisons-note', 'Active time adds short gaps between messages. Parallel sessions can overlap. Word and movie comparisons are illustrative.');
  set('outro-title', year ? "That's your " + year + ', wrapped.' : "That's your year, wrapped.");
}

const namespace = 'http://www.w3.org/2000/svg';
function svgNode(tag, attributes = {}, text = null) {
  const node = document.createElementNS(namespace, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  if (text != null) node.textContent = text;
  return node;
}

function dataTable(labels, values) {
  const details = element('details');
  details.append(element('summary', 'View chart data'));
  const table = element('table', null, 'chart-table');
  const head = element('thead');
  const header = element('tr');
  for (const label of ['Period', 'Count']) {
    const th = element('th', label);
    th.scope = 'col';
    header.append(th);
  }
  head.append(header);
  const body = element('tbody');
  labels.forEach((label, i) => {
    const row = element('tr');
    row.append(element('td', label), element('td', number(values[i])));
    body.append(row);
  });
  table.append(head, body);
  details.append(table);
  return details;
}

function barChart(id, labels, values, title, { labelEvery = 1 } = {}) {
  if (!values.length || !values.some(value => value > 0)) {
    byId(id).replaceChildren(element('p', 'No data for this chart.', 'note'));
    return;
  }
  const width = 720;
  const height = 230;
  const left = 48;
  const bottom = 196;
  const max = Math.max(...values, 1);
  const step = (width - left - 12) / values.length;
  const svg = svgNode('svg', { viewBox: '0 0 720 230', role: 'img', 'aria-label': title, class: 'chart' });
  svg.append(svgNode('title', {}, title));
  for (let i = 0; i <= 4; i++) {
    const y = bottom - i * 42;
    svg.append(svgNode('line', { x1: left, x2: width - 10, y1: y, y2: y, class: 'gridline' }));
    svg.append(svgNode('text', { x: left - 6, y: y + 4, 'text-anchor': 'end' }, compact(max * i / 4)));
  }
  values.forEach((value, i) => {
    const x = left + i * step + step * .12;
    const barHeight = value ? Math.max(2, value / max * 168) : 0;
    const bar = svgNode('rect', { x, y: bottom - barHeight, width: step * .76, height: barHeight, rx: 2,
      class: 'bar' + (value === max ? ' highlight' : '') });
    bar.append(svgNode('title', {}, labels[i] + ': ' + number(value)));
    svg.append(bar);
    if (i % labelEvery === 0) {
      svg.append(svgNode('text', { x: x + step * .38, y: 216, 'text-anchor': 'middle' }, labels[i]));
    }
  });
  byId(id).replaceChildren(svg, dataTable(labels, values));
}

function weekChart(weekday, weekend) {
  const total = weekday + weekend;
  if (!total) {
    byId('week-chart').replaceChildren(element('p', 'No weekday or weekend activity.', 'note'));
    return;
  }
  const weekdayWidth = weekday / total * 1000;
  const svg = svgNode('svg', { viewBox: '0 0 1000 46', class: 'chart week-band', role: 'img',
    'aria-label': 'Weekdays ' + percent(weekday / total) + ', weekends ' + percent(weekend / total) });
  svg.append(svgNode('rect', { x: 0, y: 0, width: 1000, height: 46, class: 'rank-background' }));
  if (weekday) svg.append(svgNode('rect', { x: 0, y: 0, width: weekdayWidth, height: 46, class: 'week-fill weekday-fill' }));
  if (weekend) svg.append(svgNode('rect', { x: weekdayWidth, y: 0, width: 1000 - weekdayWidth, height: 46, class: 'week-fill weekend-fill' }));
  const legend = element('div', null, 'week-legend');
  for (const [label, value] of [['Weekdays', weekday], ['Weekends', weekend]]) {
    const item = element('span');
    item.append(element('strong', percent(value / total)), element('span', label));
    legend.append(item);
  }
  byId('week-chart').replaceChildren(svg, legend, dataTable(['Weekdays', 'Weekends'], [weekday, weekend]));
}

function heatmap(activity, range) {
  const end = Date.parse(range.until + 'T00:00:00Z');
  const first = Math.max(Date.parse(range.since + 'T00:00:00Z'), end - 365 * 86400000);
  if (!Number.isFinite(first) || !Number.isFinite(end) || end < first) return element('p', 'No daily data.', 'note');
  const startDay = new Date(first).getUTCDay();
  const days = Math.round((end - first) / 86400000) + 1;
  const weeks = Math.ceil((days + startDay) / 7);
  const svg = svgNode('svg', { viewBox: '0 0 ' + (weeks * 13 + 44) + ' 112', role: 'img',
    'aria-label': 'Calendar showing daily message activity', class: 'chart' });
  svg.append(svgNode('title', {}, 'Daily messages in the last ' + days + ' days of the selected range'));
  const maximum = Math.max(1, ...Object.values(activity));
  for (let i = 0; i < days; i++) {
    const date = new Date(first + i * 86400000).toISOString().slice(0, 10);
    const value = activity[date] ?? 0;
    const offset = i + startDay;
    const level = value ? Math.min(4, Math.max(1, Math.ceil(value / maximum * 4))) : 0;
    const rect = svgNode('rect', {
      x: 38 + Math.floor(offset / 7) * 13, y: 13 + offset % 7 * 13, width: 11, height: 11, rx: 1,
      class: 'heat-' + level,
    });
    rect.append(svgNode('title', {}, dateText(date) + ': ' + number(value) + ' messages'));
    svg.append(rect);
  }
  ['Sun', 'Tue', 'Thu', 'Sat'].forEach((label, i) =>
    svg.append(svgNode('text', { x: 0, y: 22 + i * 26 }, label)));
  const wrapper = element('div');
  wrapper.append(svg, element('p', 'Lighter cells indicate fewer messages. Showing ' + days + ' calendar days.', 'note'));
  const entries = Object.entries(activity).filter(([date]) => Date.parse(date + 'T00:00:00Z') >= first)
    .sort(([a], [b]) => a.localeCompare(b));
  if (entries.length) wrapper.append(dataTable(entries.map(([date]) => date), entries.map(([, value]) => value)));
  return wrapper;
}

function ranking(id, items) {
  if (!items?.length) {
    byId(id).replaceChildren(element('p', 'No data available.', 'note'));
    return;
  }
  const max = Math.max(1, ...items.map(item => item.count));
  const list = element('ol', null, 'rank-list');
  const more = element('ol', null, 'rank-list');
  for (const [i, { name, count }] of items.entries()) {
    const row = element('li');
    const caption = element('span', null, 'rank-name');
    caption.append(element('small', String(i + 1).padStart(2, '0')), element('span', name));
    const meter = svgNode('svg', { viewBox: '0 0 1000 10', preserveAspectRatio: 'none', class: 'rank-track', 'aria-hidden': 'true' });
    meter.append(svgNode('rect', { x: 0, y: 0, width: 1000, height: 10, class: 'rank-background' }),
      svgNode('rect', { x: 0, y: 0, width: Math.max(0, count / max * 1000), height: 10, class: 'rank-fill' }));
    row.append(caption, element('strong', number(count)), meter);
    (i < 5 ? list : more).append(row);
  }
  if (items.length <= 5) byId(id).replaceChildren(list);
  else {
    const details = element('details');
    details.append(element('summary', 'Show ' + (items.length - 5) + ' more'), more);
    byId(id).replaceChildren(list, details);
  }
}

function render(source) {
  const s = source === 'both' ? REPORT : REPORT.sources[source];
  const t = s.totals;
  const codex = source !== 'chatgpt';
  const chatgpt = source !== 'codex';
  const year = s.range.since.slice(0, 4) === s.range.until.slice(0, 4) ? s.range.since.slice(0, 4) : '';
  const sourceName = source === 'both' ? 'Codex & ChatGPT' : source === 'codex' ? 'Codex' : 'ChatGPT';
  set('brand-year', year);
  byId('title').replaceChildren(element('span', year ? 'Your ' + year + ' with ' : 'Your year with '),
    element('span', sourceName, 'title-highlight'));
  set('range', dateText(s.range.since) + ' - ' + dateText(s.range.until));
  const empty = !s.daysActive && !t.sessions && !t.conversations && !t.agents && !t.internalReviews;
  set('intro-copy', empty ? 'No activity was available for this selection.' :
    number(s.daysActive) + ' active days. ' + number(t.prompts) + ' prompts.');
  byId('explore-link').href = empty ? '#coverage' : (s.first.codex || s.first.chatgpt ? '#started' : '#glance');
  set('explore-label', empty ? 'View data coverage' : 'Scroll or press');
  visible('empty', empty);
  visible('chapters', !empty);
  set('empty-copy', source === 'chatgpt' ? 'No ChatGPT activity was available for these dates. Add an export to include your conversations.' :
    'There is no available activity in this date range. Try a different source or date range.');
  visible('chatgpt-hint', chatgpt && !REPORT.coverage.chatgptFiles);

  const firsts = [];
  for (const [name, first] of [['Codex', codex && s.first.codex], ['ChatGPT', chatgpt && s.first.chatgpt]]) {
    if (!first) continue;
    const block = element('div', null, 'milestone');
    block.append(element('p', 'First recorded ' + (name === 'Codex' ? 'Codex session' : 'ChatGPT conversation'), 'milestone-label'),
      element('p', dateText(first), 'milestone-date'));
    const yearNumber = year ? Number(year) - Number(first.slice(0, 4)) + 1 : 0;
    if (yearNumber > 0) block.append(element('p', 'Calendar year ' + yearNumber + ' with ' + name, 'milestone-copy'));
    firsts.push(block);
  }
  byId('firsts').replaceChildren(...firsts);
  visible('started', firsts.length > 0);
  durationStat('glance-hero', t.activeMs);
  set('pace', 'Across ' + number(s.daysActive) + ' active days' + (s.oneDayIn ?
    '. You used AI about one day in ' + Math.max(1, Math.round(s.oneDayIn)) + '.' : '.'));
  const glance = [['Prompts', number(t.prompts)]];
  if (codex) glance.push(['Codex sessions', number(t.sessions)], ['Projects', number(t.projects)], ['Delegated sub-agents', number(t.agents)]);
  if (chatgpt) glance.push(['ChatGPT conversations', number(t.conversations)]);
  if (source === 'both') glance.push(['Days using both', number(s.bothDays)]);
  metrics('glance-grid', glance);

  const tokenRows = [];
  if (codex) tokenRows.push(['Measured Codex tokens', compact(t.measuredTokens), number(t.measuredTokens) + ' measured tokens']);
  if (chatgpt) tokenRows.push(['Estimated ChatGPT tokens', compact(t.estimatedTokens), number(t.estimatedTokens) + ' estimated tokens']);
  metrics('tokens-grid', tokenRows);
  const measuredBooks = Math.round(t.measuredTokens / 750000);
  const estimatedBooks = Math.round(t.estimatedTokens / 750000);
  const books = [];
  if (codex && measuredBooks > 0) books.push('Codex usage is roughly ' + number(measuredBooks) + ' copies of War and Peace.');
  if (chatgpt && estimatedBooks > 0) books.push('Estimated ChatGPT usage is roughly ' + number(estimatedBooks) + ' copies of War and Peace.');
  set('token-comparison', books.length ? books.join(' ') : 'Every prompt and reply contributes to your total.');
  metrics('token-details', [
    ...(codex ? [['Cached input tokens', number(t.cachedInputTokens)], ['Reasoning output tokens', number(t.reasoningTokens)],
      ['Internal review tokens', number(t.internalReviewTokens)]] : []),
    ...(chatgpt ? [['Estimated input tokens', number(t.estimatedInputTokens)], ['Estimated output tokens', number(t.estimatedOutputTokens)]] : []),
  ]);

  const favorite = hourText(s.favoriteHour);
  const [hour, period] = favorite.split(' ');
  storyStat('rhythm-hero', hour, period ?? '', false);
  set('rhythm-copy', s.favoriteHour == null ? 'There was no prompt timing data available.' :
    'Your favorite hour. You were still at it past midnight on ' + number(s.lateNights) + ' nights.');
  metrics('rhythm-grid', [['Nighttime prompt share', percent(s.nightShare)], ['Weekend message share', percent(s.weekendShare)]]);
  barChart('hour-chart', Array.from({ length: 24 }, (_, h) => hourText(h)), s.hours, 'Prompts by local hour', { labelEvery: 4 });
  weekChart(s.weekdayMessages, s.weekendMessages);
  storyStat('streak-hero', number(s.longestStreak.days), s.longestStreak.days === 1 ? 'day in a row' : 'days in a row');
  const streakEnd = s.longestStreak.end;
  const streakStart = streakEnd && s.longestStreak.days ? new Date(Date.parse(streakEnd + 'T00:00:00Z') - (s.longestStreak.days - 1) * 86400000).toISOString().slice(0, 10) : null;
  set('streak-copy', streakStart ? dateText(streakStart) + ' to ' + dateText(streakEnd) + ' without missing a day.' : 'No active-day streak in this range.');
  metrics('streak-grid', [['Busiest month', monthText(s.busiestMonth?.month)], ['Biggest day', s.busiestDay ? dateText(s.busiestDay.date) : 'Unavailable'],
    ['Messages on biggest day', number(s.busiestDay?.messages)]]);
  const months = Object.entries(s.months);
  barChart('month-chart', months.map(([m]) => m), months.map(([, n]) => n), 'Messages per month', { labelEvery: Math.max(1, Math.ceil(months.length / 9)) });
  byId('activity-chart').replaceChildren(heatmap(s.activity, s.range));

  visible('tools-panel', codex);
  visible('codex-models-panel', codex);
  visible('chatgpt-models-panel', chatgpt);
  ranking('tools-list', s.tools);
  ranking('codex-models', s.models.codex);
  ranking('chatgpt-models', s.models.chatgpt);
  visible('projects', codex && t.projects > 0);
  ranking('projects-list', s.projects);

  const deep = s.longestSession;
  if (deep) durationStat('deep-work-hero', deep.durationMs);
  else storyStat('deep-work-hero', 'Unavailable', '', false);
  metrics('deep-work-grid', [['Messages in that session', number(deep?.messages)],
    ...(codex ? [['Recorded Codex working time', duration(t.workMs)], ['Longest individual Codex turn', duration(t.longestTurnMs)]] : [])]);
  set('deep-work-copy', deep ? 'Your longest ' + (deep.source === 'chatgpt' ? 'ChatGPT conversation' : 'Codex session') + ' had activity starting on ' + dateText(deep.date) + ' in this range.' : 'Timing data was unavailable.');

  const activityLabels = {
    CommandExecution: 'Commands executed', FileChange: 'File change records', ImageView: 'Images viewed',
    ImageGeneration: 'Images generated', WebSearch: 'Web searches', McpToolCall: 'MCP calls',
    ContextCompaction: 'Context compactions', CollabAgentToolCall: 'Agent collaboration calls', Sleep: 'Sleep records',
    images: 'Image messages', voice: 'Voice messages', attachments: 'Attachments', customGpt: 'Custom GPT messages',
  };
  const activityRows = Object.entries(s.activities).filter(([, n]) => n > 0).map(([key, n]) => [activityLabels[key] ?? key, number(n)]);
  if (codex && t.internalReviews) activityRows.push(['Internal reviews', number(t.internalReviews)]);
  visible('activity', activityRows.length > 0 || s.clients.length > 0 || s.efforts.length > 0);
  metrics('activities-grid', activityRows);
  visible('clients-panel', codex && s.clients.length > 0);
  visible('efforts-panel', codex && s.efforts.length > 0);
  ranking('clients-list', s.clients);
  ranking('efforts-list', s.efforts);

  const manners = [];
  if (s.words) manners.push(['Please', number(s.words.please)], ['Thanks', number(s.words.thanks)], ['Sorry', number(s.words.sorry)],
    ['Words typed', number(s.words.total)], ['Assistant words', number(s.words.assistantWords)]);
  if (codex) manners.push(['Interrupted turns', number(t.interruptions)]);
  if (chatgpt) manners.push(['Regenerations', number(t.regenerations)], ['Prompt edits', number(t.edits)]);
  visible('words-disabled', !s.words);
  metrics('manners-grid', manners);

  const rangeText = values => values.map(v => v.toLocaleString('en-US', { maximumSignificantDigits: 3 })).join(' and ');
  visible('footprint', !!s.footprint);
  if (s.footprint) {
    const carFactor = s.footprintSources.car.co2gPerKm;
    const { water, co2 } = s.footprint;
    set('water-title', 'Somewhere between ' + rangeText(water) + ' litres of water.');
    set('footprint-copy', 'For ' + number(t.responses) + ' replies, we estimate between ' + rangeText(co2) + ' kg of CO₂e. At the high end, here’s what that looks like.');
    metrics('footprint-grid', [['Water for', number(Math.round(water[1] * 5)), 'Cups of tea'],
      ['Emissions from driving', rangeText([co2[1] * 1000 / carFactor]) + ' km', 'In a petrol car']]);
    const links = Object.values(s.footprintSources).map(({ label, url }) => {
      const li = element('li');
      const a = element('a', label);
      if (typeof url === 'string' && url.startsWith('https://')) a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.append(a);
      return li;
    });
    byId('footprint-sources').replaceChildren(...links);
  }
  set('personality-name', s.personality.name);
  set('personality-reason', s.personality.reason);
  currentStats = s;
  renderExtras(s, codex, chatgpt, year);
  void refreshCard();

  const c = s.coverage;
  const coverage = [];
  if (codex) coverage.push(['Codex files found', number(c.codexFiles)], ['Unreadable Codex files', number(c.codexUnreadable)],
    ['Skipped Codex lines', number(c.skippedLines)], ['Archived session-days reused', number(c.archivedDays)],
    ['SQLite snapshots available', number(c.sqliteSnapshots)]);
  if (chatgpt) coverage.push(['ChatGPT export files processed', number(c.chatgptFiles)], ['Unreadable export files', number(c.chatgptUnreadable)],
    ['Skipped conversations', number(c.skippedConversations)]);
  metrics('coverage-grid', coverage);
  set('coverage-copy', s.firstDate ? 'Available activity within this range runs from ' + dateText(s.firstDate) + ' to ' + dateText(s.lastDate) + '.' : 'No activity dates are available for this selection.');
  document.title = 'Your ' + (year ? year + ' ' : '') + sourceName + ' Wrapped';
  for (const button of document.querySelectorAll('[data-source]')) button.setAttribute('aria-pressed', String(button.dataset.source === source));
  refreshMotion();
  refreshStoryNavigation();
}

let storyNavigation = null;
function refreshStoryNavigation() {
  if (storyNavigation) storyNavigation();
}

function initStoryNavigation() {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
  const nav = byId('story-nav');
  const previous = byId('story-prev');
  const next = byId('story-next');
  let pages = [];
  let index = 0;
  let queued = false;
  function update() {
    queued = false;
    document.body.dataset.atTop = String((window.scrollY ?? 0) < 4);
    pages = [...document.querySelectorAll('main .chapter')].filter(page => page.id && !page.closest('[hidden]'));
    if (!pages.length) return;
    const target = window.innerHeight * .48;
    let distance = Infinity;
    for (let i = 0; i < pages.length; i++) {
      const rect = pages[i].getBoundingClientRect();
      const gap = target < rect.top ? rect.top - target : target > rect.bottom ? target - rect.bottom : 0;
      if (gap < distance) { index = i; distance = gap; }
    }
    set('story-position', (index + 1) + ' / ' + pages.length);
    previous.disabled = index === 0;
    next.disabled = index === pages.length - 1;
  }
  storyNavigation = () => {
    if (!queued) {
      queued = true;
      window.requestAnimationFrame(update);
    }
  };
  previous.addEventListener('click', () => pages[index - 1]?.scrollIntoView({ block: 'start' }));
  next.addEventListener('click', () => pages[index + 1]?.scrollIntoView({ block: 'start' }));
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.target.closest('input, select, textarea, [contenteditable], [role="slider"]')) return;
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step || !pages[index]) return;
    const rect = pages[index].getBoundingClientRect();
    if ((event.key === 'ArrowDown' && rect.bottom > window.innerHeight + 2) ||
        (event.key === 'ArrowUp' && rect.top < -2)) return;
    event.preventDefault();
    if (!event.repeat) pages[index + step]?.scrollIntoView({ block: 'start' });
  });
  window.addEventListener('scroll', storyNavigation, { passive: true });
  window.addEventListener('resize', storyNavigation);
  nav.hidden = false;
  storyNavigation();
}

for (const button of document.querySelectorAll('[data-source]')) button.addEventListener('click', () => render(button.dataset.source));
initThemePicker();
initShareCard();
initBirthday();
initStoryNavigation();
const hasCodex = REPORT.totals.sessions || REPORT.totals.agents || REPORT.totals.internalReviews;
const hasChatGPT = REPORT.totals.conversations;
render(hasCodex && !hasChatGPT ? 'codex' : hasChatGPT && !hasCodex ? 'chatgpt' : 'both');
