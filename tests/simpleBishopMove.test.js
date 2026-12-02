const assert = require('node:assert/strict');
const test = require('node:test');
const simpleBishopMove = require('../source/modifiers/move/simpleBishopMove.js');

test('bishop movement turns diagonal events into diagonal position changes', () => {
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

    simpleBishopMove.ProcessEvent(barrack, 'fighter', arenaManager, {
        id: 'moveInDirection',
        modifierId: 'simpleBishopMove',
        executor: 'fighter',
        direction: 'southwest',
        amount: 2,
        timing: 'during',
    });

    assert.deepEqual(movedTo, ['fighter', 0, 1]);
});

test('bishop movement approaches the nearest enemy diagonally', () => {
    const commands = simpleBishopMove.GetCommand(
        {},
        'fighter',
        { GetObjectPosition: () => ({ x: 2, y: 2 }) },
        {},
        {
            id: 'moveTowardsClosest',
            type: 'instruction',
            reach: 1,
            visibleEnemies: [{ id: 'enemy', position: { x: 5, y: 5 } }],
        },
    );

    assert.deepEqual(commands.map(command => command.resultingEvent.direction), ['northeast']);
    assert.equal(commands[0].resultingEvent.destination, 'enemy');
    assert.equal(commands[0].resultingEvent.dist, 1);
});

test('bishop movement does not move fighters out of combat', () => {
    let moveCount = 0;
    const barrack = {
        GetFighterHolder: () => ({
            allFighters: { fighter: { outOfCombat: true } },
        }),
    };
    const arenaManager = {
        GetObjectPosition: () => ({ x: 1, y: 1 }),
        MoveObjectXY: () => {
            moveCount++;
        },
    };

    simpleBishopMove.ProcessEvent(barrack, 'fighter', arenaManager, {
        id: 'moveInDirection',
        modifierId: 'simpleBishopMove',
        executor: 'fighter',
        direction: 'northeast',
        amount: 1,
        timing: 'during',
    });

    assert.equal(moveCount, 0);
});
