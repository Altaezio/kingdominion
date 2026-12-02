const assert = require('node:assert/strict');
const test = require('node:test');

test('combat fail-safe persists the paused arena state', async () => {
    const modulePaths = [
        require.resolve('../source/persistence/guildData.js'),
        require.resolve('../source/fighters/barracks.js'),
        require.resolve('../source/combat/arenaManager.js'),
        require.resolve('../source/modifiers/modifierManager.js'),
        require.resolve('../utils.js'),
    ];
    const originalModules = new Map(modulePaths.map(modulePath => [modulePath, require.cache[modulePath]]));
    const arena = {
        state: 'battling',
        paused: false,
        turn: { number: 1, turnOrder: [], currentTurnTakerInd: 0 },
        fighterData: {
            1: { isOutOfCombat: false },
            2: { isOutOfCombat: false },
        },
    };
    const fighterHolder = {
        allFighters: {
            1: { id: 1, currentTeamId: 1 },
            2: { id: 2, currentTeamId: 2 },
        },
    };
    const savedArenaStates = [];
    const errors = [];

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
    });
    mockModule(modulePaths[2], {
        LoadArena() {
            /* empty */
        },
        GetArena: () => arena,
        GetState: () => arena.state,
        GetObjectPosition: fighterId => ({ x: Number(fighterId), y: 0 }),
        SaveArena(name) {
            savedArenaStates.push({ name, paused: arena.paused });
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
        gameEngine.NewTurn = async () => {
            /* empty */
        };
        await gameEngine.RunCombat({
            async log() {
                /* empty */
            },
            async sendError(message) {
                errors.push(message);
            },
        }, undefined, {
            persistFighterStats: false,
            turnDelaySeconds: 0,
            actionDelaySeconds: 0,
        });

        assert.equal(arena.paused, true);
        assert.deepEqual(savedArenaStates.at(-1), { name: 'currentArena', paused: true });
        assert.equal(errors.length, 1);
        assert.match(errors[0], /combat mis en pause/i);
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
