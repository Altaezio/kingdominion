const assert = require('node:assert/strict');
const test = require('node:test');

test('combat run options can raise the per-user fighter limit for a test roster', async () => {
    const modulePaths = [
        require.resolve('../source/persistence/guildData.js'),
        require.resolve('../source/fighters/barracks.js'),
        require.resolve('../source/combat/arenaManager.js'),
        require.resolve('../source/modifiers/modifierManager.js'),
        require.resolve('../utils.js'),
    ];
    const originalModules = new Map(modulePaths.map(modulePath => [modulePath, require.cache[modulePath]]));
    const fighters = Object.fromEntries(Array.from({ length: 9 }, (_, index) => {
        const id = index + 1;
        return [id, { id, userLocalId: id <= 4 ? 1 : 2, currentTeamId: 0 }];
    }));
    const fighterHolder = { allFighters: fighters };
    const arena = {
        state: 'initialisation',
        paused: false,
        turn: { number: 0, turnOrder: [], currentTurnTakerInd: 0 },
        width: 5,
        height: 5,
        map: {},
        fighterData: {},
        log: [],
    };
    const positions = {};
    let combatFighterIds;

    function mockModule(modulePath, exports) {
        require.cache[modulePath] = {
            id: modulePath,
            filename: modulePath,
            loaded: true,
            exports,
        };
    }

    mockModule(modulePaths[0], { getSettings: () => ({ maxFightersPerUser: 1 }) });
    mockModule(modulePaths[1], {
        LoadAllFighters() {
            /* empty */
        },
        GetFighterHolder: () => fighterHolder,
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
            arena.state = 'initialisation';
            arena.paused = false;
            arena.turn = { number: 0, turnOrder: [], currentTurnTakerInd: 0 };
            arena.map = {};
            arena.fighterData = {};
        },
        SetSeed: seed => seed ?? 'test-seed',
        GetSpawnPoints: count => Array.from({ length: count }, (_, index) => ({ x: index, y: 0 })),
        AddFighter(fighter, position) {
            positions[fighter.id] = position;
            arena.fighterData[fighter.id] = { isOutOfCombat: false };
            arena.map[`${position.x};${position.y}`] = [fighter.id];
        },
        GetObjectPosition(fighterId) {
            return positions[fighterId];
        },
        GetMapVisualisation: () => 'map',
        SaveArena() {
            /* empty */
        },
    });
    mockModule(modulePaths[3], {
        LoadModifiers() {
            /* empty */
        },
    });
    mockModule(modulePaths[4], {
        sleep: async () => {
            /* empty */
        },
        ShuffleInPlace() {
            /* empty */
        },
    });

    const gameEnginePath = require.resolve('../source/combat/gameEngine.js');
    const originalGameEngine = require.cache[gameEnginePath];
    delete require.cache[gameEnginePath];

    try {
        const gameEngine = require('../source/combat/gameEngine.js');
        gameEngine.NewTurn = async turn => {
            combatFighterIds = turn.fightersOnMapIds;
            arena.state = 'finished';
        };
        const output = {
            async log() {
                /* empty */
            },
            async sendError(error) {
                throw new Error(error);
            },
        };

        await gameEngine.RunCombat(output, 'test-roster', {
            persistFighterStats: false,
            turnDelaySeconds: 0,
            maxFightersPerUser: 4,
            fighterIds: Array.from({ length: 8 }, (_, index) => String(index + 1)),
        });

        assert.deepEqual(combatFighterIds, ['1', '2', '3', '4', '5', '6', '7', '8']);
        assert.equal(arena.runOptions.maxFightersPerUser, 4);
        assert.deepEqual(arena.runOptions.fighterIds, ['1', '2', '3', '4', '5', '6', '7', '8']);
        await assert.rejects(
            gameEngine.RunCombat(output, undefined, { maxFightersPerUser: 0 }),
            /maxFightersPerUser must be a positive integer/,
        );
        await assert.rejects(
            gameEngine.RunCombat(output, undefined, { fighterIds: ['1', '1'] }),
            /fighterIds must not contain duplicates/,
        );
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
