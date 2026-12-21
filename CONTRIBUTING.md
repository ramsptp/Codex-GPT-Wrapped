# Contributing

Requires Node.js 22.15 or newer.

```sh
npm test
node bin/cli.js --help
```

Open an issue for bugs, inaccurate numbers or personality suggestions. Keep changes focused and add tests for changes to data parsing, aggregation and privacy.

Use synthetic fixtures containing planted SECRET strings to verify private content never reaches reports, output or archives. Never post actual conversation history, credentials, file contents or exports in an issue or pull request.

Keep runtime dependencies at zero. Preserve the offline report and read-only source access.

For each release, add a versioned entry to [CHANGELOG.md](CHANGELOG.md) summarizing user-visible changes.
