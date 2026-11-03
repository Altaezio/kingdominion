---
name: modifier-authoring
description: "Create or update Kingdominion combat modifiers, including action, passive, and movement types, event hooks, translations, and tests. Use for source/modifiers/ or modifier generator work."
---

# Modifier Authoring

Implement modifiers in the game's registry and event model, preserving the contracts for their type.

## Workflow

1. Review `source/modifiers/modifierManager.js`, the template at `source/modifiers/templates/modifier.js.template`, and one or more nearby modifiers of the relevant type.
2. For a new modifier, use `npm run create-modifier -- <id> <type>` with a unique lowercase camelCase ID and `action`, `passive`, or `move`. Inspect the generated files before implementing behavior.
3. Keep the module in `source/modifiers/<type>/`. Its `id` must match the generated filename and its `type` must match its directory. Do not define `name` or `description` on the module; those belong in `source/modifiers/modifierLocalizations.js`.
4. Implement only the hooks needed by the behavior: `GatherWantedInfo`, `GatherInfo`, and `ProcessEvent`. Action and move modifiers must implement `GetCommand` and return the expected command or instruction shape; consult same-type examples and shared helpers. The engine executes movement instructions only when no action command is available, so return an instruction when movement should be the fallback rather than a competing action.
5. Use `defaultData` for per-fighter modifier state that needs initialization, and avoid mutating shared module-level state. Follow existing tag conventions and validate tags through the modifier manager.
6. Before writing tests, identify relevant edge cases—such as missing or invalid targets, boundaries, repeated events, conflicting modifiers, and state reset—and ask the user about any behavior that is unclear. Add focused tests for the agreed behavior, using deterministic random outcomes when applicable. The modifier registry validates IDs, types, tags, and localization.

## Checks

- The modifier loads through `modifierManager` without duplicate IDs or validation errors.
- Event effects, command shapes, and persistent state follow existing type-specific patterns.
- Tests cover the modifier's observable behavior.
