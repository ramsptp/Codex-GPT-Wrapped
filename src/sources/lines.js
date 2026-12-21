import fs from 'node:fs';
import { createZstdDecompress } from 'node:zlib';

// Limit the bytes retained for a single record, including across stream chunks.
export async function* readLines(file, { maxLineBytes = 8 * 1024 * 1024, onSkip = () => {} } = {}) {
  const source = fs.createReadStream(file);
  const input = file.endsWith('.zst') ? source.pipe(createZstdDecompress()) : source;
  if (input !== source) source.on('error', error => input.destroy(error));
  let chunks = [];
  let size = 0;
  let skipped = false;
  try {
    for await (const buffer of input) {
      let start = 0;
      while (start < buffer.length) {
        const newline = buffer.indexOf(10, start);
        const end = newline < 0 ? buffer.length : newline;
        if (!skipped) {
          size += end - start;
          if (size > maxLineBytes) {
            chunks = [];
            skipped = true;
            onSkip();
          } else {
            chunks.push(buffer.subarray(start, end));
          }
        }
        if (newline >= 0) {
          if (!skipped && size) yield Buffer.concat(chunks, size).toString('utf8');
          chunks = [];
          size = 0;
          skipped = false;
        }
        start = end + 1;
      }
    }
    if (!skipped && size) yield Buffer.concat(chunks, size).toString('utf8');
  } finally {
    source.destroy();
    input.destroy();
  }
}
