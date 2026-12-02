const assert = require('node:assert/strict');
const test = require('node:test');
const simpleCrossMove = require('../source/modifiers/move/simpleCrossMove.js');

test('cross movement turns directional events into cardinal position changes', () => {
    let movedTo;
    const barrack = {
        GetFighterHolder: () => ({
            allFighters: { fighter: { outOfCombat: false } },
        }),
    };
    const arenaManager = {
        GetObjectPosition: () => ({ x: 2, y: 3 }),
        MoveObjectXY: (...args) => {
            movedTo = args;
        },
    };

    simpleCrossMove.ProcessEvent(barrack, 'fighter', arenaManager, {
        id: 'moveInDirection',
        modifierId: 'simpleCrossMove',
        executor: 'fighter',
        direction: 'west',
        amount: 2,
        timing: 'during',
    });

    assert.deepEqual(movedTo, ['fighter', 0, 3]);
});

test('cross movement ignores unrelated events and fighters out of combat', () => {
    let moveCount = 0;
    let outOfCombat = true;
    const barrack = {
        GetFighterHolder: () => ({
            allFighters: { fighter: { outOfCombat } },
        }),
    };
    const arenaManager = {
        GetObjectPosition: () => ({ x: 1, y: 1 }),
        MoveObjectXY: () => {
            moveCount++;
        },
    };
    const event = {
        id: 'moveInDirection',
        modifierId: 'simpleCrossMove',
        executor: 'fighter',
        direction: 'north',
        amount: 1,
        timing: 'during',
    };

    simpleCrossMove.ProcessEvent(barrack, 'fighter', arenaManager, event);
    outOfCombat = false;
    simpleCrossMove.ProcessEvent(barrack, 'fighter', arenaManager, { ...event, timing: 'before' });
    simpleCrossMove.ProcessEvent(barrack, 'fighter', arenaManager, { ...event, executor: 'other' });
    simpleCrossMove.ProcessEvent(barrack, 'fighter', arenaManager, { ...event, modifierId: 'other' });

    assert.equal(moveCount, 0);
});

test('cross movement approaches the nearest enemy with a cardinal command', () => {
    const commands = simpleCrossMove.GetCommand(
        {},
        'fighter',
        { GetObjectPosition: () => ({ x: 0, y: 0 }) },
        {},
        {
            id: 'moveTowardsClosest',
            type: 'instruction',
            reach: 1,
            visibleEnemies: [{ id: 'enemy', position: { x: 0, y: 3 } }],
        },
    );

    assert.equal(commands.length, 1);
    assert.deepEqual(commands[0].resultingEvent, {
        id: 'moveInDirection',
        modifierId: 'simpleCrossMove',
        executor: 'fighter',
        targets: ['fighter'],
        author: 'fighter',
        amount: 1,
        dist: 1,
        direction: 'north',
        destination: 'enemy',
    });
});
