---
name: test-authoring
description: "Create or update automated tests for Kingdominion's Node.js game, commands, modifiers, persistence, and localization. Use when adding behavior, fixing a bug, or changing an existing test."
---

# Test Authoring

Add focused regression coverage that proves the requested behavior and protects nearby behavior.

## Workflow

1. Inspect the related implementation and nearby tests in `tests/` before writing a test. Keep test names and structure consistent with the project.
2. Write tests around observable behavior, including important edge cases and failure conditions. Prefer isolated data and explicit stubs over relying on a live Discord client or local guild data.
3. When a test needs module-cache replacement or mutable shared state, save the original state and restore it in `finally` so other tests remain independent.
4. Include regression coverage for the reported behavior and check adjacent behavior that the change could affect.

## Checks

- The test fails for the relevant regression and passes with the fix.
- Assertions check the actual requirement rather than incidental implementation details.
- Tests do not depend on execution order, network access, or untracked developer data.
