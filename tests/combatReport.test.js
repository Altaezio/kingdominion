const assert = require('node:assert/strict');
const test = require('node:test');
const { GetCombatReport } = require('../source/combat/logTexts.js');

test('combat report includes deaths, killers, winners, and turn count in both locales', () => {
    const report = GetCombatReport({
        deaths: [
            { fighter: '🐉 Alice', killer: '🗡️ Bob', turn: 3 },
            { fighter: '🧙 Carol', turn: 5 },
        ],
        winners: ['🗡️ Bob'],
        turns: 6,
    });

    assert.match(report.en, /Alice died on turn 3, killed by 🗡️ Bob/);
    assert.match(report.en, /Carol died on turn 5, killed by an unknown cause/);
    assert.match(report.en, /Winner\(s\): 🗡️ Bob/);
    assert.match(report.en, /Turns played: 6/);
    assert.match(report.fr, /Alice est mort au tour 3, tué par 🗡️ Bob/);
    assert.match(report.fr, /Carol est mort au tour 5, tué par une cause inconnue/);
    assert.match(report.fr, /Nombre de tours : 6/);
});

test('combat report identifies a draw and combats without deaths', () => {
    const report = GetCombatReport({ deaths: [], winners: [], turns: 0 });

    assert.match(report.en, /No fighters died/);
    assert.match(report.en, /ended in a draw/);
    assert.match(report.fr, /Aucun combattant n'est mort/);
    assert.match(report.fr, /égalité/);
});
