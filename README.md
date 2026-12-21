# Codex & GPT Wrapped

Turn your Codex sessions and ChatGPT conversations into a scrollable year in review and a shareable PNG.

[![npm version](https://img.shields.io/npm/v/wrappedgpt.svg)](https://www.npmjs.com/package/wrappedgpt)
[![Monthly npm downloads](https://img.shields.io/npm/dm/wrappedgpt.svg)](https://www.npmjs.com/package/wrappedgpt)
[![Tests](https://github.com/ramsptp/Codex-GPT-Wrapped/actions/workflows/test.yml/badge.svg)](https://github.com/ramsptp/Codex-GPT-Wrapped/actions/workflows/test.yml)
[![License MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node.js 22.15 or newer](https://img.shields.io/badge/node-%E2%89%A522.15-43853d)

Run with Node.js 22.15 or newer.

```sh
npx wrappedgpt
```

No global install required. Wrapped has zero runtime dependencies.

<p align="center">
  <img src="https://raw.githubusercontent.com/ramsptp/Codex-GPT-Wrapped/main/docs/demo-terminal.png" width="31%" alt="Terminal card with a moon badge for The Night Shift">
  <img src="https://raw.githubusercontent.com/ramsptp/Codex-GPT-Wrapped/main/docs/demo-zine.png" width="31%" alt="Risograph Zine card with bold blue type on cream paper">
  <img src="https://raw.githubusercontent.com/ramsptp/Codex-GPT-Wrapped/main/docs/demo-precision.png" width="31%" alt="Precision card showing active time, days, prompts, sessions, tokens and streak">
</p>

*One fictional year in Terminal, Risograph Zine and Precision. Blueprint and Phosphor are also available.*

## Make your report

A small spinner runs while Wrapped scans your files. Use `--hide-projects` to anonymize project rankings before sharing your screen.

Run the CLI to see a terminal summary and open a standalone HTML report for the current year. It looks for local Codex history and conversation JSON files in the working directory. Either source works on its own.

To include ChatGPT, request an export from **Settings → Data controls → Export data**. Save the ZIP locally and pass its path directly. An extracted folder or conversations JSON file also works.

```sh
npx wrappedgpt --chatgpt "/path/to/export.zip"
npx wrappedgpt --year 2026 --style terminal
npx wrappedgpt --since 2026-01-01 --until 2026-03-31 --out quarter.html --no-open
```

Scroll or use the arrow keys to explore. Switch between **Both**, **Codex** and **ChatGPT** to compare your busiest days, late nights, streaks and favorite models. The theme picker remembers your choice when browser storage is available. Use `--style precision|terminal|blueprint|zine|phosphor` to choose a starting theme.

At the share card, optionally add a name or photo, check **Hide footer** to remove the command and GitHub link, then select **Download PNG**. The 1080 × 1350 card includes your personality and six stats. It leaves out project names, chat titles and messages.

## Privacy

The CLI processes history locally. The report embeds its fonts, artwork and scripts so you can open it offline. Installing through npm requires a package download. External links open only when you follow them.

**Share the PNG and keep the HTML and JSON private.** They can include project folder names, activity dates and usage patterns. The optional photo, name and birthday stay in the open page unless you include the name or photo in an exported card.

- `--hide-projects` replaces project names with labels such as Project A.
- `--no-words` skips word and phrase counts.
- `--no-archive` skips reading and updating the local Codex archive.
- `--json` writes aggregate statistics to stdout instead of generating HTML.

Reports default to `~/.wrappedgpt/`. The Codex archive at `~/.wrappedgpt/archive.json` stores daily counts and hashed identifiers so activity can survive local history cleanup. It omits raw conversations and full project paths. Run `npx wrappedgpt save` to update only the archive.

## Reading the numbers

- **Active time** adds gaps of up to 30 minutes within a session or conversation. Parallel sessions can overlap.
- **Tokens** use recorded Codex usage and a rough estimate of one token per four characters of visible ChatGPT text. ChatGPT follows the selected conversation branch. Internal Codex reviews appear separately.
- **API cost** estimates what supported usage would cost at bundled list prices. It accounts for cached input where available. Open the calculation notes for pricing coverage and the chai conversion. Wrapped has no access to your bill.
- **Usage limits** count distinct observed quota windows that reached 100%. Missing records can leave gaps.
- **Footprint** compares two published scenarios from other AI systems. The report links to the assumptions behind the range.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| No Codex activity | Check the year and pass `--codex-dir "/path/to/.codex"` pointing to the folder containing `sessions` or `archived_sessions`. |
| ChatGPT is empty | Pass the ZIP explicitly with `--chatgpt` and check that the export contains conversations JSON for the selected dates. |
| Browser did not open | Run with `--no-open` and open the HTML path printed in the terminal. |
| Output path rejected | Choose a filename ending in `.html` outside your history and export folders. |
| Node reports missing built-ins | Check `node --version` and upgrade to Node.js 22.15 or newer. |

Run `npx wrappedgpt --help` for all options. To report a bug, use the [issue templates](https://github.com/ramsptp/Codex-GPT-Wrapped/issues/new/choose) and include only fictional or redacted examples.

See the [changelog](CHANGELOG.md) for release notes.

## Contributing

Run `npm test` and see [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under [MIT](LICENSE). Independent project by ramsptp, unaffiliated with OpenAI.
