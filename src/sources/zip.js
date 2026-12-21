import fs from 'node:fs';
import { open } from 'node:fs/promises';
import { createInflateRaw, crc32 } from 'node:zlib';

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_END = 0x06064b50;
const LOCAL = 0x04034b50;

function integer(buffer, offset) {
  const n = Number(buffer.readBigUInt64LE(offset));
  if (!Number.isSafeInteger(n)) throw new Error('ZIP offset exceeds safe integer range');
  return n;
}

async function read(handle, length, position) {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, position);
  if (bytesRead !== length) throw new Error('Truncated ZIP');
  return buffer;
}

export async function zipEntries(file) {
  const handle = await open(file, 'r');
  try {
    const { size } = await handle.stat();
    const length = Math.min(size, 65557);
    const tail = await read(handle, length, size - length);
    let end = -1;
    for (let i = length - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === EOCD && i + 22 + tail.readUInt16LE(i + 20) === length) {
        end = i;
        break;
      }
    }
    if (end < 0) throw new Error('ZIP central directory not found');
    if (tail.readUInt16LE(end + 4) || tail.readUInt16LE(end + 6)) throw new Error('Multi-disk ZIP unsupported');
    let count = tail.readUInt16LE(end + 10);
    let centralSize = tail.readUInt32LE(end + 12);
    let offset = tail.readUInt32LE(end + 16);
    if (count === 0xffff || centralSize === 0xffffffff || offset === 0xffffffff) {
      const locator = await read(handle, 20, size - length + end - 20);
      if (locator.readUInt32LE(0) !== ZIP64_LOCATOR || locator.readUInt32LE(4) || locator.readUInt32LE(16) !== 1)
        throw new Error('Invalid ZIP64 locator');
      const zip64 = await read(handle, 56, integer(locator, 8));
      if (zip64.readUInt32LE(0) !== ZIP64_END || zip64.readUInt32LE(16) || zip64.readUInt32LE(20))
        throw new Error('Unsupported ZIP64 layout');
      count = integer(zip64, 32);
      centralSize = integer(zip64, 40);
      offset = integer(zip64, 48);
    }
    const limit = offset + centralSize;
    if (limit > size || count > Math.floor(centralSize / 46)) throw new Error('Invalid ZIP directory bounds');
    const entries = [];
    for (let i = 0; i < count; i++) {
      if (offset + 46 > limit) throw new Error('Invalid central directory entry');
      const header = await read(handle, 46, offset);
      if (header.readUInt32LE(0) !== CENTRAL) throw new Error('Invalid central directory signature');
      const nameLength = header.readUInt16LE(28);
      const extraLength = header.readUInt16LE(30);
      const commentLength = header.readUInt16LE(32);
      const next = offset + 46 + nameLength + extraLength + commentLength;
      if (next > limit) throw new Error('Invalid central directory entry size');
      const data = await read(handle, nameLength + extraLength, offset + 46);
      const name = data.subarray(0, nameLength).toString('utf8');
      const extra = data.subarray(nameLength);
      let compressed = header.readUInt32LE(20);
      let uncompressed = header.readUInt32LE(24);
      let localOffset = header.readUInt32LE(42);
      if (compressed === 0xffffffff || uncompressed === 0xffffffff || localOffset === 0xffffffff) {
        let found = false;
        for (let j = 0; j + 4 <= extra.length;) {
          const type = extra.readUInt16LE(j);
          const len = extra.readUInt16LE(j + 2);
          const end = j + 4 + len;
          if (end > extra.length) throw new Error('Invalid ZIP64 extra field');
          if (type === 1) {
            const fields = extra.subarray(j + 4, end);
            let cursor = 0;
            if (uncompressed === 0xffffffff) { uncompressed = integer(fields, cursor); cursor += 8; }
            if (compressed === 0xffffffff) { compressed = integer(fields, cursor); cursor += 8; }
            if (localOffset === 0xffffffff) localOffset = integer(fields, cursor);
            found = true;
            break;
          }
          j = end;
        }
        if (!found) throw new Error('Missing ZIP64 extra field');
      }
      entries.push({ name, compressed, uncompressed, localOffset, method: header.readUInt16LE(10),
        flags: header.readUInt16LE(8), crc: header.readUInt32LE(16) });
      offset = next;
    }
    return entries;
  } finally {
    await handle.close();
  }
}

export async function* streamZipEntry(file, entry) {
  if ((entry.flags & 1) || ![0, 8].includes(entry.method)) throw new Error('Unsupported ZIP compression or encryption');
  const handle = await open(file, 'r');
  let start;
  try {
    const header = await read(handle, 30, entry.localOffset);
    if (header.readUInt32LE(0) !== LOCAL || header.readUInt16LE(8) !== entry.method)
      throw new Error('Invalid ZIP local header');
    start = entry.localOffset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
    if (start + entry.compressed > (await handle.stat()).size) throw new Error('Invalid ZIP data bounds');
  } finally {
    await handle.close();
  }
  if (!entry.compressed) {
    if (entry.uncompressed || entry.crc) throw new Error('Invalid empty ZIP entry');
    return;
  }
  const source = fs.createReadStream(file, { start, end: start + entry.compressed - 1 });
  const input = entry.method === 8 ? source.pipe(createInflateRaw()) : source;
  if (input !== source) source.on('error', error => input.destroy(error));
  let size = 0;
  let checksum = 0;
  try {
    for await (const chunk of input) {
      size += chunk.length;
      if (size > entry.uncompressed) throw new Error('ZIP entry exceeds declared size');
      checksum = crc32(chunk, checksum);
      yield chunk;
    }
    if (size !== entry.uncompressed || checksum !== entry.crc) throw new Error('ZIP entry integrity check failed');
  } finally {
    input.destroy();
    source.destroy();
  }
}
