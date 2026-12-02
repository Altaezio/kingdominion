const assert = require('node:assert/strict');
const test = require('node:test');
const barracks = require('../source/fighters/barracks.js');
const arenaManager = require('../source/combat/arenaManager.js');
const eventTextConstructor = require('../source/combat/eventTextConstructor.js');
const modifierLocalizations = require('../source/modifiers/modifierLocalizations.js');

function withEventDependencies(callback) {
    const original = {
        getFighterFullNameById: barracks.GetFighterFullNameById,
        getArena: arenaManager.GetArena,
        getModifierName: modifierLocalizations.GetName,
    };
    barracks.GetFighterFullNameById = id => ({
        1: '🐉 Alice',
        2: '🦊 Bob',
        3: '🐻 Carol',
    })[id];
    arenaManager.GetArena = () => ({
        fighterData: {
            2: { modifierData: { health: { currentHealth: 4 } } },
        },
    });
    modifierLocalizations.GetName = (id, locale) => `${locale}:${id}`;

    try {
        return callback();
    }
    finally {
        barracks.GetFighterFullNameById = original.getFighterFullNameById;
        arenaManager.GetArena = original.getArena;
        modifierLocalizations.GetName = original.getModifierName;
    }
}

test('event text formats turn and movement events in short and detailed modes', () => {
    withEventDependencies(() => {
        assert.equal(
            eventTextConstructor.GetEventText({ id: 'beginningOfCombat' }, 'en'),
            'The combat begins',
        );
        assert.equal(
            eventTextConstructor.GetEventText({ id: 'beginningOfYourTurn', executor: 1 }, 'en'),
            'It is 🐉 Alice’s turn',
        );
        assert.equal(
            eventTextConstructor.GetEventText({
                id: 'moveInDirection',
                executor: 1,
                amount: 2,
                direction: 'north',
                destination: 2,
            }, 'en', 'short'),
            '🐉 Alice moves 2 toward north',
        );
        assert.equal(
            eventTextConstructor.GetEventText({
                id: 'moveInDirection',
                executor: 1,
                amount: 2,
                direction: 'north',
                destination: 2,
            }, 'en', 'detailed'),
            '🐉 Alice moves 2 toward north to reach 🦊 Bob',
        );
    });
});

test('event text formats successful, missed, and received damage events', () => {
    withEventDependencies(() => {
        const attack = {
            id: 'sendDamage',
            targets: [2, 3],
            author: 1,
            amount: 5,
            modifierId: 'simpleAttack',
        };
        assert.equal(
            eventTextConstructor.GetEventText(attack, 'en'),
            '🐉 Alice attacks 🦊 Bob, 🐻 Carol for 5 damage',
        );
        assert.equal(
            eventTextConstructor.GetEventText(attack, 'en', 'detailed'),
            '🐉 Alice attacks 🦊 Bob, 🐻 Carol for 5 damage via en:simpleAttack',
        );
        assert.equal(
            eventTextConstructor.GetEventText({ ...attack, isMissed: true }, 'en', 'detailed'),
            '🐉 Alice misses 🦊 Bob, 🐻 Carol',
        );
        assert.equal(
            eventTextConstructor.GetEventText({
                id: 'receiveDamage',
                targets: [2],
                author: 1,
                amount: 3,
                reason: 'burning',
            }, 'fr', 'detailed'),
            '🦊 Bob se prend 3 dégâts par 🐉 Alice (burning)',
        );
        assert.equal(
            eventTextConstructor.GetEventText({
                id: 'receiveDamage',
                targets: [2],
                author: 1,
                amount: 3,
            }, 'en'),
            '🦊 Bob takes 3 damage from 🐉 Alice',
        );
    });
});

test('event text formats deaths and health details with fallbacks', () => {
    withEventDependencies(() => {
        assert.equal(
            eventTextConstructor.GetEventText({
                id: 'outOfCombat',
                targets: [2],
                reason: 'notEnoughHealth',
            }, 'en', 'detailed'),
            '🦊 Bob is dead from lack of health',
        );
        assert.equal(
            eventTextConstructor.GetEventText({
                id: 'outOfCombat',
                targets: [2],
                reason: 'other',
            }, 'en', 'detailed'),
            '🦊 Bob is dead',
        );
        assert.equal(
            eventTextConstructor.GetEventText({
                id: 'healthLoss',
                targets: [2],
                amount: 2,
                modifierId: 'health',
            }, 'en', 'detailed'),
            '🦊 Bob loses 2 HP (en:health) and now has 4',
        );
        assert.equal(
            eventTextConstructor.GetEventText({
                id: 'healthLoss',
                targets: [3],
                amount: 1,
                modifierId: 'health',
            }, 'en', 'detailed'),
            '🐻 Carol loses 1 HP (en:health) and now has inconnu',
        );
    });
});

test('event text handles unknown events and logs formatter failures', () => {
    assert.equal(
        eventTextConstructor.GetEventText({ id: 'customEvent' }, 'en', 'detailed'),
        'Unknown event: customEvent',
    );

    const originalConsoleError = console.error;
    const loggedErrors = [];
    console.error = (...args) => loggedErrors.push(args);
    try {
        assert.equal(eventTextConstructor.GetEventText(undefined, 'en'), '');
        assert.equal(loggedErrors.length, 1);
        assert.match(loggedErrors[0][0], /Error on event GetEventText/);
    }
    finally {
        console.error = originalConsoleError;
    }
});
