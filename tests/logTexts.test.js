const assert = require('node:assert/strict');
const test = require('node:test');
const { GetLogText, GetLogDescriptor } = require('../source/combat/logTexts.js');

test('GetLogText localizes both languages and preserves valid falsy substitutions', () => {
    assert.deepEqual(GetLogText('combatStart', { seed: 0 }), {
        fr: 'Que les jeux commencent ! Seed : 0',
        en: 'Let the games begin! Seed: 0',
    });
    assert.deepEqual(GetLogText('turn'), {
        fr: '## --- Tour **{number}** ---',
        en: '## --- **Turn {number}** ---',
    });
});

test('GetLogText rejects unknown keys and descriptors retain their values', () => {
    assert.throws(() => GetLogText('unknownLogKey'), /Missing log localization/);
    const values = { fighter: '🐉 Alice' };
    const descriptor = GetLogDescriptor('winner', values);
    assert.deepEqual(descriptor, { key: 'winner', values });
    assert.strictEqual(descriptor.values, values);
});
