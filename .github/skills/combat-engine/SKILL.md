---
name: combat-engine
description: "Change or debug Kingdominion combat rules, turn processing, event resolution, and fighter participation. Use for source/combat/gameEngine.js or core combat behavior."
---

# Combat Engine

Change combat rules without coupling the engine to Discord delivery or breaking saved-combat behavior.

## Workflow

1. Read the relevant parts of `source/combat/gameEngine.js` and the related event, modifier, arena, or barracks code. Check nearby tests such as `tests/gameEngineArenaParticipants.test.js` and `tests/gameEngineOwnerTeams.test.js`.
2. Trace the full turn/event lifecycle before changing it: turn ordering, action selection, event-stack processing, modifier hooks, participant state, victory checks, and save/pause behavior may interact.
3. Keep timing controls compatible with normal and test-combat execution.
4. Treat persisted arena fields and restart/resume behavior as compatibility-sensitive. Update initialization, save/load, and any relevant manager behavior together when a schema or lifecycle change requires it.
5. Add regression tests for the exact rule and relevant boundary conditions.
## Checks

- Participants and teams are derived from valid arena/game state.
- Pause, finish, and error paths do not leave inconsistent persisted state.
