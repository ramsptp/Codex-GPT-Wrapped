import { createHash } from 'node:crypto';

function validWindow(window) {
  return window && Number.isFinite(window.used_percent) && window.used_percent >= 0;
}

// Quota telemetry is repeated on many responses and across sessions. A stable
// reset timestamp plus limit and duration identifies one exhausted window.
export function rateLimitSnapshot(snapshot) {
  const hits = Object.create(null);
  if (!snapshot || typeof snapshot !== 'object') return { observed: false, hits };
  let observed = false;
  for (const window of [snapshot.primary, snapshot.secondary, snapshot.individual_limit]) {
    if (!validWindow(window)) continue;
    observed = true;
    if (window.used_percent < 100 || !Number.isFinite(window.resets_at) ||
        !Number.isFinite(window.window_minutes) || window.window_minutes <= 0) continue;
    const reset = Math.floor(window.resets_at > 1e12 ? window.resets_at / 1000 : window.resets_at);
    const limit = typeof snapshot.limit_id === 'string' ? snapshot.limit_id : 'default';
    const key = createHash('sha256').update(JSON.stringify([limit, window.window_minutes, reset])).digest('hex');
    hits[key] = window.window_minutes;
  }
  return { observed, hits };
}
