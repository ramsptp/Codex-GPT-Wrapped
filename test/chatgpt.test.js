import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { loadChatGPT, summarizeConversation } from '../src/sources/chatgpt.js';
import { readJsonArray } from '../src/sources/json-array.js';

const seconds = 1796558400;
function node(id, parent, children, role, text, metadata = {}, time = seconds) {
  return { id, parent, children, message: role ? {
    id, author: { role }, create_time: time, content: { content_type: 'text', parts: [text] },
    metadata,
  } : null };
}
function conversation() {
  return {
    id: 'conversation-id', title: 'SECRET_TITLE', current_node: 'visible',
    create_time: seconds, update_time: (seconds + 30) * 1000,
    mapping: {
      root: node('root', null, ['hidden'], null),
      hidden: node('hidden', 'root', ['user'], 'system', 'SECRET_SYSTEM'),
      user: node('user', 'hidden', ['discarded', 'visible'], 'user', 'please thanks SECRET_USER'),
      discarded: node('discarded', 'user', [], 'assistant', 'SECRET_REGEN'),
      visible: node('visible', 'user', [], 'assistant', 'SECRET_REPLY', { model_slug: 'gpt-4o' }, (seconds + 30) * 1000),
    },
  };
}

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wrapped-chatgpt-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

function zip(files, zip64 = false) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBytes = Buffer.from(name);
    const raw = Buffer.from(content);
    const compressed = deflateRawSync(raw);
    const checksum = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50);
    directory.writeUInt16LE(20, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(8, 10);
    directory.writeUInt32LE(checksum, 16);
    directory.writeUInt32LE(zip64 ? 0xffffffff : compressed.length, 20);
    directory.writeUInt32LE(zip64 ? 0xffffffff : raw.length, 24);
    directory.writeUInt16LE(nameBytes.length, 28);
    directory.writeUInt32LE(zip64 ? 0xffffffff : offset, 42);
    let extra = Buffer.alloc(0);
    if (zip64) {
      extra = Buffer.alloc(28);
      extra.writeUInt16LE(1);
      extra.writeUInt16LE(24, 2);
      extra.writeBigUInt64LE(BigInt(raw.length), 4);
      extra.writeBigUInt64LE(BigInt(compressed.length), 12);
      extra.writeBigUInt64LE(BigInt(offset), 20);
      directory.writeUInt16LE(extra.length, 30);
    }
    locals.push(local, nameBytes, compressed);
    central.push(directory, nameBytes, extra);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  const count = Object.keys(files).length;
  end.writeUInt16LE(zip64 ? 0xffff : count, 8);
  end.writeUInt16LE(zip64 ? 0xffff : count, 10);
  end.writeUInt32LE(zip64 ? 0xffffffff : directory.length, 12);
  end.writeUInt32LE(zip64 ? 0xffffffff : offset, 16);
  if (!zip64) return Buffer.concat([...locals, directory, end]);
  const zip64End = Buffer.alloc(56);
  zip64End.writeUInt32LE(0x06064b50);
  zip64End.writeBigUInt64LE(44n, 4);
  zip64End.writeBigUInt64LE(BigInt(count), 24);
  zip64End.writeBigUInt64LE(BigInt(count), 32);
  zip64End.writeBigUInt64LE(BigInt(directory.length), 40);
  zip64End.writeBigUInt64LE(BigInt(offset), 48);
  const locator = Buffer.alloc(20);
  locator.writeUInt32LE(0x07064b50);
  locator.writeBigUInt64LE(BigInt(offset + directory.length), 8);
  locator.writeUInt32LE(1, 16);
  return Buffer.concat([...locals, directory, zip64End, locator, end]);
}

test('uses only the selected conversation branch and estimates tokens', () => {
  const summary = summarizeConversation(conversation());
  const day = Object.values(summary.days)[0];
  assert.equal(summary.tokenSource, 'estimated');
  assert.equal(day.prompts, 1);
  assert.equal(day.replies, 1);
  assert.equal(day.regenerations, 1);
  assert.equal(day.estimatedInputTokens, Math.ceil('please thanks SECRET_USER'.length / 4));
  assert.equal(day.estimatedOutputTokens, Math.ceil('SECRET_REPLY'.length / 4));
  assert.equal(day.words.please, 1);
  assert.equal(day.models['gpt-4o'], day.estimatedOutputTokens);
  assert.equal(day.timestamps[1] - day.timestamps[0], 30000);
  assert.doesNotMatch(JSON.stringify(summary), /SECRET/);
});

test('rejects cyclic or missing selected paths', () => {
  const cyclic = conversation();
  cyclic.mapping.root.parent = 'visible';
  assert.equal(summarizeConversation(cyclic), null);
  cyclic.current_node = 'missing';
  assert.equal(summarizeConversation(cyclic), null);
});

test('counts edited prompts and visible multimodal messages without hidden metadata', () => {
  const input = conversation();
  input.mapping.hidden.children.push('edited');
  input.mapping.edited = node('edited', 'hidden', [], 'user', 'SECRET_EDIT');
  input.mapping.visible.children = ['image'];
  input.mapping.image = node('image', 'visible', ['internal'], 'assistant', '', { gizmo_id: 'SECRET_GPT' }, seconds + 40);
  input.mapping.image.message.content.parts = [{ content_type: 'image_asset_pointer', asset_pointer: 'SECRET_ASSET' }];
  input.mapping.internal = node('internal', 'image', [], 'assistant', 'SECRET_HIDDEN', {
    is_visually_hidden_from_conversation: true,
  }, seconds + 50);
  input.current_node = 'internal';
  const summary = summarizeConversation(input);
  const day = Object.values(summary.days)[0];
  assert.equal(day.edits, 1);
  assert.equal(day.replies, 2);
  assert.equal(day.activities.images, 1);
  assert.equal(day.activities.customGpt, 1);
  assert.doesNotMatch(JSON.stringify(summary), /SECRET/);
});

test('streams chunk boundaries, escaped strings, and skips oversized conversations', async () => {
  const source = JSON.stringify([{ text: 'x'.repeat(1000) }, { text: 'x } [ " \\ é' }]);
  const bytes = Buffer.from(source);
  const chunks = Array.from(bytes, b => Buffer.from([b]));
  let skipped = 0;
  const objects = [];
  for await (const object of readJsonArray(Readable.from(chunks), { maxObjectChars: 100, onSkip: () => skipped++ })) objects.push(object);
  assert.equal(skipped, 1);
  assert.deepEqual(objects, [{ text: 'x } [ " \\ é' }]);
});

test('reads split export files, deduplicates conversations and ignores other data', async t => {
  const dir = await fixture(t);
  await fs.writeFile(path.join(dir, 'conversations-001.json'), JSON.stringify([conversation()]));
  await fs.writeFile(path.join(dir, 'conversations-002.json'), JSON.stringify([conversation()]));
  await fs.writeFile(path.join(dir, 'user.json'), 'SECRET_PROFILE');
  const result = await loadChatGPT(dir, { words: false });
  assert.equal(result.files, 2);
  assert.equal(result.unreadable, 0);
  assert.equal(result.conversations.length, 1);
  assert.equal(Object.values(result.conversations[0].days)[0].words.total, 0);
  assert.doesNotMatch(JSON.stringify(result), /SECRET/);
});

for (const zip64 of [false, true]) {
  test(`streams ${zip64 ? 'ZIP64' : 'ZIP'} exports without extracting private files`, async t => {
    const dir = await fixture(t);
    const file = path.join(dir, 'example.zip');
    await fs.writeFile(file, zip({
      'export/conversations.json': JSON.stringify([conversation()]),
      'export/user.json': 'SECRET_PROFILE',
    }, zip64));
    const result = await loadChatGPT(file);
    assert.equal(result.files, 1);
    assert.equal(result.unreadable, 0);
    assert.equal(result.conversations.length, 1);
    assert.deepEqual(await fs.readdir(dir), ['example.zip']);
    assert.doesNotMatch(JSON.stringify(result), /SECRET/);
  });
}

test('a malformed export does not contribute partially parsed conversations', async t => {
  const dir = await fixture(t);
  const file = path.join(dir, 'conversations.json');
  await fs.writeFile(file, '[' + JSON.stringify(conversation()) + ',');
  const result = await loadChatGPT(file);
  assert.equal(result.unreadable, 1);
  assert.equal(result.conversations.length, 0);
});
