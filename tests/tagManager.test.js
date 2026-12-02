const assert = require('node:assert/strict');
const test = require('node:test');
const tagManager = require('../source/modifiers/tagManager.js');

test('tag lookup includes all inherited parent tags without duplicates', () => {
    const allTags = tagManager.GetAllTags(['flame', 'health', 'flame']);

    assert.ok(allTags instanceof Set);
    assert.deepEqual(new Set(['flame', 'fire', 'elemental', 'health', 'defense']), allTags);
    assert.equal(tagManager.HasTag(['flame'], 'elemental'), true);
    assert.equal(tagManager.HasTag(['health'], 'defense'), true);
    assert.equal(tagManager.HasTag(['flame'], 'movement'), false);
    assert.equal(tagManager.GetTags().flame.parents.includes('fire'), true);
});

test('tag validation accepts known tags and rejects unknown modifier tags', () => {
    assert.doesNotThrow(() => tagManager.ValidateTags());
    assert.doesNotThrow(() => tagManager.ValidateModifier({ tags: ['physical', 'health'] }));
    assert.doesNotThrow(() => tagManager.ValidateModifier({}));
    assert.throws(
        () => tagManager.ValidateModifier({ tags: ['unregistered'] }),
        /Unknown tag unregistered/,
    );
});

test('tag validation detects a cycle in the tag hierarchy', () => {
    const tags = tagManager.GetTags();
    const originalParents = tags.elemental.parents;
    tags.elemental.parents = ['flame'];
    try {
        assert.throws(
            () => tagManager.ValidateModifier({ tags: ['flame'] }),
            /Tag hierarchy contains a cycle involving/,
        );
    }
    finally {
        tags.elemental.parents = originalParents;
    }
});
