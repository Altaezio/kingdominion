# Kingdominion

Kingdominion is a Discord game bot where players create fighters, collect combat modifiers, and watch scheduled arena battles.

## Requirements

- Node.js
- A Discord application and bot token
- A Discord server where you can install the bot

## Setup

1. Install dependencies from the repository root:

   ```sh
   npm ci
   ```

2. Create a local `config.json` in the repository root. It is ignored by Git and must not be committed:

   ```json
   {
     "token": "YOUR_BOT_TOKEN",
     "clientId": "YOUR_APPLICATION_ID",
     "testGuildId": "YOUR_TEST_SERVER_ID",
     "guildId": "YOUR_LEGACY_DATA_SERVER_ID"
   }
   ```

   `guildId` is only needed to migrate data from the old shared JSON files. Keep it set to the original server until its data has migrated.

3. Invite the bot to your server with permission to view channels, send messages, and embed links. Enable the `Guilds`, `GuildMembers`, `GuildMessages`, and `MessageContent` intents for the bot; `MessageContent` is a privileged intent that must also be enabled in the Discord Developer Portal.

## Run the bot

Start the bot from the repository root:

```sh
node .
```

Commands are organized under `commands/`. The `/reload` command can reload a command without restarting the bot; it is currently public, so consider that before deploying it to a shared server.

## Deploy slash commands

Set `testGuildId` in `config.json`, then deploy to your test server:

```sh
node deploy-commands.js --guild
```

Deploy globally when ready:

```sh
node deploy-commands.js --global
```

These deployment modes replace the command set in their target scope and clear commands from the other scope to avoid duplicate listings. Use the guild mode for development; **global command updates may take time to appear**.

## Game data and settings

Guild data is stored separately under `data/guilds/<guildId>/`, including fighters, users, arena state, survey state, and settings. The directory is ignored by Git and initialized the first time the bot handles an interaction in a guild.

Guild-specific settings belong in `data/guilds/<guildId>/settings.json`. Set `detailedLogsChannelId` for all detailed combat events, `importantLogsChannelId` for successful attacks and deaths, `reportChannelId` for the final combat report, and `surveyChannelId` for surveys. Unset combat log channel IDs fall back to the channel where `/run` or `/pause` was invoked. `/test-combat` sends all combat messages to `testChannelId` when configured, or to the channel where the command was invoked; it does not use the normal combat log channel settings. An unset `surveyChannelId` falls back to the channel where `/run` was invoked.
The final report lists each death with its turn and killer, followed by the winner (or a draw) and the number of turns played.
During each fighter's action, combat log lines are buffered into one message per destination channel. Detailed and important logs remain routed to their configured channels; when both use the same channel, they appear in the same message.

An automated integration season can be enabled in a guild's `settings.json`:

```json
{
  "automatedSeasonEnabled": true,
  "automatedSeasonErrorChannelId": "YOUR_ERROR_CHANNEL_ID"
}
```

The season uses isolated persistent data under `data/automatedSeasons/<guildId>/`, so it can run alongside normal fights without replacing that guild's fighters or arena. It creates eight synthetic fighters (two teams of four); existing test-season data is archived before initialization, and each completed season is archived under `data/automatedSeasons/<guildId>/archives/`. When the bot starts, it schedules enabled seasons for 09:00 in the bot host's local timezone. Each daily run performs 4–6 no-delay fights followed by an automatic random-choice modifier survey, then starts a fresh season after seven completed daily cycles. Incomplete cycles resume from persisted progress after a restart. Failures are sent to `automatedSeasonErrorChannelId`; if delivery also fails, both errors are logged.

The `/run` confirmation is posted publicly in the channel where the command was invoked.
If that guild already has a game schedule, `/run` reports that it is already scheduled without replacing the existing schedule.
Scheduled weekday combats wait 30 minutes between turns and 30 seconds between actions.
The finished arena remains available as the current map until the next combat starts.
Movement suggestions respect arena bounds, and the engine rejects moves outside the map.
Run options are saved with the arena, so paused or interrupted combats resume with the same delays, debug mode, and fighter-stat persistence setting.

When a survey closes, fighters without a vote are assigned a random available survey modifier. Players joining after completed surveys can use `/join` to catch up with base modifiers only, random choices, or one choice from each missed survey. The prompt is skipped when there are no completed surveys to catch up on. Catch-up choices and validation errors are private; successful fighter creation is announced publicly in the command's channel.

Players can use `/retire` to retire a fighter. Its record and statistics are preserved, but it no longer counts toward the active fighter limit or receives future survey modifiers or combat slots. A retired fighter already in a fight remains there until the fight ends.

When `/join` successfully creates a fighter, the bot also assigns the existing **Kingdominion** role to the joining member. The bot needs the Manage Roles permission, and the Kingdominion role must be below the bot's highest role in the server hierarchy.

Players can use `/rename` to change the name and icon of an active fighter. The announcement is public, and `/fighter-history` lets anyone look up previous names and icons.

`/fighter-info` defaults to showing current combat modifiers when a fight is in progress; otherwise, it shows the fighter's base modifiers. The `in-combat` option can override this default.
`/fighter-info` and `/fighter-history` autocomplete suggestions put the interacting player's fighters first.
Fighter records track wins, losses, and credited kills; `/fighter-info` displays these totals.

## Development

Run the test suite with:

```sh
npm test
```

Run a real combat locally without Discord output:

```sh
npm run combat:local -- <guildId> [seed] [--resume]
```

The runner uses and updates the persistent files in `data/guilds/<guildId>/`, prints combat logs to the console, and runs without turn or action delays. Use a test guild whose local data contains at least two eligible fighters; do not run it against production guild data. An optional seed makes a new fight reproducible; use `--resume` to continue a paused fight without changing its saved seed.

Create a modifier and its starter test with:

```sh
npm run create-modifier -- <id> <type>
```

Use a lowercase camelCase ID and one of `action`, `passive`, or `move`. The generator creates the modifier module, placeholder French and English translations, and a starter test. Action and move modifiers receive a `GetCommand` stub that must be implemented.

For contributor-specific workflows, see the project [skills](.github/skills/). Combat rules and event resolution live in `source/combat/`; Discord integration is in `source/discord/`. Other source modules are grouped by fighters, modifiers, persistence, and scheduling.

## Project backlog

Planned work and ideas are tracked in [PROJECT_BACKLOG.md](PROJECT_BACKLOG.md).

## Test Combat

Use `/test-combat` to start a fast debug fight. It accepts `fighter-count` (default `5`), `random` (default `false`), `maximum` (default `0`), `teams` (default `false`), `team-count` (default `2`), and `seed`. A random count is selected between the minimum and maximum; with teams enabled, only counts divisible by the team count are eligible.
