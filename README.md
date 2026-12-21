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

The CLI produces a terminal summary and standalone interactive HTML report, with an aggregate JSON option. The Codex reader handles raw and zstd-compressed rollouts, plus optional read-only SQLite activity aggregates. The ChatGPT reader accepts conversation JSON, split exports and ZIP or ZIP64 archives, and follows the selected branch while estimating tokens from text length.

The report presents full-screen, scrollable chapters in five selectable styles (Precision, Terminal, Blueprint, Risograph Zine and Phosphor), with staggered reveals, animated numbers and charts, ten illustrated personality badges, and a downloadable 1080 x 1350 PNG share card. Motion respects the browser's reduced-motion setting. Optional name and photo fields stay in the open report page. All fonts and artwork are embedded locally.

```sh
node bin/cli.js --year 2026 --chatgpt /path/to/export.zip
node bin/cli.js --out wrapped.html --no-open
node bin/cli.js --style phosphor
node bin/cli.js --json --hide-projects --no-archive --no-words
node bin/cli.js save
```

Codex internal guardian reviews are listed separately from human sessions and delegated sub-agents. Active time sums gaps of at most 30 minutes between messages in each conversation or session. Parallel sessions can overlap.

The local Codex archive keeps per-session daily counts and hashed identifiers so older records can survive cleanup. It omits full project paths and conversation text. Use `--no-archive` to disable archive access.

The report includes an illustrative API list-price equivalent with coverage, cache-read discounts, chai and other comparisons, observed Codex quota-window exhaustion, and word-count-based habits. The pricing snapshot is bundled locally and excludes unknown models and unobserved usage. No actual billing data is accessed. Quota counts depend on available telemetry and deduplicate repeated snapshots of the same reset window. Birthday inputs remain in the open report page.

## Privacy

The tool will retain aggregate counts and avoid collecting prompt text, replies, code or credentials. It will read history locally without modifying the original files. The report will load no external resources, and the share card will omit conversation titles and project names.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Use synthetic data for issues, tests and screenshots.

## Troubleshooting

If the CLI does not run, check your Node.js version with `node --version`. During development, consult the CLI help for currently implemented options.

Independent project by ramsptp, unaffiliated with OpenAI. Released under the [MIT License](LICENSE).
