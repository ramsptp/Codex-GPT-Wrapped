const format = value => Math.round(value).toLocaleString('en-US');
const time = value => value < 3600000 ? format(value / 60000) + ' min' : (value / 3600000).toFixed(1) + ' hr';

export function formatSummary(stats) {
  const t = stats.totals;
  return [
    'Codex & GPT Wrapped',
    stats.range.since + ' to ' + stats.range.until,
    '',
    format(t.sessions) + ' Codex sessions | ' + format(t.conversations) + ' ChatGPT conversations',
    format(t.agents) + ' sub-agent sessions | ' + format(t.internalReviews) + ' internal reviews',
    format(stats.daysActive) + ' active days | ' + time(t.activeMs) + ' active time',
    format(t.measuredTokens) + ' measured Codex tokens | ' + format(t.estimatedTokens) + ' estimated ChatGPT tokens',
    stats.personality.name + ' - ' + stats.personality.reason,
  ].join('\n');
}
