const assert = require('node:assert/strict');
const test = require('node:test');
const health = require('../source/modifiers/passive/health.js');

test('lethal damage attributes the death to the attacker', () => {
    const fighterData = {
        2: {
            modifierData: { health: { currentHealth: 2 } },
            isOutOfCombat: false,
        },
    };
    const arena = { fighterData };
    const event = {
        id: 'receiveDamage',
        timing: 'during',
        targets: [2],
        author: 1,
        amount: 2,
        consequences: [],
    };

    health.ProcessEvent({}, 2, { GetArena: () => arena }, event);

    assert.equal(event.consequences[0].id, 'outOfCombat');
    assert.equal(event.consequences[0].author, 1);
    assert.equal(fighterData[2].modifierData.health.currentHealth, 0);
    assert.equal(event.consequences[1].id, 'healthLoss');
    assert.equal(event.consequences[1].amount, 2);
});

test('health reports requested current and maximum values', () => {
    const arena = {
        fighterData: {
            2: { modifierData: { health: { currentHealth: 6 } } },
        },
    };
    const info = { currentHealth: undefined, maxHealth: undefined };

    health.GatherInfo({}, 2, { GetArena: () => arena }, info);

    assert.deepEqual(info, { currentHealth: 6, maxHealth: 10 });
    assert.deepEqual(health.defaultData, { currentHealth: 10 });
});

test('health ignores missed and non-positive damage and records out-of-combat state', () => {
    const fighterData = {
        2: {
            modifierData: { health: { currentHealth: 6 } },
            isOutOfCombat: false,
        },
    };
    const arena = { fighterData };
    const arenaManager = { GetArena: () => arena };
    const ignoredEvents = [
        { id: 'receiveDamage', targets: [2], timing: 'during', amount: 3, isMissed: true, consequences: [] },
        { id: 'receiveDamage', targets: [2], timing: 'during', amount: 0, consequences: [] },
        { id: 'receiveDamage', targets: [2], timing: 'before', amount: 3, consequences: [] },
    ];

    for (const event of ignoredEvents) {
        health.ProcessEvent({}, 2, arenaManager, event);
    }

    assert.equal(fighterData[2].modifierData.health.currentHealth, 6);
    assert.ok(ignoredEvents.every(event => event.consequences.length === 0));

    health.ProcessEvent({}, 2, arenaManager, {
        id: 'outOfCombat',
        targets: [2],
        timing: 'during',
        consequences: [],
    });
    assert.equal(fighterData[2].isOutOfCombat, true);
});
