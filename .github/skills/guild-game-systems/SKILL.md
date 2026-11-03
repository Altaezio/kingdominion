---
name: guild-game-systems
description: "Change Kingdominion fighter barracks, arena state, or modifier surveys. Use for source/fighters/barracks.js, source/combat/arenaManager.js, source/modifiers/modifierSurvey.js, or related guild game workflows."
---

# Guild Game Systems

Maintain consistency across fighter records, arena state, modifier surveys, and per-guild persistence.

## Workflow

1. Identify the affected system and inspect its implementation and nearby tests: barracks (`source/fighters/barracks.js`), arena (`source/combat/arenaManager.js`), surveys (`source/modifiers/modifierSurvey.js`), or supporting modifier and guild-data modules.
2. Trace the user-facing workflow and all state transitions before editing. For example, retirement affects active fighter selection; arena changes can affect ongoing combat; survey closure applies modifiers and records completed survey history.
3. Maintain cross-system invariants: retired fighters should not receive future survey modifiers or enter new combat; survey assignments should not duplicate already-owned modifiers; arena participants and fighter records must remain consistent.
4. Add or update tests for relevant state transitions and edge cases.
## Checks

- Existing fighters, completed surveys, and in-progress arenas retain their intended behavior.
