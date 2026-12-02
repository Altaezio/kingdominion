const assert = require('node:assert/strict');
const test = require('node:test');
const arenaManager = require('../source/combat/arenaManager.js');
const simpleBishopMove = require('../source/modifiers/move/simpleBishopMove.js');
const simpleCrossMove = require('../source/modifiers/move/simpleCrossMove.js');
const dash = require('../source/modifiers/move/dash.js');

function createArenaManager(position, width = 5, height = 5) {
    return {
        GetArena: () => ({ width, height }),
        GetObjectPosition: () => position,
    };
}

test('cross movement only suggests in-bounds steps at a map edge', () => {
    const position = { x: 0, y: 1 };
    const arena = createArenaManager(position);
    const towards = simpleCrossMove.GetCommand({}, 'fighter', arena, {}, {
        id: 'moveTowardsClosest',
        type: 'instruction',
        reach: 1,
        visibleEnemies: [{ id: 'enemy', position: { x: 2, y: 1 } }],
    });
    const away = simpleCrossMove.GetCommand({}, 'fighter', arena, {}, {
        id: 'moveAwayFromClosest',
        type: 'instruction',
        reachMin: 1,
        visibleEnemies: [{ id: 'enemy', position: { x: 1, y: 1 } }],
    });

    assert.deepEqual(towards.map(command => command.resultingEvent.direction), ['east']);
    assert.ok(away.every(command =>
        command.resultingEvent.direction !== 'west',
    ));
    for (const command of away) {
        const { direction } = command.resultingEvent;
        const destination = {
            x: position.x + (direction === 'east' ? 1 : direction === 'west' ? -1 : 0),
            y: position.y + (direction === 'north' ? 1 : direction === 'south' ? -1 : 0),
        };
        assert.ok(destination.x >= 0 && destination.x < 5);
        assert.ok(destination.y >= 0 && destination.y < 5);
    }
});

test('bishop movement excludes diagonal destinations beyond map boundaries', () => {
    const position = { x: 0, y: 0 };
    const arena = createArenaManager(position);
    const commands = simpleBishopMove.GetCommand({}, 'fighter', arena, {}, {
        id: 'moveTowardsClosest',
        type: 'instruction',
        reach: 1,
        visibleEnemies: [{ id: 'enemy', position: { x: 3, y: 3 } }],
    });

    assert.deepEqual(commands.map(command => command.resultingEvent.direction), ['northeast']);
});

test('dash only suggests two-cell destinations inside the arena', () => {
    const position = { x: 4, y: 2 };
    const dashArenaManager = {
        GetArena: () => ({
            width: 5,
            height: 5,
            fighterData: { fighter: { modifierData: { dash: { cooldownTurnsRemaining: 0 } } } },
        }),
        GetObjectPosition: () => position,
    };
    const commands = dash.GetCommand({}, 'fighter', dashArenaManager, {}, {
        id: 'moveTowardsClosest',
        type: 'instruction',
        visibleEnemies: [{ id: 'enemy', position: { x: 1, y: 2 } }],
    });
    const directions = commands.map(command => command.resultingEvent.direction);

    assert.ok(directions.includes('west'));
    assert.ok(directions.every(direction => !['east', 'northeast', 'southeast'].includes(direction)));
});

test('arena rejects direct movement beyond map boundaries', () => {
    const originalGetArena = arenaManager.GetArena;
    const arena = {
        width: 2,
        height: 2,
        map: { '0;0': ['fighter'] },
    };
    arenaManager.GetArena = () => arena;

    try {
        assert.equal(arenaManager.MoveObjectXY('fighter', -1, 0), false);
        assert.deepEqual(arena.map, { '0;0': ['fighter'] });
        assert.equal(arenaManager.MoveObjectXY('fighter', 1, 1), true);
        assert.deepEqual(arena.map, { '1;1': ['fighter'] });
    }
    finally {
        arenaManager.GetArena = originalGetArena;
    }
});
