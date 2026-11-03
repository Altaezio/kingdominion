---
name: localization-maintenance
description: "Maintain French and English text for Kingdominion commands, modifiers, events, and combat logs. Use when adding, changing, or reviewing user-facing translations or localization keys."
---

# Localization Maintenance

Keep the game's French and English text complete and consistent with its behavior.

## Workflow

1. Identify every surface affected by the text change. Command descriptions, options, and responses are in `source/discord/commandLocalizations.js`; modifier names and descriptions are in `source/modifiers/modifierLocalizations.js`; event and combat-log text is managed by `source/combat/eventTexts.js`, `source/combat/eventTextConstructor.js`, and `source/combat/logTexts.js`.
2. Follow the existing structure in each module and use its lookup helpers. Inspect the corresponding caller when changing a key or placeholder.
3. Keep localization keys stable and update every relevant caller when a key must change.
4. Check the affected surface's constraints, such as Discord option/response limits and modifier-registry validation.
## Checks

- The displayed text accurately describes the behavior.
