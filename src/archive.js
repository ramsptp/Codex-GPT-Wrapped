import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { emptyDay } from './merge.js';

export const ARCHIVE_VERSION = 1;
export const defaultArchivePath = (home = os.homedir()) => path.join(home, '.wrappedcodex', 'archive.json');
const HASH = /^[a-f0-9]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const LABEL = /^[a-zA-Z0-9_.:/ -]{1,120}$/;
const finite = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;

function cleanDay(raw) {
  const day = emptyDay();
  for (const [key, value] of Object.entries(day)) {
    if (typeof value === 'number') day[key] = finite(raw?.[key]);
    else if (key === 'hours') day.hours = day.hours.map((_, i) => finite(raw?.hours?.[i]));
    else if (key === 'words') {
      for (const k of Object.keys(value)) day.words[k] = finite(raw?.words?.[k]);
    } else {
      for (const [label, n] of Object.entries(raw?.[key] ?? {})) {
        if ((key === 'limitHits' ? HASH.test(label) : LABEL.test(label)) && !Object.hasOwn(Object.prototype, label)) day[key][label] = finite(n);
      }
    }
  }
  return day;
}

function cleanSession(raw) {
  if (!raw || !HASH.test(raw.id) || raw.source !== 'codex' || !['session', 'agent', 'review'].includes(raw.kind)) return null;
  return {
    id: raw.id, source: 'codex', kind: raw.kind,
    projectId: HASH.test(raw.projectId ?? '') ? raw.projectId : null,
    startedDate: DATE.test(raw.startedDate ?? '') ? raw.startedDate : null,
    client: LABEL.test(raw.client ?? '') ? raw.client : 'unknown',
    tokenSource: ['responses', 'cumulative', 'none'].includes(raw.tokenSource) ? raw.tokenSource : 'none',
    days: Object.fromEntries(Object.entries(raw.days ?? {}).filter(([date]) => DATE.test(date))
      .map(([date, day]) => [date, cleanDay(day)])),
  };
}

export function readArchive(file) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw.version !== ARCHIVE_VERSION || !Array.isArray(raw.sessions)) return null;
    return { version: ARCHIVE_VERSION, sessions: raw.sessions.map(cleanSession).filter(Boolean) };
  } catch {
    return null;
  }
}

export function writeArchive(file, merged) {
  const sessions = merged.sessions.map(cleanSession).filter(Boolean);
  const value = { version: ARCHIVE_VERSION, sessions };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
  return { sessions: sessions.length, days: sessions.reduce((sum, s) => sum + Object.keys(s.days).length, 0) };
}
