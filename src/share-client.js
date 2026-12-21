const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;
let currentTheme = 'precision';
let currentStats = null;
let photo = null;
let photoRequest = 0;
let cardRequest = 0;

function badgeUrl(id, theme) {
  const svg = BADGES[id] ?? BADGES.collaborator;
  const colors = { ink: theme.primary, accent: theme.accent, soft: theme.soft, paper: theme.paper };
  const markup = svg.replace(/\{(ink|accent|soft|paper)\}/g, (_, key) => colors[key]);
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Image could not be decoded.'));
    image.src = url;
  });
}

// Explicit allowlist: the canvas never receives conversation titles, projects,
// identifiers, tool arguments, paths, or the report's full statistics object.
function cardModel(stats) {
  const t = stats.totals;
  const codex = stats.source !== 'chatgpt';
  const chatgpt = stats.source !== 'codex';
  const product = codex && chatgpt ? 'Codex & GPT' : codex ? 'Codex' : 'ChatGPT';
  const year = stats.range.since.slice(0, 4) === stats.range.until.slice(0, 4) ? stats.range.since.slice(0, 4) : null;
  const sessions = [];
  if (codex) sessions.push(number(t.sessions) + ' Codex');
  if (chatgpt) sessions.push(number(t.conversations) + ' ChatGPT');
  const tokens = [];
  if (codex) tokens.push(compact(t.measuredTokens) + ' measured');
  if (chatgpt) tokens.push(compact(t.estimatedTokens) + ' estimated');
  return {
    product, title: year ? 'My ' + year + ' ' + product + ' Wrapped' : 'My ' + product + ' Wrapped',
    period: year ? 'Local edition / ' + year : stats.range.since + ' to ' + stats.range.until,
    personality: { id: stats.personality.id, name: stats.personality.name, reason: stats.personality.reason },
    metrics: [
      { label: 'Active time', values: [duration(t.activeMs)] },
      { label: 'Active days', values: [number(stats.daysActive)] },
      { label: 'Prompts', values: [number(t.prompts)] },
      { label: codex && chatgpt ? 'Sessions / chats' : codex ? 'Codex sessions' : 'Conversations', values: sessions },
      { label: 'Tokens', values: tokens },
      { label: 'Longest streak', values: [number(stats.longestStreak.days) + ' days'] },
    ],
  };
}

function font(ctx, family, size, weight = 600) {
  ctx.font = weight + ' ' + size + 'px "' + family + '", sans-serif';
}

function fit(ctx, value, width, family, size, minimum = 20, weight = 600) {
  let chosen = size;
  font(ctx, family, chosen, weight);
  while (ctx.measureText(value).width > width && chosen > minimum) {
    font(ctx, family, --chosen, weight);
  }
  let result = value;
  if (ctx.measureText(value).width > width) {
    const chars = Array.from(value);
    while (chars.length && ctx.measureText(chars.join('') + '…').width > width) chars.pop();
    result = chars.join('') + '…';
  }
  return result;
}

function wrap(ctx, value, width, maxLines) {
  const words = value.split(/\s+/);
  const lines = [];
  let row = '';
  for (const word of words) {
    const candidate = row ? row + ' ' + word : word;
    if (row && ctx.measureText(candidate).width > width) {
      lines.push(row);
      row = word;
      if (lines.length >= maxLines) break;
    } else row = candidate;
  }
  if (lines.length < maxLines && row) lines.push(row);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    let chars = Array.from(lines.at(-1));
    while (chars.length && ctx.measureText(chars.join('') + '…').width > width) chars.pop();
    lines[lines.length - 1] = chars.join('') + '…';
  }
  return lines;
}

function line(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function frame(ctx, theme, id) {
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 3;
  if (id === 'precision') {
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(54, 54, 972, 1242);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(54, 54, 62, 7);
  } else if (id === 'blueprint') {
    ctx.save();
    ctx.globalAlpha = .55;
    for (let x = 40; x < CARD_WIDTH; x += 40) line(ctx, x, 0, x, CARD_HEIGHT, theme.line);
    for (let y = 40; y < CARD_HEIGHT; y += 40) line(ctx, 0, y, CARD_WIDTH, y, theme.line);
    ctx.restore();
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 2;
    ctx.strokeRect(54, 54, 972, 1242);
    for (const [x, y] of [[54, 54], [1026, 54], [54, 1296], [1026, 1296]]) {
      line(ctx, x - 13, y, x + 13, y, theme.primary, 2);
      line(ctx, x, y - 13, x, y + 13, theme.primary, 2);
    }
  } else if (id === 'zine') {
    ctx.fillStyle = theme.soft;
    ctx.fillRect(63, 63, 970, 1240);
    ctx.fillStyle = theme.paper;
    ctx.fillRect(52, 52, 970, 1240);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(52, 52, 970, 14);
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 5;
    ctx.strokeRect(52, 52, 970, 1240);
  } else if (id === 'phosphor') {
    ctx.save();
    ctx.globalAlpha = .07;
    for (let y = 0; y < CARD_HEIGHT; y += 7) line(ctx, 0, y, CARD_WIDTH, y, theme.primary);
    ctx.restore();
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(55, 55, 970, 1240);
    for (const [x, y, dx, dy] of [[55, 55, 1, 1], [1025, 55, -1, 1], [55, 1295, 1, -1], [1025, 1295, -1, -1]]) {
      line(ctx, x, y, x + 36 * dx, y, theme.primary, 4);
      line(ctx, x, y, x, y + 36 * dy, theme.primary, 4);
    }
  } else {
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(54, 54, 972, 1242);
    line(ctx, 54, 54, 1026, 54, theme.accent, 6);
  }
}

function drawPhoto(ctx, image, x, y, size, theme) {
  const w = image.width || image.naturalWidth;
  const h = image.height || image.naturalHeight;
  if (!w || !h) return;
  const crop = Math.min(w, h);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(image, (w - crop) / 2, (h - crop) / 2, crop, crop, x, y, size, size);
  ctx.restore();
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCard(ctx, model, theme, id, badge, name, avatar, hideFooter = false) {
  ctx.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  frame(ctx, theme, id);
  const x = 92;
  const width = 896;

  ctx.fillStyle = theme.accentText ?? theme.accent;
  font(ctx, theme.mono, 20, 600);
  ctx.fillText(model.period.toUpperCase(), x, 105);
  const titleWidth = avatar ? 750 : width;
  font(ctx, theme.display, 58, 700);
  const titleLines = wrap(ctx, model.title, titleWidth, 2);
  ctx.fillStyle = theme.primary;
  titleLines.forEach((text, i) => ctx.fillText(fit(ctx, text, titleWidth, theme.display, 58, 40, 700), x, 177 + i * 68));
  if (avatar) drawPhoto(ctx, avatar, 870, 105, 108, theme);
  if (name) {
    ctx.fillStyle = theme.muted;
    ctx.fillText(fit(ctx, name, width, theme.body, 27, 20, 600), x, 280);
  }
  line(ctx, x, 308, x + width, 308, theme.primary, 2);

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.accentText ?? theme.accent;
  font(ctx, theme.mono, 19, 600);
  ctx.fillText('YOUR AI PERSONALITY', 540, 350);
  ctx.drawImage(badge, 422, 370, 236, 236);
  ctx.fillStyle = theme.primary;
  ctx.fillText(fit(ctx, model.personality.name, width, theme.display, 74, 42, 700), 540, 670);
  font(ctx, theme.body, 25, 500);
  ctx.fillStyle = theme.muted;
  const reason = wrap(ctx, model.personality.reason, 820, 2);
  reason.forEach((text, i) => ctx.fillText(fit(ctx, text, 820, theme.body, 25, 20, 500), 540, 712 + i * 33));

  ctx.textAlign = 'left';
  const gridY = 778;
  const gap = 12;
  const cellW = (width - gap * 2) / 3;
  const cellH = hideFooter ? 222 : 171;
  model.metrics.forEach((metric, i) => {
    const cx = x + (i % 3) * (cellW + gap);
    const cy = gridY + Math.floor(i / 3) * (cellH + gap);
    const textY = cy + (cellH - 171) / 2;
    const highlighted = id === 'zine' && (i === 1 || i === 4);
    ctx.fillStyle = highlighted ? theme.soft : theme.panel;
    ctx.fillRect(cx, cy, cellW, cellH);
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = id === 'zine' ? 2.5 : 1.3;
    ctx.strokeRect(cx, cy, cellW, cellH);
    ctx.fillStyle = theme.muted;
    ctx.fillText(fit(ctx, metric.label.toUpperCase(), cellW - 28, theme.mono, 17, 12, 600), cx + 14, textY + 29);
    ctx.fillStyle = theme.primary;
    const multi = metric.values.length > 1;
    metric.values.forEach((value, j) => {
      const family = multi ? theme.mono : theme.display;
      const size = multi ? 29 : 48;
      const available = cellW - 28;
      ctx.fillText(fit(ctx, value, available, family, size, 17, 700), cx + 14, textY + (multi ? 76 + j * 43 : 105));
    });
  });
  if (hideFooter) return;
  line(ctx, x, 1162, x + width, 1162, theme.primary, 2);
  const command = 'npx wrappedgpt';
  font(ctx, theme.mono, 23, 600);
  const commandWidth = ctx.measureText(command).width + 28;
  ctx.fillStyle = theme.primary;
  ctx.fillRect(x, 1192, commandWidth, 44);
  ctx.fillStyle = theme.onPrimary;
  ctx.fillText(command, x + 14, 1221);
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'right';
  const repo = 'github.com/ramsptp/Codex-GPT-Wrapped';
  ctx.fillText(fit(ctx, repo, width - commandWidth - 22, theme.mono, 19, 14, 500), x + width, 1220);
  ctx.textAlign = 'left';
}

async function refreshCard() {
  if (!currentStats) return;
  const request = ++cardRequest;
  const theme = THEMES[currentTheme];
  const id = currentTheme;
  const model = cardModel(currentStats);
  const canvas = byId('share-canvas');
  const button = byId('download-card');
  button.disabled = true;
  const imageUrl = badgeUrl(model.personality.id, theme);
  byId('personality-badge').src = imageUrl;
  byId('personality-badge').alt = model.personality.name + ' emblem';
  try {
    const [badge] = await Promise.all([
      loadImage(imageUrl),
      document.fonts ? Promise.allSettled([
        document.fonts.load('700 60px "' + theme.display + '"'),
        document.fonts.load('500 25px "' + theme.body + '"'),
        document.fonts.load('600 20px "' + theme.mono + '"'),
      ]) : Promise.resolve(),
    ]);
    if (request !== cardRequest) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    drawCard(ctx, model, theme, id, badge, byId('share-name').value.trim(), photo, byId('hide-footer').checked);
    canvas.setAttribute('aria-label', model.title + ', ' + model.personality.name);
    button.disabled = false;
  } catch {
    if (request === cardRequest) set('card-status', 'Could not render the card in this browser.');
  }
}

function setTheme(value, { persist = true } = {}) {
  if (!Object.hasOwn(THEMES, value)) return;
  currentTheme = value;
  document.body.dataset.theme = value;
  for (const button of document.querySelectorAll('[data-theme-pick]')) {
    button.setAttribute('aria-pressed', String(button.dataset.themePick === value));
  }
  if (persist) {
    try { localStorage.setItem('wrappedgpt-style', value); } catch { /* Local files may deny storage. */ }
  }
  void refreshCard();
}

function initThemePicker() {
  for (const [id, theme] of Object.entries(THEMES)) {
    const button = element('button');
    button.type = 'button';
    button.dataset.themePick = id;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', theme.name + ' theme');
    button.title = theme.name;
    const swatch = element('span', null, 'swatch');
    swatch.setAttribute('aria-hidden', 'true');
    button.append(swatch, element('span', theme.name));
    button.addEventListener('click', () => setTheme(id));
    byId('theme-picker').append(button);
  }
  let saved;
  try { saved = localStorage.getItem('wrappedgpt-style'); } catch { /* Local storage is optional. */ }
  // Read #style= and #shot= by hand: the page may run where URLSearchParams and location are missing.
  const hash = typeof location !== 'undefined' && typeof location.hash === 'string' ? location.hash.slice(1) : '';
  const param = key => hash.split('&').map(part => part.split('=')).find(([k]) => k === key)?.[1] ?? null;
  const asked = param('style');
  setTheme(Object.hasOwn(THEMES, asked) ? asked : REPORT_STYLE ?? (Object.hasOwn(THEMES, saved) ? saved : 'precision'), { persist: false });
  // #shot=<section id> shows just that section, for the README screenshots. Harmless otherwise.
  const shot = param('shot');
  if (shot && document.getElementById(shot)?.classList.contains('chapter')) {
    document.documentElement.classList.add('shot');
    for (const chapter of document.querySelectorAll('.chapter')) {
      if (chapter.id !== shot) chapter.style.display = 'none';
    }
    window.scrollTo(0, 0);
  }
}

async function choosePhoto(file) {
  const request = ++photoRequest;
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 25 * 1024 * 1024) {
    set('card-status', 'Choose a PNG, JPEG, WebP or GIF image up to 25 MB.');
    byId('share-photo').value = '';
    return;
  }
  try {
    let image;
    if (typeof createImageBitmap === 'function') image = await createImageBitmap(file);
    else {
      const url = URL.createObjectURL(file);
      try { image = await loadImage(url); } finally { URL.revokeObjectURL(url); }
    }
    if (request !== photoRequest) { image.close?.(); return; }
    photo?.close?.();
    photo = image;
    visible('remove-photo', true);
    set('card-status', 'Photo added locally.');
    await refreshCard();
  } catch {
    if (request === photoRequest) set('card-status', 'Could not read that photo. Try another image.');
  }
}

function initShareCard() {
  byId('hide-footer').addEventListener('change', () => { void refreshCard(); });
  byId('share-name').addEventListener('input', () => { void refreshCard(); });
  byId('share-photo').addEventListener('change', event => { void choosePhoto(event.target.files?.[0]); });
  byId('remove-photo').addEventListener('click', () => {
    photoRequest++;
    photo?.close?.();
    photo = null;
    byId('share-photo').value = '';
    visible('remove-photo', false);
    set('card-status', 'Photo removed.');
    void refreshCard();
  });
  byId('download-card').addEventListener('click', () => {
    const canvas = byId('share-canvas');
    const source = currentStats.source;
    const style = currentTheme;
    canvas.toBlob(blob => {
      if (!blob) { set('card-status', 'Could not encode a PNG.'); return; }
      const url = URL.createObjectURL(blob);
      const link = element('a');
      link.href = url;
      link.download = 'wrappedgpt-' + source + '-' + style + '.png';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      set('card-status', 'PNG download started.');
    }, 'image/png');
  });
}
