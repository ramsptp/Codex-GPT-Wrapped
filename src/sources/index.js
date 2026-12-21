import { findCodexDirs, listSessionFiles } from '../find.js';
import { readCodexSession } from './codex.js';
import { readCodexProjection } from './codex-projection.js';

export async function loadCodex(options = {}) {
  const { dirs, checked } = findCodexDirs(options);
  const sessions = new Map();
  let files = 0;
  let unreadable = 0;
  const projections = [];
  for (const dir of dirs) {
    if (options.projection !== false) {
      const projection = await readCodexProjection(dir);
      if (projection) projections.push(projection);
    }
    for (const file of listSessionFiles(dir)) {
      files++;
      try {
        const result = await readCodexSession(file, options);
        if (!result.id) continue;
        const previous = sessions.get(result.id);
        const score = session => Object.values(session.days).reduce((sum, day) =>
          sum + day.prompts + day.responses + day.replies + day.turns, 0);
        if (!previous || score(result) > score(previous)) sessions.set(result.id, result);
      } catch {
        unreadable++;
      } finally {
        options.onFile?.();
      }
    }
  }
  return { checked, sessions: [...sessions.values()], files, unreadable, projections };
}
export { loadChatGPT, summarizeConversation } from './chatgpt.js';
