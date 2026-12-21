import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ACTIVITY_TYPES = ['commandExecution', 'fileChange', 'imageView', 'imageGeneration',
  'webSearch', 'mcpToolCall', 'contextCompaction', 'collabAgentToolCall', 'sleep'];

// The projection database is optional. Its committed snapshot can lag the rollout
// files, so these figures are returned separately for coverage-aware enrichment.
export async function readCodexProjection(dir) {
  const file = path.join(dir, 'thread_history_1.sqlite');
  let db;
  try {
    if (!fs.lstatSync(file).isFile()) return null;
    const { DatabaseSync } = await import('node:sqlite');
    const url = pathToFileURL(file);
    url.searchParams.set('immutable', '1');
    db = new DatabaseSync(url.href, { readOnly: true });
    const turns = db.prepare(`
      SELECT thread_id AS id, COUNT(*) AS turns, COUNT(duration_ms) AS timedTurns,
        COALESCE(SUM(duration_ms), 0) AS workMs, COALESCE(MAX(duration_ms), 0) AS longestTurnMs
      FROM thread_turns GROUP BY thread_id
    `).all();
    const placeholders = ACTIVITY_TYPES.map(() => '?').join(', ');
    const activity = db.prepare(`
      SELECT thread_id AS id, item_type AS type, COUNT(*) AS count
      FROM thread_items WHERE item_type IN (${placeholders})
      GROUP BY thread_id, item_type
    `).all(...ACTIVITY_TYPES);
    return { turns, activity };
  } catch {
    return null;
  } finally {
    db?.close();
  }
}
