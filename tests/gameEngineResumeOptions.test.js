const assert = require('node:assert/strict');
const test = require('node:test');

test('resumed combat keeps the run options saved with its arena', async () => {
    const modulePaths = [
        require.resolve('../source/persistence/guildData.js'),
        require.resolve('../source/fighters/barracks.js'),
        require.resolve('../source/combat/arenaManager.js'),
        require.resolve('../source/modifiers/modifierManager.js'),
        require.resolve('../utils.js'),
    ];
    const originalModules = new Map(modulePaths.map(modulePath => [modulePath, require.cache[modulePath]]));
    const fighterHolder = {
        allFighters: {
            1: { id: 1, userLocalId: 1, currentTeamId: 0 },
            2: { id: 2, userLocalId: 2, currentTeamId: 0 },
        },
    };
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
    const savedArenas = [];
    const sleepDurations = [];
    const newTurnOptions = [];
    let fighterSaves = 0;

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
        GetFighterFullName: fighter => `Fighter ${fighter.id}`,
        RecordMatchResult() {
            /* empty */
        },
        SaveFighters() {
            fighterSaves++;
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
            arena.log = [];
        },
        SetSeed: seed => seed ?? 'test-seed',
        GetSpawnPoints: () => [{ x: 0, y: 0 }, { x: 1, y: 0 }],
        AddFighter(fighter, position) {
            arena.map[`${position.x},${position.y}`] = fighter.id;
            arena.fighterData[fighter.id] = { isOutOfCombat: false };
            positions[fighter.id] = position;
        },
        GetObjectPosition: fighterId => positions[fighterId],
        GetMapVisualisation: () => 'map',
        SaveArena(name) {
            savedArenas.push({ name, arena: structuredClone(arena) });
        },
    });
    mockModule(modulePaths[3], {
        LoadModifiers() {
            /* empty */
        },
    });
    mockModule(modulePaths[4], {
        async sleep(seconds) {
            sleepDurations.push(seconds);
            arena.paused = true;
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
        gameEngine.NewTurn = async (_turn, _output, options) => {
            newTurnOptions.push(options);
        };
        const output = {
            async log() {
                /* empty */
            },
            async sendError(error) {
                throw new Error(error);
            },
        };
        const options = {
            persistFighterStats: false,
            turnDelaySeconds: 1800,
            actionDelaySeconds: 45,
            debug: true,
        };

        await gameEngine.RunCombat(output, 'resume-options-test', options);

        assert.deepEqual(arena.runOptions, options);
        assert.deepEqual(savedArenas.find(saved => saved.name === 'currentArena').arena.runOptions, options);
        assert.deepEqual(sleepDurations, [1800]);

        arena.paused = false;
        await gameEngine.RunCombat(output);

        assert.deepEqual(newTurnOptions, [
            { actionDelaySeconds: 45, debug: true },
            { actionDelaySeconds: 45, debug: true },
        ]);
        assert.deepEqual(sleepDurations, [1800, 1800]);
        assert.equal(fighterSaves, 0);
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
