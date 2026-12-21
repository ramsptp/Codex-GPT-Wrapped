import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { emptyWords, addWords, countWords, countAssistantWords } from '../words.js';
import { addPrice } from '../prices.js';
import { readJsonArray } from './json-array.js';
import { zipEntries, streamZipEntry } from './zip.js';

const CONVERSATIONS_FILE = /^conversations(?:[-_]?\d+)?\.json$/i;

function timestamp(value) {
  if (!Number.isFinite(value) || value <= 0) return null;
  const ms = value < 1e12 ? value * 1000 : value;
  return Number.isFinite(new Date(ms).getTime()) ? ms : null;
}

function localDay(ms) {
  const date = new Date(ms);
  const pad = n => String(n).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

function newDay() {
  return {
    prompts: 0, replies: 0, responses: 0, regenerations: 0, edits: 0,
    estimatedInputTokens: 0, estimatedOutputTokens: 0,
    words: emptyWords(), hours: Array(24).fill(0), timestamps: [],
    models: Object.create(null),
    activities: { images: 0, voice: 0, attachments: 0, customGpt: 0 },
  };
}

function modelLabel(value) {
  return typeof value === 'string' && /^(?:gpt[-_\w.]*|o[0-9][-\w.]*|chatgpt[-\w.]*|text-davinci[-\w.]*|dall-e[-\w.]*)$/i.test(value) &&
    value.length <= 80 ? value : 'unknown';
}

function roleOf(message) {
  if (!message || message.metadata?.is_visually_hidden_from_conversation ||
      message.metadata?.is_hidden || message.metadata?.is_user_system_message ||
      (message.recipient && message.recipient !== 'all')) return null;
  const role = message.author?.role;
  return ['user', 'assistant'].includes(role) ? role : null;
}

function messageContent(message) {
  const content = message.content ?? {};
  const parts = Array.isArray(content.parts) ? content.parts : [];
  const text = [];
  let images = 0;
  let voice = 0;
  for (const part of parts) {
    if (typeof part === 'string') text.push(part);
    else if (part && typeof part === 'object') {
      if (typeof part.text === 'string') text.push(part.text);
      if (part.content_type === 'image_asset_pointer') images++;
      if (part.content_type === 'audio_asset_pointer' || part.content_type === 'audio_transcription') voice++;
    }
  }
  if (typeof content.text === 'string' && !parts.length) text.push(content.text);
  if (content.content_type === 'image_asset_pointer') images++;
  if (content.content_type === 'audio_asset_pointer' || content.content_type === 'audio_transcription') voice++;
  const attachments = Array.isArray(message.metadata?.attachments) ? message.metadata.attachments.length : 0;
  return { text: text.join(' ').trim(), images, voice, attachments };
}

function selectedPath(conversation) {
  const mapping = conversation.mapping;
  if (!mapping || typeof mapping !== 'object' || typeof conversation.current_node !== 'string') return null;
  const seen = new Set();
  const nodes = [];
  let id = conversation.current_node;
  while (id != null) {
    if (typeof id !== 'string' || seen.has(id) || !Object.hasOwn(mapping, id)) return null;
    seen.add(id);
    const node = mapping[id];
    if (!node || typeof node !== 'object') return null;
    nodes.push(node);
    id = node.parent;
  }
  return nodes.reverse();
}

function siblingAlternatives(node, mapping, role) {
  const parent = Object.hasOwn(mapping, node.parent) ? mapping[node.parent] : null;
  if (!Array.isArray(parent?.children)) return 0;
  const alternatives = new Set(parent.children.filter(id => {
    if (!Object.hasOwn(mapping, id) || roleOf(mapping[id]?.message) !== role) return false;
    const content = messageContent(mapping[id].message);
    return Boolean(content.text || content.images || content.voice || content.attachments);
  }));
  return Math.max(0, alternatives.size - 1);
}

export function summarizeConversation(conversation, { words = true } = {}) {
  if (!conversation || typeof conversation !== 'object') return null;
  const nodes = selectedPath(conversation);
  if (!nodes) return null;
  // Hash identifiers for local deduplication. Titles and other user-authored metadata never leave this reader.
  const rawId = conversation.id ?? conversation.conversation_id ?? conversation.current_node;
  const id = createHash('sha256').update(String(rawId)).digest('hex');
  const result = { id, startedAt: timestamp(conversation.create_time), updatedAt: timestamp(conversation.update_time),
    days: Object.create(null), tokenSource: 'estimated' };
  let pendingInputs = [];
  for (const node of nodes) {
    const message = node.message;
    const role = roleOf(message);
    if (!role) continue;
    const content = messageContent(message);
    if (!content.text && !content.images && !content.voice && !content.attachments) continue;
    const ms = timestamp(message.create_time);
    if (ms === null) continue;
    if (result.startedAt === null || ms < result.startedAt) result.startedAt = ms;
    const date = localDay(ms);
    const day = result.days[date] ??= newDay();
    day.timestamps.push(ms);
    // Characters divided by four is a heuristic, with no claim of model-specific accuracy.
    const estimate = Math.ceil(content.text.length / 4);
    const alternatives = siblingAlternatives(node, conversation.mapping, role);
    if (role === 'user') {
      day.prompts++;
      day.hours[new Date(ms).getHours()]++;
      day.estimatedInputTokens += estimate;
      pendingInputs.push({ date, estimate });
      day.edits += alternatives;
      if (words) addWords(day.words, countWords(content.text));
    } else {
      day.replies++;
      day.responses++;
      day.estimatedOutputTokens += estimate;
      day.regenerations += alternatives;
      if (words) addWords(day.words, countAssistantWords(content.text));
      const model = modelLabel(message.metadata?.model_slug ?? message.metadata?.default_model_slug);
      day.models[model] = (day.models[model] ?? 0) + estimate;
      for (const prompt of pendingInputs) addPrice(result.days[prompt.date], model, { input_tokens: prompt.estimate }, { allowLong: false });
      pendingInputs = [];
      addPrice(day, model, { output_tokens: estimate }, { allowLong: false });
    }
    day.activities.images += content.images;
    day.activities.voice += content.voice ? 1 : 0;
    day.activities.attachments += content.attachments;
    if (message.metadata?.gpt_id || message.metadata?.gizmo_id) day.activities.customGpt++;
  }
  return result;
}

export async function loadChatGPT(inputPath, options = {}) {
  const result = { conversations: [], files: 0, unreadable: 0, skippedConversations: 0, tokenSource: 'estimated' };
  if (!inputPath) return result;
  const conversations = new Map();
  async function consume(input) {
    result.files++;
    const pending = [];
    try {
      for await (const conversation of readJsonArray(input, {
        maxObjectChars: options.maxObjectChars,
        onSkip: () => result.skippedConversations++,
      })) {
        const summary = summarizeConversation(conversation, options);
        if (summary) pending.push(summary);
        else result.skippedConversations++;
        options.onChat?.();
      }
    } catch {
      result.unreadable++;
      return;
    }
    for (const summary of pending) {
      const previous = conversations.get(summary.id);
      const count = c => Object.values(c.days).reduce((total, day) => total + day.prompts + day.replies, 0);
      if (!previous || (summary.updatedAt ?? 0) > (previous.updatedAt ?? 0) ||
        (summary.updatedAt === previous.updatedAt && count(summary) > count(previous))) conversations.set(summary.id, summary);
    }
  }
  try {
    const stat = fs.statSync(inputPath);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(inputPath, { withFileTypes: true });
      for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.isFile() && CONVERSATIONS_FILE.test(entry.name)) {
          await consume(fs.createReadStream(path.join(inputPath, entry.name)));
        }
      }
    } else if (stat.isFile() && /\.zip$/i.test(inputPath)) {
      for (const entry of await zipEntries(inputPath)) {
        if (CONVERSATIONS_FILE.test(entry.name.split('/').at(-1))) await consume(streamZipEntry(inputPath, entry));
      }
    } else if (stat.isFile() && CONVERSATIONS_FILE.test(path.basename(inputPath))) {
      await consume(fs.createReadStream(inputPath));
    }
  } catch {
    result.unreadable++;
  }
  result.conversations = [...conversations.values()];
  return result;
}
