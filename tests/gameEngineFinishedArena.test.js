const assert = require('node:assert/strict');
const test = require('node:test');

test('finished arena is preserved until the next combat starts', async () => {
    const modulePaths = [
        require.resolve('../source/persistence/guildData.js'),
        require.resolve('../source/fighters/barracks.js'),
        require.resolve('../source/combat/arenaManager.js'),
        require.resolve('../source/modifiers/modifierManager.js'),
    ];
    const originalModules = new Map(modulePaths.map(modulePath => [modulePath, require.cache[modulePath]]));
    const fighters = {
        1: { id: 1, userLocalId: 1, currentTeamId: 1 },
        2: { id: 2, userLocalId: 2, currentTeamId: 2 },
    };
    const fighterHolder = { allFighters: fighters };
    const arena = {
        state: 'battling',
        paused: false,
        turn: { number: 1, turnOrder: [], currentTurnTakerInd: 0 },
        width: 5,
        height: 5,
        map: { '0,0': 1, '1,0': 2 },
        fighterData: {
            1: { isOutOfCombat: false },
            2: { isOutOfCombat: false },
        },
        log: [],
    };
    const positions = { 1: { x: 0, y: 0 }, 2: { x: 1, y: 0 } };
    const savedArenas = [];
    let resetCount = 0;
    let turnCount = 0;
    const loggedMessages = [];

    function mockModule(modulePath, exports) {
        require.cache[modulePath] = {
            id: modulePath,
            filename: modulePath,
            loaded: true,
            exports,
        };
    }

    mockModule(modulePaths[0], { getSettings: () => ({ maxFightersPerUser: 2 }) });
    mockModule(modulePaths[1], {
        LoadAllFighters() {
            /* empty */
        },
        GetFighterHolder: () => fighterHolder,
        GetFighterFullName: fighter => fighter.name ?? `Fighter ${fighter.id}`,
        RecordMatchResult() {
            /* empty */
        },
        SaveFighters() {
            /* empty */
        },
    });
    mockModule(modulePaths[2], {
        LoadArena() {
            /* empty */
        },
        GetArena: () => arena,
        GetState: () => arena.state,
        SetState(state) {
            arena.state = state;
        },
        ResetArena() {
            resetCount++;
            arena.state = 'initialisation';
            arena.paused = false;
            arena.turn = { number: 0, turnOrder: [], currentTurnTakerInd: 0 };
            arena.map = {};
            arena.fighterData = {};
            arena.log = [];
        },
        SetSeed: () => 'test-seed',
        GetSpawnPoints: () => [{ x: 0, y: 0 }, { x: 1, y: 0 }],
        AddFighter(fighter, position) {
            arena.map[`${position.x},${position.y}`] = fighter.id;
            arena.fighterData[fighter.id] = { isOutOfCombat: false };
            positions[fighter.id] = position;
        },
        GetMapVisualisation: () => 'map',
        GetObjectPosition: fighterId => positions[fighterId],
        SaveArena(name) {
            savedArenas.push({ name, arena: structuredClone(arena) });
        },
    });
    mockModule(modulePaths[3], {
        LoadModifiers() {
            /* empty */
        },
    });

    const gameEnginePath = require.resolve('../source/combat/gameEngine.js');
    const originalGameEngine = require.cache[gameEnginePath];
    delete require.cache[gameEnginePath];

    try {
        const gameEngine = require('../source/combat/gameEngine.js');
        gameEngine.NewTurn = async () => {
            turnCount++;
            arena.fighterData[2].isOutOfCombat = true;
        };
        const output = {
            async log(message, options) {
                loggedMessages.push({ message, options });
            },
            async sendError(error) {
                throw new Error(error);
            },
        };

        await gameEngine.RunCombat(output, undefined, { turnDelaySeconds: 0 });

        assert.equal(resetCount, 0);
        assert.equal(arena.state, 'finished');
        assert.notDeepEqual(arena.map, {});
        const completedArena = savedArenas.find(saved => saved.name === 'currentArena');
        assert.ok(completedArena);
        assert.equal(completedArena.arena.state, 'finished');
        assert.notDeepEqual(completedArena.arena.map, {});
        assert.ok(savedArenas.some(saved => saved.name !== 'currentArena' && saved.arena.state === 'finished'));
        assert.ok(loggedMessages.some(entry => entry.options?.mentionKingdominion));

        await gameEngine.RunCombat(output, undefined, { turnDelaySeconds: 0 });

        assert.equal(resetCount, 1);
        assert.equal(turnCount, 2);
        assert.equal(arena.state, 'finished');
        assert.notDeepEqual(arena.map, {});
    }
    finally {
        delete require.cache[gameEnginePath];
        if (originalGameEngine) {
            require.cache[gameEnginePath] = originalGameEngine;
        }
        for (const [modulePath, originalModule] of originalModules) {
            if (originalModule) {
                require.cache[modulePath] = originalModule;
            }
            else {
                delete require.cache[modulePath];
            }
        }
    }
});
