---
name: command-lifecycle
description: "Add, change, or debug Kingdominion Discord slash commands, including command options, interactions, localization, tests, and deployment. Use for work in commands/ or command registration."
---

# Command Lifecycle

Implement slash commands in a way that fits the bot's command discovery, response, and localization patterns.

## Workflow

1. Inspect a nearby command under `commands/` and the command-loading and interaction-handling code before changing command behavior.
2. Keep commands in the appropriate category directory. Follow the existing module shape (`category`, `data` built with `SlashCommandBuilder`, and async `execute(interaction)`).
3. Define command names, options, requiredness, and limits consistently with the behavior.
4. Respect Discord interaction response rules. Use ephemeral/deferred replies where the existing flow requires them, and ensure each interaction path receives a valid response or follow-up. If it is not specified whether a message should be ephemeral, ask the user before deciding.
5. Keep game rules and persistence in the existing `source/` modules rather than embedding domain logic in a command handler. Use existing guild-context and data helpers.
6. Add or update tests, especially for option validation, autocomplete, and response behavior when affected.
7. For command deployment, follow the README's guild/global deployment guidance.

## Checks

- The command can be discovered and its slash-command definition is valid.
- User-visible text has French and English coverage where localization is used.
- Success, invalid-input, and early-exit paths handle the interaction correctly.
- Do not deploy commands to a live guild unless explicitly requested.
