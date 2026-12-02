const assert = require('node:assert/strict');
const test = require('node:test');

test('combat records each death once and credits only persistent non-self kills', async () => {
    const modulePaths = [
        require.resolve('../source/persistence/guildData.js'),
        require.resolve('../source/fighters/barracks.js'),
        require.resolve('../source/combat/arenaManager.js'),
        require.resolve('../source/modifiers/modifierManager.js'),
        require.resolve('../source/combat/eventTextConstructor.js'),
        require.resolve('../source/combat/eventUtils.js'),
    ];
    const originalModules = new Map(modulePaths.map(modulePath => [modulePath, require.cache[modulePath]]));
    const arena = {
        fighterData: {
            1: { modifierIds: [] },
            2: { modifierIds: [] },
            3: { modifierIds: [] },
            4: { modifierIds: [] },
        },
        summaryLog: [],
        runOptions: { persistFighterStats: true },
        turn: { number: 4 },
    };
    const creditedKills = [];

    function mockModule(modulePath, exports) {
        require.cache[modulePath] = {
            id: modulePath,
            filename: modulePath,
            loaded: true,
            exports,
        };
    }

    mockModule(modulePaths[0], { getSettings: () => ({ locale: 'en' }) });
    mockModule(modulePaths[1], {
        GetFighterHolder: () => ({
            allFighters: { 1: { id: 1 }, 2: { id: 2 }, 3: { id: 3 }, 4: { id: 4 } },
        }),
        RecordKill(fighterId) {
            creditedKills.push(fighterId);
        },
    });
    mockModule(modulePaths[2], {
        GetArena: () => arena,
        RecordDeath(fighterId, killerId, turn) {
            if (arena.summaryLog.some(entry => String(entry.fighterId) === String(fighterId))) {
                return false;
            }
            arena.summaryLog.push({ fighterId, killerId, turn });
            return true;
        },
        RecordEvent() {
            /* empty */
        },
    });
    mockModule(modulePaths[3], {});
    mockModule(modulePaths[4], { GetEventText: () => '' });
    mockModule(modulePaths[5], {
        ValidateEvent(event) {
            event.targets ??= [];
            return event;
        },
    });

    const gameEnginePath = require.resolve('../source/combat/gameEngine.js');
    const originalGameEngine = require.cache[gameEnginePath];
    delete require.cache[gameEnginePath];

    try {
        const gameEngine = require('../source/combat/gameEngine.js');
        const resolveDeath = async (target, author) => {
            await gameEngine.ResolveEventStack([{
                id: 'outOfCombat',
                timing: 'during',
                targets: [target],
                author,
                consequences: [],
            }], ['1', '2', '3', '4'], 0, {
                async log() {
                    /* empty */
                },
            });
        };

        await resolveDeath(2, 1);
        await resolveDeath(2, 1);
        await resolveDeath(3);
        await resolveDeath(1, 1);
        arena.runOptions.persistFighterStats = false;
        await resolveDeath(4, 1);

        assert.deepEqual(creditedKills, [1]);
        assert.deepEqual(arena.summaryLog, [
            { fighterId: 2, killerId: 1, turn: 4 },
            { fighterId: 3, killerId: undefined, turn: 4 },
            { fighterId: 1, killerId: 1, turn: 4 },
            { fighterId: 4, killerId: 1, turn: 4 },
        ]);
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
