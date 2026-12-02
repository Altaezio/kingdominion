const assert = require('node:assert/strict');
const test = require('node:test');
const modifierLocalizations = require('../source/modifiers/modifierLocalizations.js');

test('modifier names and descriptions resolve in French and English locales', () => {
    assert.equal(modifierLocalizations.GetName('health', 'fr-FR'), 'Vie');
    assert.equal(modifierLocalizations.GetName('health', 'en-US'), 'Health');
    assert.equal(modifierLocalizations.GetDescription('health', 'fr'), 'Ce qui fait tenir debout');
    assert.equal(modifierLocalizations.GetDescription('simpleAttack', 'fr'), 'Attaque de base au corps à corps');
    assert.equal(modifierLocalizations.GetDescription('simpleAttack', 'en'), 'Basic melee attack');
    modifierLocalizations.ValidateModifierLocalization('health');
});

test('unknown or missing modifier translations fail explicitly', () => {
    assert.throws(
        () => modifierLocalizations.GetName('notRegistered', 'en'),
        /Missing modifier name localization: notRegistered/,
    );
    assert.throws(
        () => modifierLocalizations.GetDescription('notRegistered', 'fr'),
        /Missing modifier description localization: notRegistered/,
    );
    assert.throws(
        () => modifierLocalizations.ValidateModifierLocalization('notRegistered'),
        /Missing modifier name localization: notRegistered/,
    );
});

test('unrecognized locales use the English translation', () => {
    assert.equal(modifierLocalizations.GetName('vision'), 'Vision');
    assert.equal(modifierLocalizations.GetDescription('vision', 'de-DE'), 'Allows seeing all enemy fighters on the map');
});
