const assert = require('node:assert/strict');
const test = require('node:test');

test('combat only fetches fighters already recorded in the arena', async () => {
    const modulePaths = [
        require.resolve('../source/persistence/guildData.js'),
        require.resolve('../source/fighters/barracks.js'),
        require.resolve('../source/combat/arenaManager.js'),
        require.resolve('../source/modifiers/modifierManager.js'),
    ];
    const originalModules = new Map(modulePaths.map(modulePath => [modulePath, require.cache[modulePath]]));
    const arena = {
        state: 'battling',
        paused: false,
        turn: { number: 1, turnOrder: [], currentTurnTakerInd: 0 },
        fighterData: { 1: {}, 2: {} },
    };
    const fighterHolder = {
        allFighters: {
            1: { id: 1, userLocalId: 1 },
            2: { id: 2, userLocalId: 2 },
            3: { id: 3, userLocalId: 3 },
        },
    };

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
        GetObjectPosition(fighterId) {
            assert.ok(Object.prototype.hasOwnProperty.call(arena.fighterData, fighterId));
            return { x: fighterId, y: 0 };
        },
        SaveArena() {
            /* empty */
        },
    });
    mockModule(modulePaths[3], {
        LoadModifiers() {
            /* empty */
        },
    });

    const gameEnginePath = require.resolve('../source/combat/gameEngine.js');
    delete require.cache[gameEnginePath];

    try {
        const gameEngine = require('../source/combat/gameEngine.js');
        let combatFighterIds;
        let newTurnOptions;
        gameEngine.NewTurn = async (turn, _output, options) => {
            combatFighterIds = turn.fightersOnMapIds;
            newTurnOptions = options;
            arena.state = 'finished';
        };

        await gameEngine.RunCombat({
            async log() {
                /* empty */
            },
            async sendError(error) {
                throw new Error(error);
            },
        }, undefined, { turnDelaySeconds: 0, debug: true });

        assert.deepEqual(combatFighterIds, ['1', '2']);
        assert.equal(newTurnOptions.debug, true);
    }
    finally {
        delete require.cache[gameEnginePath];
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
