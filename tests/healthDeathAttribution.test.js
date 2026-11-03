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
});
