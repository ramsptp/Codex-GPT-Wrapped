import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadCodex, loadChatGPT } from './sources/index.js';
import { readArchive, writeArchive, defaultArchivePath } from './archive.js';
import { mergeSources } from './merge.js';
import { computeStats } from './stats.js';
import { formatSummary, startProgress } from './summary.js';
import { buildReport, STYLES } from './report.js';
import { normalizeStyle } from './themes.js';
import { openInBrowser } from './open.js';

const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const HELP = [
  'wrappedgpt - A local year in review for Codex and ChatGPT',
  '',
  'Usage: wrappedgpt [options]',
  '       wrappedgpt save [options]',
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
  '  --out <file>          save the HTML report to this file',
  '  --no-open             save the report without opening a browser',
  '  --style <name>        initial theme (' + STYLES.join(', ') + ')',
  '  -h, --help            show help',
  '  -v, --version         show version',
  '',
  'Includes a local PNG share card and five visual themes.',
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

export function defaultReportPath({ since, until }, archivePath = defaultArchivePath()) {
  const year = since.slice(0, 4);
  const wholeYear = since === year + '-01-01' && until === year + '-12-31';
  const name = wholeYear ? year : since + '_to_' + until;
  return path.join(path.dirname(archivePath), 'wrapped-' + name + '.html');
}

function withinDirectory(file, directory) {
  const relative = path.relative(path.resolve(directory), file);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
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
        out: { type: 'string' }, 'no-open': { type: 'boolean' },
        style: { type: 'string' },
      },
    });
  } catch {
    stderr('Unsupported arguments. Run wrappedgpt --help.');
    return 1;
  }
  const { values: options, positionals } = parsed;
  if (options.help) { stdout(HELP); return 0; }
  if (options.version) { stdout(version); return 0; }
  const command = positionals[0] ?? 'show';
  if (positionals.length > 1 || !['show', 'save'].includes(command)) {
    stderr('Unsupported command. Run wrappedgpt --help.');
    return 1;
  }
  if (command === 'save' && options['no-archive']) {
    stderr('save requires the archive to be enabled.');
    return 1;
  }
  const range = resolveRange(options);
  if (range.error) { stderr(range.error); return 1; }
  let style;
  try { style = normalizeStyle(options.style); }
  catch (error) { stderr(error.message); return 1; }
  const words = !options['no-words'];
  const chatgptPath = command === 'save' ? null : options.chatgpt ?? discoverChatGPT();
  const terminal = !options.json && process.stdout.isTTY && process.stderr.isTTY && process.env.TERM !== 'dumb';
  const progress = terminal ? startProgress(process.stderr) : null;
  let codex, chatgpt, merged;
  try {
    const archive = options['no-archive'] ? null : readArchive(archivePath);
    [codex, chatgpt] = await Promise.all([
      loadCodex({ dir: options['codex-dir'] ?? options.dir, words, onFile: progress?.file }),
      loadChatGPT(chatgptPath, { words, onChat: progress?.chat }),
    ]);
    merged = mergeSources(codex, chatgpt, archive, { words });
  } finally {
    progress?.stop();
  }
  if (chatgptPath && !chatgpt.files) stderr('No ChatGPT conversation export files found at the supplied path.');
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
  if (options.json) {
    stdout(JSON.stringify(stats, null, 2));
    return 0;
  }
  stdout(formatSummary(stats, terminal && !process.env.NO_COLOR));
  const output = path.resolve(options.out ?? defaultReportPath(range, archivePath));
  const protectedDirs = [...codex.checked];
  if (chatgptPath) {
    try {
      if (fs.statSync(chatgptPath).isDirectory()) protectedDirs.push(chatgptPath);
    } catch { /* No export was available at this path. */ }
  }
  if (path.extname(output).toLowerCase() !== '.html' ||
      protectedDirs.some(dir => withinDirectory(output, dir))) {
    stderr('Choose an HTML output path outside the Codex and ChatGPT data folders.');
    return 1;
  }
  try {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, buildReport(stats, { style }));
  } catch {
    stderr('Could not save the HTML report.');
    return 1;
  }
  stdout('  Report saved to ' + output);
  if (!chatgptPath) stderr('\n  Add ChatGPT via Settings > Data controls > Export data.\n  Run npx wrappedgpt --chatgpt "path/to/export.zip"');
  if (!options['no-open']) openInBrowser(output);
  return 0;
}
