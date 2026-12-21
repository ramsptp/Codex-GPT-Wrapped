import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadCodex, loadChatGPT } from './sources/index.js';
import { readArchive, writeArchive, defaultArchivePath } from './archive.js';
import { mergeSources } from './merge.js';
import { computeStats } from './stats.js';
import { formatSummary } from './summary.js';

const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const HELP = [
  'wrappedcodex - A local year in review for Codex and ChatGPT',
  '',
  'Usage: wrappedcodex [options]',
  '       wrappedcodex save [options]',
  '',
  '  --year <yyyy>         calendar year (default: this year)',
  '  --since <date>        first date, YYYY-MM-DD',
  '  --until <date>        last date, YYYY-MM-DD',
  '  --codex-dir <path>    Codex data folder (alias: --dir)',
  '  --chatgpt <path>      ChatGPT export folder, JSON or ZIP',
  '  --hide-projects       anonymize project names',
  '  --no-words            skip word counts',
  '  --no-archive          neither read nor update the Codex archive',
  '  --json                print aggregate statistics as JSON',
  '  -h, --help            show help',
  '  -v, --version         show version',
  '',
  'The HTML report and share card are in development.',
  'Independent project, unaffiliated with OpenAI.',
].join('\n');

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function resolveRange(options, now = new Date()) {
  const year = options.year ?? String(now.getFullYear());
  if (!/^\d{4}$/.test(year)) return { error: '--year must be a four-digit year.' };
  const since = options.since ?? year + '-01-01';
  const until = options.until ?? year + '-12-31';
  if (!validDate(since) || !validDate(until)) return { error: 'Dates must be valid YYYY-MM-DD calendar dates.' };
  if (since > until) return { error: '--since cannot be after --until.' };
  return { since, until };
}

function discoverChatGPT() {
  try {
    if (fs.readdirSync(process.cwd(), { withFileTypes: true })
      .some(entry => entry.isFile() && /^conversations(?:[-_]?\d+)?\.json$/i.test(entry.name))) return process.cwd();
  } catch { /* The current directory may no longer be accessible. */ }
  return null;
}

export async function main(args, { stdout = console.log, stderr = console.error, archivePath = defaultArchivePath() } = {}) {
  let parsed;
  try {
    parsed = parseArgs({
      args, allowPositionals: true,
      options: {
        help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
        year: { type: 'string' }, since: { type: 'string' }, until: { type: 'string' },
        'codex-dir': { type: 'string' }, dir: { type: 'string' }, chatgpt: { type: 'string' },
        'hide-projects': { type: 'boolean' }, 'no-words': { type: 'boolean' },
        json: { type: 'boolean' }, 'no-archive': { type: 'boolean' },
      },
    });
  } catch {
    stderr('Unsupported arguments. Run wrappedcodex --help.');
    return 1;
  }
  const { values: options, positionals } = parsed;
  if (options.help) { stdout(HELP); return 0; }
  if (options.version) { stdout(version); return 0; }
  const command = positionals[0] ?? 'show';
  if (positionals.length > 1 || !['show', 'save'].includes(command)) {
    stderr('Unsupported command. Run wrappedcodex --help.');
    return 1;
  }
  if (command === 'save' && options['no-archive']) {
    stderr('save requires the archive to be enabled.');
    return 1;
  }
  const range = resolveRange(options);
  if (range.error) { stderr(range.error); return 1; }
  const words = !options['no-words'];
  const chatgptPath = command === 'save' ? null : options.chatgpt ?? discoverChatGPT();
  const archive = options['no-archive'] ? null : readArchive(archivePath);
  const [codex, chatgpt] = await Promise.all([
    loadCodex({ dir: options['codex-dir'] ?? options.dir, words }),
    loadChatGPT(chatgptPath, { words }),
  ]);
  if (command !== 'save' && !chatgptPath) stderr(
    'To include ChatGPT, request your data export in ChatGPT Settings > Data controls > Export data, then run wrappedcodex --chatgpt <path-to-export>. Your Codex stats are available now.'
  );
  if (chatgptPath && !chatgpt.files) stderr('No ChatGPT conversation export files found at the supplied path.');
  const merged = mergeSources(codex, chatgpt, archive, { words });
  if (!merged.sessions.length) {
    stderr('No history found. Codex folders checked:\n' + codex.checked.map(dir => '  ' + path.resolve(dir)).join('\n'));
    return 1;
  }
  let saved;
  if (!options['no-archive'] && merged.sessions.some(s => s.source === 'codex')) {
    try { saved = writeArchive(archivePath, merged); }
    catch { stderr('Could not update the local Codex archive.'); }
  }
  if (command === 'save') {
    if (!saved) return 1;
    stdout('Saved ' + saved.sessions + ' Codex sessions across ' + saved.days + ' session-days.');
    return 0;
  }
  const stats = computeStats(merged, { ...range, hideProjects: !!options['hide-projects'], words });
  stdout(options.json ? JSON.stringify(stats, null, 2) : formatSummary(stats));
  return 0;
}
