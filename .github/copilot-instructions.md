# Project Instructions

- Follow the existing CommonJS JavaScript patterns and inspect nearby implementations and tests before changing behavior.
- Keep slash-command handlers focused on Discord interaction handling; put game and persistence rules in the appropriate `source/` module.
- Keep combat rules and event resolution in `source/combat/`. Keep Discord interaction and delivery concerns in `source/discord/`.
- Access guild-scoped files and settings through `source/persistence/guildData.js`. Preserve existing persisted JSON compatibility or explicitly handle older and missing data.
- Keep user-facing text in the existing localization modules and provide both French and English values. Preserve interpolation placeholders and use the existing lookup helpers.
- Write tests with Node's built-in `node:test` and `node:assert/strict`. Run focused files with `node --test tests/<file>.test.js`, then run `npm test` when practical. Make randomness deterministic in tests using the existing seed or injectable-random patterns, and restore mocks or shared state after tests.
- Update `README.md` when setup, command usage, or user-facing workflows change. Keep future work and open-ended ideas in `PROJECT_BACKLOG.md`; when a TODO is completed, remove it from TODOs and move it to the Done section.
