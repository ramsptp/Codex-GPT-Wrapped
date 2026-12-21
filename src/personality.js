const HOUR = 3600000;
const pct = n => Math.round(n * 100) + '%';

export const PERSONALITIES = [
  { id: 'regenerator', name: 'The Regenerator',
    test: s => s.totals.regenerations >= 10 && s.totals.regenerations / Math.max(1, s.totals.replies) >= 0.12,
    reason: s => 'You regenerated ' + s.totals.regenerations + ' replies.' },
  { id: 'night-shift', name: 'The Night Shift',
    test: s => s.totals.prompts >= 20 && s.nightShare >= 0.4,
    reason: s => pct(s.nightShare) + ' of your prompts came between 10pm and 5am.' },
  { id: 'shell-goblin', name: 'The Shell Goblin',
    test: s => s.totals.toolCalls >= 50 && (s.tools.find(t => t.name === 'Shell')?.count ?? 0) / s.totals.toolCalls >= 0.4,
    reason: s => pct((s.tools.find(t => t.name === 'Shell')?.count ?? 0) / s.totals.toolCalls) + ' of your tool calls used the shell.' },
  { id: 'marathoner', name: 'The Marathoner',
    test: s => (s.longestSession?.durationMs ?? 0) >= 4 * HOUR,
    reason: s => 'Your longest session lasted ' + Math.round(s.longestSession.durationMs / HOUR) + ' active hours.' },
  { id: 'polite-one', name: 'The Polite One',
    test: s => s.words && s.totals.prompts >= 20 && (s.words.please + s.words.thanks + s.words.sorry) / s.totals.prompts >= 0.3,
    reason: s => 'You said please, thanks or sorry ' + (s.words.please + s.words.thanks + s.words.sorry) + ' times.' },
  { id: 'explorer', name: 'The Explorer',
    test: s => s.modelCount >= 5,
    reason: s => 'You worked with ' + s.modelCount + ' different models.' },
  { id: 'delegator', name: 'The Delegator',
    test: s => s.totals.agents >= 10,
    reason: s => 'You called on ' + s.totals.agents + ' sub-agent sessions.' },
  { id: 'multitasker', name: 'The Multitasker',
    test: s => s.bothDays >= 10,
    reason: s => 'You used ChatGPT and Codex on ' + s.bothDays + ' days.' },
  { id: 'researcher', name: 'The Researcher',
    test: s => (s.activities.WebSearch ?? 0) >= 25,
    reason: s => 'Your sessions included ' + s.activities.WebSearch + ' web searches.' },
];

export const DEFAULT_PERSONALITY = {
  id: 'collaborator', name: 'The Collaborator',
  reason: () => 'You and AI made a little progress together, one prompt at a time.',
};

export function pickPersonality(stats) {
  const personality = PERSONALITIES.find(entry => entry.test(stats)) ?? DEFAULT_PERSONALITY;
  return { id: personality.id, name: personality.name, reason: personality.reason(stats) };
}
