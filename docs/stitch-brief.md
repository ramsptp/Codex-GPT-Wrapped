# Google Stitch design brief

Design a distinctive, responsive year-in-review microsite for **Codex & GPT Wrapped**. This is an independent open-source CLI for ChatGPT and Codex users. It creates a private local HTML file with a downloadable PNG card.

Use fictional sample data only. Design the full report as a continuous vertical story, with varied compositions, memorable typography, beautiful charts and a strong personality reveal. It should feel like a collectible personal annual report. Avoid imitation of Spotify or OpenAI's visual identities, official logos, glowing gradient blobs, gradient text, emoji icons and generic dashboard styling.

## Deliverables

- One complete desktop report at about 1440 px wide and the matching mobile layout at about 390 px wide.
- Four visual themes sharing the same information and controls. Provide a theme picker with four previews or swatches, a visible selected state and a coherent design system. Each theme should feel distinct through color, typography, pattern and composition.
- Four matching 1080 x 1350 px share card designs, one per theme. Provide at least one example with optional name/photo and one without.
- One consistent illustrated badge family for the ten personalities listed below.
- A small set of component states for unavailable data, collapsed/expanded methodology, disabled word counts, source picker, file upload, and successful PNG download.

Suggested theme directions (you can rename or refine them):

1. **Archive** - warm archival paper, indigo and ochre ink, editorial typography, stamped details.
2. **Blueprint** - cobalt and cream, precise grid marks, technical diagrams, bold modular type.
3. **After Hours** - ink-black and apricot, restrained high contrast, nocturnal visual motifs.
4. **Colorblock** - bold flat coral, butter yellow and violet, expressive geometric shapes with clean typography.

Do not use colors as the only distinction between Codex and ChatGPT. Keep contrast strong and make all labels and values legible on mobile. Use an open-licence font family (SIL OFL preferred), with font names and weights specified. Avoid dependencies on external components or runtime image/font providers.

## Global navigation and controls

A compact toolbar or other persistent controls contain the report year, the source toggle (Both / Codex / ChatGPT), and the four-theme picker. Include keyboard focus and active states. On mobile keep controls accessible without horizontal scrolling. The source toggle changes the entire report and share card. A selected theme persists locally. No login, account page, cloud storage, paid upgrade, onboarding wizard or external API is needed.

## Scrollable report sections

Design all of these sections. Use the fictional figures as placeholders; the implemented report populates them dynamically.

| Section | Data and visual requirements |
|---|---|
| Intro | "Your 2026 Codex & GPT Wrapped", date range, local privacy note and invitation to scroll. |
| Where it started | First-ever recorded Codex session and ChatGPT conversation, all-time labels, calendar year with each product. |
| Year at a glance | 187 active hours, 146 active days, 1,120 prompts, 82 Codex sessions, 245 ChatGPT conversations, 12 projects, 8 sub-agent sessions, 46 days using both. "About one day in 3." |
| The big number | Large separate figures for "820M measured Codex tokens" and "2.4M estimated ChatGPT tokens", fun War and Peace comparison. Secondary figures for cached input, reasoning output and internal review tokens. Label every ChatGPT token figure estimated. |
| Rhythm | Favorite hour (10 PM), late nights, night and weekend shares, a readable hourly 24-bin chart and weekday/weekend comparison. |
| Streak and activity | 19-day longest streak, busiest month, biggest day, messages by month and compact calendar heatmap with intensity legend and a tap/hover detail state. |
| Favorites | Ranked Codex tools (e.g. Shell, Apply patch, Wait). Separate model rankings, measured token counts for Codex and estimated output token counts for ChatGPT. |
| Top projects | Ranked Codex projects by messages, with anonymized example names Project A, Project B, Project C. Hide this section in the ChatGPT-only view. Never show ChatGPT conversation titles or keywords. |
| Deep work | Longest session/conversation by active time, its source/date and message count, recorded Codex working time, longest individual turn. |
| How you worked | Command execution records, file changes, image views/generation, web searches, MCP calls, context compactions, agent collaboration, client/effort rankings, plus ChatGPT images, voice, attachments, custom GPTs and a separate internal review count. Show only available activity metrics. |
| Manners | Please, thanks, sorry, words typed and assistant words, interrupted Codex turns, ChatGPT regenerations and prompt edits. A graceful word-count-disabled state. |
| Footprint, roughly | Broad illustrative water litres and kg CO2e ranges, equivalent car km range, expandable "How we got this" with three published source links and estimate caveat. Avoid implying precise personal impact. |
| Personality reveal | Large drawn badge, personality name (e.g. The Night Shift), one-line explanation. The badge changes with selected source/personality and theme. |
| Share card | A live portrait card preview, optional editable name and local photo file choice/remove controls, theme/source selection already shared by the toolbar, "Download PNG" and optional brief feedback. Card contents specified below. |
| Data coverage | Source files found, unreadable/skipped records, recovered archived session-days, optional database availability, dates available and missing ChatGPT export instructions. |
| Outro | "See you next year", a modest Star it on GitHub link and the statement "Independent project by ramsptp, unaffiliated with OpenAI." |

The report must work for both products, Codex only, ChatGPT only and an empty selected date range. Hide product-specific sections when irrelevant. Handle values from zero to billions, long labels and fewer than five ranked entries.

## Share card

Design a 4:5 portrait (1080 x 1350) poster that's recognizable in a social feed and readable at a 540 x 675 preview. Keep generous print-safe margins.

- Top area: "My 2026 Codex & GPT Wrapped" with the actual selected product label and optional name/profile photo.
- Personality badge and name are the visual focus.
- Six concise statistics: active time, active days, prompts, sessions/conversations, measured/estimated tokens (separate when both products appear) and longest streak. On the combined card, show each product's sessions/conversations as a single clearly labelled metric with two values. A token metric may show two lines for measured Codex and estimated ChatGPT values.
- Bottom: `npx wrappedcodex` and `github.com/ramsptp/Codex-GPT-Wrapped`.
- No project names, conversation titles, messages, file paths, code, user identifiers or account data. The optional name/photo appears only if the user adds them. The photo stays on the device.

## Illustrated badge assets

Draw an original, harmonious set of small emblems (approximately 140 x 140 SVG viewBox or transparent PNG equivalents). Use the theme colors or neutral artwork that adapts across the four themes. No emoji, copyrighted logos or text baked inside artwork.

| Personality | Visual starting point |
|---|---|
| The Regenerator | Circular arrows with a fresh sheet or repeating layers |
| The Night Shift | Crescent moon over a working desk |
| The Shell Goblin | Mischievous original creature with a terminal prompt |
| The Marathoner | Stopwatch or endurance runner |
| The Polite One | Courteous hand gesture or thank-you note |
| The Explorer | Compass and branching model paths |
| The Delegator | Connected team of small agents |
| The Multitasker | Interlocking tasks or parallel paths |
| The Researcher | Magnifier and open notes |
| The Collaborator | Two distinct figures working together |

## Handoff

Return the Stitch share link or exported design bundle, full-page screenshots of desktop and mobile, and the four card designs. Include CSS design tokens (colors, spacing, typography, border/radius choices), font names/weights, and separate SVG/PNG artwork if available. Raw HTML/CSS is welcome. The production version will use self-contained HTML, CSS, plain JavaScript and canvas, with locally embedded fonts and illustrations. No actual user data should be sent to Stitch.
