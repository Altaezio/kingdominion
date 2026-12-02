const assert = require('node:assert/strict');
const test = require('node:test');
const modifierManager = require('../source/modifiers/modifierManager.js');
const modifierLocalizations = require('../source/modifiers/modifierLocalizations.js');
const modifierPool = require('../source/modifiers/modifierPool.js');

test('all loaded modifiers have localized names and descriptions', () => {
    const modifiers = modifierManager.GetModifiers();

    for (const modifier of Object.values(modifiers)) {
        assert.equal(Object.hasOwn(modifier, 'name'), false, `${modifier.id} should not define a name`);
        assert.equal(Object.hasOwn(modifier, 'description'), false, `${modifier.id} should not define a description`);
        for (const language of ['fr', 'en']) {
            assert.ok(modifierLocalizations.GetName(modifier.id, language));
            assert.ok(modifierLocalizations.GetDescription(modifier.id, language));
        }
    }
});

test('modifier lookups load and use the validated registry', () => {
    modifierManager.loadedModifiers = undefined;

    const modifier = modifierManager.GetModifier('simpleAttack');

    assert.equal(modifier, modifierManager.GetModifiers().simpleAttack);
    assert.equal(modifierManager.GetModifier('missingModifier'), undefined);
});

test('duplicate modifier IDs are rejected', () => {
    const health = modifierManager.GetModifier('health');

    assert.throws(
        () => modifierManager.BuildModifierRegistry([health, { ...health }]),
        /Duplicate modifier id: health/,
    );
});

test('modifier definitions cannot reintroduce a name field', () => {
    const health = modifierManager.GetModifier('health');

    assert.throws(
        () => modifierManager.BuildModifierRegistry([{ ...health, name: 'Legacy name' }]),
        /Modifier health must not define a name/,
    );
});

test('modifier definitions cannot reintroduce a description field', () => {
    const health = modifierManager.GetModifier('health');

    assert.throws(
        () => modifierManager.BuildModifierRegistry([{ ...health, description: 'legacy text ID' }]),
        /Modifier health must not define a description/,
    );
});

test('missing modifier translations are rejected', () => {
    assert.throws(
        () => modifierLocalizations.ValidateModifierLocalization('missing'),
        /Missing modifier name localization: missing/,
    );

    assert.throws(
        () => modifierLocalizations.GetDescription('missing', 'en'),
        /Missing modifier description localization: missing/,
    );
});

test('modifier tag lookups include inherited tags and handle missing modifiers', () => {
    const physicalModifiers = modifierManager.GetModifiersByTag('physical');
    const damageModifiers = modifierManager.GetModifiersByTag('damage');

    assert.ok(physicalModifiers.some(modifier => modifier.id === 'spinAttack'));
    assert.ok(damageModifiers.some(modifier => modifier.id === 'spinAttack'));
    assert.equal(modifierManager.HasModifierTag('spinAttack', 'damage'), true);
    assert.equal(modifierManager.HasModifierTag('spinAttack', 'movement'), false);
    assert.equal(modifierManager.HasModifierTag('notLoaded', 'damage'), false);
    assert.deepEqual(modifierManager.GetModifiersByTag('notRegistered'), []);
});

test('survey pool IDs map to loaded modifiers and unknown IDs are rejected', () => {
    const originalGetSurveyableModifierIds = modifierPool.GetSurveyableModifierIds;
    const originalSelectModifiersForSurvey = modifierPool.SelectModifiersForSurvey;

    try {
        modifierPool.GetSurveyableModifierIds = () => ['health'];
        modifierPool.SelectModifiersForSurvey = () => ['dash'];
        assert.deepEqual(modifierManager.GetSurveyableModifiers(), [modifierManager.GetModifier('health')]);
        assert.deepEqual(modifierManager.SelectModifiersForSurvey(1), [modifierManager.GetModifier('dash')]);

        modifierPool.GetSurveyableModifierIds = () => ['notLoaded'];
        modifierPool.SelectModifiersForSurvey = () => ['notLoaded'];
        assert.throws(
            () => modifierManager.GetSurveyableModifiers(),
            /Survey pool contains unknown modifier: notLoaded/,
        );
        assert.throws(
            () => modifierManager.SelectModifiersForSurvey(1),
            /Survey pool contains unknown modifier: notLoaded/,
        );
    }
    finally {
        modifierPool.GetSurveyableModifierIds = originalGetSurveyableModifierIds;
        modifierPool.SelectModifiersForSurvey = originalSelectModifiersForSurvey;
    }
});

test('random survey selection returns loaded non-default modifiers', () => {
    const modifiers = modifierManager.SelectRandomModifiersForSurvey(5, () => 0);

    assert.equal(modifiers.length, 5);
    assert.equal(new Set(modifiers.map(modifier => modifier.id)).size, 5);
    assert.ok(modifiers.every(modifier =>
        !modifierPool.GetDefaultModifierIds().includes(modifier.id),
    ));
});
