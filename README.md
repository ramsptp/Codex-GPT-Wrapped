# Codex & GPT Wrapped 🎁

[![npm version](https://img.shields.io/npm/v/wrappedgpt?color=10a37f&label=npm)](https://www.npmjs.com/package/wrappedgpt)
[![npm downloads](https://img.shields.io/npm/dt/wrappedgpt?color=e3a824&label=downloads)](https://www.npmjs.com/package/wrappedgpt)
[![Tests](https://github.com/ramsptp/Codex-GPT-Wrapped/actions/workflows/test.yml/badge.svg)](https://github.com/ramsptp/Codex-GPT-Wrapped/actions/workflows/test.yml)
[![Node.js 22.15+](https://img.shields.io/badge/node-%E2%89%A522.15-43853d)](package.json)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-e3a824)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-162c5b)](LICENSE)

**Your year with Codex and ChatGPT, wrapped.** One command turns your Codex sessions and ChatGPT conversations into a Spotify Wrapped–style page and a card you can share.

```sh
npx wrappedgpt
```

**100% local.** Nothing is uploaded. The report is a single HTML file with its fonts and artwork built in, so it works offline.

> **Use Claude Code too?** There's a sibling project for that: [**Claude Code Wrapped**](#claude-code-wrapped) 👇

<p align="center">
  <img src="docs/demo-zine.png" width="31%" alt="Risograph Zine card: The Night Shift, with active time, days, prompts, sessions, tokens and streak">
  <img src="docs/demo-terminal.png" width="31%" alt="Terminal card with a moon badge for The Night Shift">
  <img src="docs/demo-precision.png" width="31%" alt="Precision card with the same six stats">
</p>

<p align="center"><sub>Example cards from made-up data, in three of the five styles. Yours shows your own numbers, never your project names or chat titles.</sub></p>

## What you get

A report that opens in your browser, one slide at a time. Scroll or use the arrow keys, and flip between **Both**, **Codex** and **ChatGPT** at the top.

| | |
|---|---|
| ![Intro: your 2026 with Codex and ChatGPT](docs/images/slide-intro.png) | ![Your rhythm: favorite hour and prompts by hour, in the Terminal style](docs/images/slide-rhythm.png) |
| ![Your year in motion: messages by month and a daily activity calendar](docs/images/slide-calendar.png) | ![Running on empty: exhausted 5-hour and 7-day usage windows, in the Blueprint style](docs/images/slide-limits.png) |
| ![Good thing this isn't a bill: the API cost estimate, in the Risograph Zine style](docs/images/slide-cost.png) | ![The chaiwala would like a word: the bill in cups of chai](docs/images/slide-chai.png) |
| ![How you talk to AI: quick approvals, still broken, all caps, swearing, interruptions, in the Phosphor style](docs/images/slide-habits.png) | ![Your AI personality: The Night Shift](docs/images/slide-personality.png) |

- **The big numbers:** active time, days, prompts, sessions and chats, measured Codex tokens and estimated ChatGPT tokens
- **Your rhythm:** favorite hour, late nights, weekdays vs weekends, longest streak and a full-year activity calendar
- **Favorites:** top models, tools and projects (anonymized with `--hide-projects`)
- **Running on empty:** how many times you used up your 5-hour and 7-day Codex limits
- **The bill:** what it would have cost at API list prices, and how many cups of chai that is
- **Your habits:** "go on" replies, "it still doesn't work", ALL CAPS, swearing, interruptions and regenerations
- **A rough footprint:** a water and carbon range, with the sources linked
- **Your personality:** The Night Shift and friends, each with its own badge
- **A share card:** five styles, with your name and photo if you want them

Pick a style any time: **Precision**, **Terminal**, **Blueprint**, **Risograph Zine** or **Phosphor**.

## Claude Code Wrapped

Same idea, for Claude Code. [**Claude Code Wrapped**](https://github.com/ramsptp/Claude-Code-Wrapped) turns your Claude Code history into a year in review, with tokens and streaks, "You're absolutely right" counts, the bill in cups of chai and a personality badge. Same local-only privacy.

```sh
npx wrappedclaudecode
```

<p align="center">
  <a href="https://github.com/ramsptp/Claude-Code-Wrapped">
    <img src="https://raw.githubusercontent.com/ramsptp/Claude-Code-Wrapped/main/docs/images/card.png" width="31%" alt="Claude Code Wrapped share card">
    <img src="https://raw.githubusercontent.com/ramsptp/Claude-Code-Wrapped/main/docs/images/slide-habits.png" width="31%" alt="Claude Code Wrapped habits slide: how often Claude said you were absolutely right">
    <img src="https://raw.githubusercontent.com/ramsptp/Claude-Code-Wrapped/main/docs/images/slide-bill.png" width="31%" alt="Claude Code Wrapped bill slide, in cups of chai">
  </a>
</p>

<p align="center">
  <a href="https://github.com/ramsptp/Claude-Code-Wrapped"><img src="https://img.shields.io/badge/GitHub-Claude%20Code%20Wrapped-b72216?logo=github" alt="Claude Code Wrapped on GitHub"></a>
  <a href="https://www.npmjs.com/package/wrappedclaudecode"><img src="https://img.shields.io/npm/v/wrappedclaudecode?color=b72216&label=npx%20wrappedclaudecode" alt="wrappedclaudecode on npm"></a>
</p>

## Usage

Run it with Node.js 22.15 or newer. Nothing to install.

```sh
npx wrappedgpt
```

It prints a summary in the terminal and opens the report in your browser. It finds your local Codex history on its own. Either source works by itself.

**To add ChatGPT,** export your data from **Settings → Data controls → Export data**, save the ZIP, and pass its path. An extracted folder or the conversations JSON file works too.

```sh
npx wrappedgpt --chatgpt "/path/to/export.zip"
```

More examples:

```sh
npx wrappedgpt --year 2026 --style terminal
npx wrappedgpt --since 2026-01-01 --until 2026-03-31 --out quarter.html --no-open
npx wrappedgpt --hide-projects          # Project A, Project B… before you share your screen
```

| Option | What it does |
| --- | --- |
| `--year <yyyy>` | Calendar year (default: this year) |
| `--since`, `--until <date>` | A custom date range, `YYYY-MM-DD` |
| `--codex-dir <path>` | The Codex folder, if it isn't found on its own |
| `--chatgpt <path>` | ChatGPT export ZIP, folder or JSON |
| `--style <name>` | Starting style: `precision`, `terminal`, `blueprint`, `zine` or `phosphor` |
| `--hide-projects` | Replace project names with Project A, Project B… |
| `--no-words` | Skip word and phrase counts |
| `--no-archive` | Don't read or update the local Codex archive |
| `--json` | Print aggregate stats as JSON instead of making a page |
| `--out <file>` | Where to save the report |
| `--no-open` | Save the report without opening a browser |

On the share card slide, add a name or photo if you like, tick **Hide footer** to drop the command and GitHub link, then **Download PNG**. The 1080 × 1350 card has your personality and six stats, and leaves out project names, chat titles and messages.

## Privacy

Everything runs on your computer. The report embeds its fonts, artwork and scripts, and links open only when you click them.

**Share the PNG, keep the HTML and JSON private.** They can include project folder names, dates and usage patterns. A name, photo or birthday you type in stays in the open page unless you put the name or photo on a card you export.

- `--hide-projects` replaces project names with labels such as Project A.
- `--no-words` skips word and phrase counts.
- `--no-archive` skips reading and updating the local Codex archive.

Reports are saved to `~/.wrappedgpt/` by default. The Codex archive at `~/.wrappedgpt/archive.json` keeps daily counts and hashed identifiers, so your year survives Codex cleaning up old history. It never stores conversations or full project paths. Run `npx wrappedgpt save` to update only the archive.

## Reading the numbers

- **Active time** adds gaps of up to 30 minutes within a session or conversation. Parallel sessions can overlap.
- **Tokens** use recorded Codex usage, and a rough estimate of one token per four characters of visible ChatGPT text. ChatGPT follows the conversation branch you kept. Internal Codex reviews are counted separately.
- **API cost** estimates what the usage would cost at bundled list prices, including cached input where available. The report's notes explain pricing coverage and the chai conversion. Wrapped can't see your actual bill.
- **Usage limits** count distinct quota windows that reached 100%. Missing records can leave gaps.
- **Footprint** compares two published scenarios from other AI systems, with the assumptions linked in the report.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| No Codex activity | Check the year, and pass `--codex-dir "/path/to/.codex"` pointing to the folder with `sessions` or `archived_sessions`. |
| ChatGPT is empty | Pass the ZIP with `--chatgpt` and check the export has conversations for those dates. |
| Browser didn't open | Run with `--no-open` and open the HTML path printed in the terminal. |
| Output path rejected | Choose a filename ending in `.html`, outside your history and export folders. |
| Node reports missing built-ins | Check `node --version` and upgrade to Node.js 22.15 or newer. |

Run `npx wrappedgpt --help` for every option. To report a bug, use the [issue templates](https://github.com/ramsptp/Codex-GPT-Wrapped/issues/new/choose) and include only made-up or redacted examples. Release notes are in the [changelog](CHANGELOG.md).

## Contributing

Run `npm test`, and see [CONTRIBUTING.md](CONTRIBUTING.md). `node scripts/make-demo.js --shots` rebuilds the demo report and the README screenshots from made-up data.

Licensed under [MIT](LICENSE). An independent project by ramsptp, not affiliated with OpenAI.
