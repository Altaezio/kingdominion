const assert = require('node:assert/strict');
const test = require('node:test');
const eventTexts = require('../source/combat/eventTexts.js');

function placeholders(template) {
    return [...template.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
}

test('all event text templates have matching French and English variants', () => {
    for (const [eventName, translations] of Object.entries(eventTexts)) {
        assert.deepEqual(Object.keys(translations).sort(), ['en', 'fr'], eventName);
        assert.deepEqual(
            Object.keys(translations.en).sort(),
            Object.keys(translations.fr).sort(),
            `${eventName} template variants`,
        );

        for (const templateName of Object.keys(translations.en)) {
            const english = translations.en[templateName];
            const french = translations.fr[templateName];
            assert.equal(typeof english, 'string', `${eventName}.${templateName}.en`);
            assert.equal(typeof french, 'string', `${eventName}.${templateName}.fr`);
            assert.ok(english.length > 0, `${eventName}.${templateName}.en`);
            assert.ok(french.length > 0, `${eventName}.${templateName}.fr`);
            assert.deepEqual(
                placeholders(english),
                placeholders(french),
                `${eventName}.${templateName} interpolation keys`,
            );
        }
    }
});
