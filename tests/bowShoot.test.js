const assert = require('node:assert/strict');
const test = require('node:test');
const bowShoot = require('../source/modifiers/action/bowShoot.js');

function createArenaManager(random = () => 0) {
    return {
        GetObjectPosition: () => ({ x: 0, y: 0 }),
        Random: random,
    };
}

test('bow shoot attacks one target at its maximum range with its configured damage', () => {
    const command = bowShoot.GetCommand(
        {},
        'archer',
        createArenaManager(() => 0.75),
        { visibleEnemies: [{ id: 'target', position: { x: 6, y: 4 } }] },
    );

    assert.equal(command.type, 'actionCommand');
    assert.equal(command.modifierId, 'bowShoot');
    assert.deepEqual(command.resultingEvent, {
        id: 'sendDamage',
        modifierId: 'bowShoot',
        executor: 'archer',
        author: 'archer',
        targets: ['target'],
        amount: 2,
        reachMin: 2,
        reachMax: 10,
        isMissed: false,
    });
});

test('bow shoot moves away from too-close enemies and toward enemies beyond range', () => {
    const tooClose = bowShoot.GetCommand(
        {},
        'archer',
        createArenaManager(),
        { visibleEnemies: [{ id: 'close', position: { x: 1, y: 0 } }] },
    );
    const tooFar = bowShoot.GetCommand(
        {},
        'archer',
        createArenaManager(),
        { visibleEnemies: [{ id: 'far', position: { x: 11, y: 0 } }] },
    );

    assert.equal(tooClose.id, 'moveAwayFromClosest');
    assert.equal(tooClose.reachMin, 2);
    assert.equal(tooFar.id, 'moveTowardsClosest');
    assert.equal(tooFar.reachMax, 10);
});

test('bow shoot marks attacks as missed when the seeded roll exceeds its accuracy', () => {
    const command = bowShoot.GetCommand(
        {},
        'archer',
        createArenaManager(() => 0.76),
        { visibleEnemies: [{ id: 'target', position: { x: 2, y: 0 } }] },
    );

    assert.equal(command.resultingEvent.isMissed, true);
});
