const assert = require('node:assert/strict');
const test = require('node:test');
const { ApplyLocalizations, GetLocalizedText, Text } = require('../source/discord/commandLocalizations.js');

test('localized text selects French and English and interpolates supplied values', () => {
    const localization = { fr: 'Bonjour {name}', en: 'Hello {name}' };

    assert.equal(GetLocalizedText(localization, 'fr-CA'), 'Bonjour {name}');
    assert.equal(GetLocalizedText(localization, 'en-GB'), 'Hello {name}');
    assert.equal(Text({ locale: 'fr-FR' }, 'fighter-list', 'header'), 'Liste de tous les combattants :');
    assert.equal(Text({ locale: 'en-US' }, 'join', 'limit', { limit: 0 }), 'You have reached the limit of 0 fighter(s).');
    assert.equal(Text({ locale: 'en-US' }, 'fighter-list', 'entry', { name: 'Alice' }), '\n - {icon} Name: **Alice**, Player: **{player}**{status}');
});

test('Text reports missing localization keys explicitly', () => {
    assert.throws(
        () => Text({ locale: 'en-US' }, 'fighter-list', 'missing'),
        /Missing localization: fighter-list\.missing/,
    );
});

test('ApplyLocalizations adds command and known option translations in place', () => {
    const command = {
        name: 'fighter-info',
        description: 'Original description',
        options: [
            { name: 'name', description: 'Original name' },
            { name: 'in-combat', description: 'Original option' },
            { name: 'untranslated', description: 'Untranslated option' },
        ],
    };

    assert.strictEqual(ApplyLocalizations(command), command);
    assert.deepEqual(command.description_localizations, {
        fr: 'Donne les informations sur ton combattant',
        'en-US': 'Shows information about your fighter',
    });
    assert.deepEqual(command.options[0].description_localizations, {
        fr: 'Nom de ton combattant',
        'en-US': 'Your fighter\'s name',
    });
    assert.deepEqual(command.options[1].description_localizations, {
        fr: 'Afficher les modificateurs du combat en cours (par défaut si un combat est en cours)',
        'en-US': 'Show current combat modifiers (default when a combat is in progress)',
    });
    assert.equal(command.options[2].description_localizations, undefined);
});

test('ApplyLocalizations leaves commands without translations unchanged', () => {
    const command = { name: 'unknown-command', options: [] };
    assert.strictEqual(ApplyLocalizations(command), command);
    assert.equal(command.description_localizations, undefined);
});
