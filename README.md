# Codex & GPT Wrapped

Your year with Codex and ChatGPT, told through a local report and a shareable card.

[![Tests](https://github.com/ramsptp/Codex-GPT-Wrapped/actions/workflows/test.yml/badge.svg)](https://github.com/ramsptp/Codex-GPT-Wrapped/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**In development.** The planned launch command is:

```sh
npx wrappedcodex
```

Requires Node.js 22.15 or newer. No runtime dependencies.

## How it will work

Wrapped will read local Codex history and a ChatGPT data export to calculate your yearly activity, token usage, habits and personality. ChatGPT token counts will be estimates.

A standalone HTML report and a PNG share card will be generated on your computer.

For ChatGPT, request an export from Settings > Data controls > Export data.

## Development

```sh
npm test
node bin/cli.js --help
```

The current CLI supports help and version. The Codex reader handles raw and zstd-compressed rollouts, plus optional read-only SQLite activity aggregates. The ChatGPT reader accepts conversation JSON, split exports and ZIP or ZIP64 archives, and follows the selected branch while estimating tokens from text length. Statistics and report generation are upcoming.

## Privacy

The tool will retain aggregate counts and avoid collecting prompt text, replies, code or credentials. It will read history locally without modifying the original files. The report will load no external resources, and the share card will omit conversation titles and project names.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Use synthetic data for issues, tests and screenshots.

## Troubleshooting

If the CLI does not run, check your Node.js version with `node --version`. During development, consult the CLI help for currently implemented options.

Independent project by ramsptp, unaffiliated with OpenAI. Released under the [MIT License](LICENSE).
