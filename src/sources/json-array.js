import { StringDecoder } from 'node:string_decoder';

// Parse one top-level conversation at a time, even if the export is one long line.
// Oversized individual conversations are skipped without retaining their contents.
export async function* readJsonArray(input, { maxObjectChars = 32 * 1024 * 1024, onSkip = () => {} } = {}) {
  const decoder = new StringDecoder('utf8');
  let started = false;
  let finished = false;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  let chunks = [];
  let size = 0;
  let skipped = false;
  let needValue = true;
  let allowEnd = true;

  function* scan(text) {
    let start = depth ? 0 : -1;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (!depth) {
        if (/\s/.test(c) || (!started && c === '\ufeff')) continue;
        if (!started && c === '[') { started = true; continue; }
        if (finished || !started) throw new Error('Invalid conversation array');
        if (c === ']' && allowEnd) { finished = true; continue; }
        if (c === ',' && !needValue) { needValue = true; allowEnd = false; continue; }
        if (c !== '{' || !needValue) throw new Error('Invalid conversation entry');
        depth = 1;
        start = i;
        continue;
      }
      if (quoted) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === '"') quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === '{' || c === '[') depth++;
      else if (c === '}' || c === ']') depth--;

      if (depth === 0) {
        append(text.slice(start, i + 1));
        if (!skipped) {
          let value;
          try { value = JSON.parse(chunks.join('')); }
          catch { throw new Error('Invalid conversation JSON'); }
          yield value;
        }
        chunks = [];
        size = 0;
        skipped = false;
        start = -1;
        needValue = false;
        allowEnd = true;
      }
    }
    if (depth && start >= 0) append(text.slice(start));
  }

  function append(piece) {
    if (skipped) return;
    size += piece.length;
    if (size > maxObjectChars) {
      skipped = true;
      chunks = [];
      onSkip();
    } else chunks.push(piece);
  }

  for await (const bytes of input) yield* scan(decoder.write(bytes));
  yield* scan(decoder.end());
  if (!finished || depth) throw new Error('Incomplete conversation array');
}
