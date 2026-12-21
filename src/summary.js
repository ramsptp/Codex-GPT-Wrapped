const number = value => Math.round(value).toLocaleString('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const time = ms => {
  const minutes = Math.round(ms / 60000);
  return minutes < 60 ? minutes + 'm' : Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm';
};

// History labels can contain terminal escape sequences or line breaks.
const label = value => String(value).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '');

export function formatSummary(s, color = false) {
  const t = s.totals;
  const paint = (code, text) => color ? '\x1b[' + code + 'm' + text + '\x1b[0m' : text;
  const title = text => paint('1;36', text);
  const { since, until } = s.range;
  const year = since.slice(0, 4);
  const period = since === year + '-01-01' && until === year + '-12-31' ? year : since + ' to ' + until;
  const codex = t.sessions || t.agents || t.internalReviews;
  const product = codex && t.conversations ? 'Codex & ChatGPT' : codex ? 'Codex' : 'ChatGPT';
  if (!codex && !t.conversations) return 'No activity for ' + period + '. Try --year or a different date range.';
  const lines = ['', title('  ✦ Your ' + period + ' with ' + product), ''];
  const row = (key, value) => lines.push('  ' + paint('90', key.padEnd(21)) + value);
  if (codex) row('Codex sessions', number(t.sessions));
  if (t.conversations) row('ChatGPT chats', number(t.conversations));
  row('Prompts', number(t.prompts));
  if (codex) row('Codex tokens', compact.format(t.measuredTokens) + ' measured');
  if (t.conversations) row('ChatGPT tokens', compact.format(t.estimatedTokens) + ' estimated');
  row('Active days', number(s.daysActive));
  row('Active time', time(t.activeMs));
  row('Longest streak', s.longestStreak.days + (s.longestStreak.days === 1 ? ' day' : ' days'));
  if (s.longestSession) row('Longest session', time(s.longestSession.durationMs));
  if (s.busiestMonth) row('Busiest month', new Date(s.busiestMonth.month + '-01T00:00:00Z')
    .toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
  const h = s.favoriteHour;
  if (h != null) row('Favorite hour', (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'));
  if (t.projects) row('Projects', number(t.projects));
  if (t.agents) row('Sub-agent sessions', number(t.agents));
  if (t.internalReviews) row('Internal reviews', number(t.internalReviews));
  if (s.words?.please) row('Said “please”', number(s.words.please));
  if (s.limits.samples) row('Limits reached', number(s.limits.exhaustedWindows) + ' observed windows');
  if (s.costs.usd > 0) {
    row('API estimate', s.costs.usd.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) +
      (s.costs.chaiCups ? '  ≈ ' + number(s.costs.chaiCups) + ' cups of chai' : ''));
  }
  function ranking(heading, entries, unit, format = number) {
    if (!entries.length) return;
    lines.push('', paint('1', '  ' + heading));
    const top = entries.slice(0, 5).map(({ name, count }) => [label(name), format(count)]);
    const width = Math.min(32, Math.max(18, ...top.map(([name]) => name.length)));
    const digits = Math.max(...top.map(([, count]) => count.length));
    top.forEach(([name, count], i) => {
      const short = name.length > width ? name.slice(0, width - 1) + '…' : name;
      lines.push('  ' + paint('90', (i + 1) + '. ') + short.padEnd(width) + '  ' + count.padStart(digits) + ' ' + unit);
    });
  }
  ranking('Top tools', s.tools, 'calls');
  ranking('Top projects', s.projects, 'messages');
  ranking('Codex models', s.models.codex, 'tokens', v => compact.format(v));
  ranking('ChatGPT models', s.models.chatgpt, 'estimated tokens', v => compact.format(v));
  lines.push('', '  You are ' + title(s.personality.name), '  ' + s.personality.reason, '');
  return lines.join('\n');
}

export function startProgress(stream) {
  let files = 0, chats = 0, frame = 0;
  const start = Date.now();
  const draw = () => {
    const elapsed = Math.floor((Date.now() - start) / 1000);
    const counts = [files && number(files) + ' Codex files', chats && number(chats) + ' chats'].filter(Boolean);
    const text = '  ' + '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'[frame++ % 10] + ' Reading history  ' + elapsed + 's  ' + counts.join(' · ');
    stream.write('\r\x1b[2K' + text.slice(0, Math.max(1, (stream.columns || 80) - 1)));
  };
  draw();
  const timer = setInterval(draw, 100);
  timer.unref();
  return {
    file() { files++; },
    chat() { chats++; },
    stop() { clearInterval(timer); stream.write('\r\x1b[2K'); },
  };
}
