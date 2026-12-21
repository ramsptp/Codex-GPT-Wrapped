import { readFileSync } from 'node:fs';

const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

export function main(args, { stdout = console.log, stderr = console.error } = {}) {
  if (args.length === 1 && ['--version', '-v'].includes(args[0])) {
    stdout(version);
    return 0;
  }
  if (args.length === 0 || args.length === 1 && ['--help', '-h'].includes(args[0])) {
    stdout([
      'wrappedcodex - A local year in review for Codex and ChatGPT',
      '',
      'Usage: wrappedcodex [--help | --version]',
      '',
      'The report generator is currently in development.',
      'Independent project, unaffiliated with OpenAI.',
    ].join('\n'));
    return 0;
  }
  stderr('Unsupported arguments. Run wrappedcodex --help.');
  return 1;
}
