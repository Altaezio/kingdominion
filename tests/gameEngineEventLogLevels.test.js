const assert = require('node:assert/strict');
const test = require('node:test');

test('combat events route detailed and important logs and retain death summaries', async () => {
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
        },
        turn: { number: 4 },
    };
    const loggedMessages = [];
    const summaries = [];
    const recordedEvents = [];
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
        GetFighterHolder: () => ({ allFighters: { 1: { id: 1 }, 2: { id: 2 } } }),
        RecordKill: fighterId => creditedKills.push(fighterId),
    });
    mockModule(modulePaths[2], {
        GetArena: () => arena,
        RecordDeath(fighterId, killerId, turn) {
            summaries.push({ fighterId, killerId, turn });
            return true;
        },
        RecordEvent(event) {
            recordedEvents.push(event);
        },
    });
    mockModule(modulePaths[3], {});
    mockModule(modulePaths[4], {
        GetEventText: (event, _locale, mode) => `${event.id}:${mode}`,
    });
    mockModule(modulePaths[5], {
        ValidateEvent(event) {
            if (event.targets === undefined) {
                event.targets = [];
            }
            return event;
        },
    });

    const gameEnginePath = require.resolve('../source/combat/gameEngine.js');
    const originalGameEngine = require.cache[gameEnginePath];
    delete require.cache[gameEnginePath];

    try {
        const gameEngine = require('../source/combat/gameEngine.js');
        const resolve = async (id, extra = {}) => {
            const event = { id, timing: 'during', targets: [2], consequences: [], ...extra };
            const output = {
                async log(text, { channelLevel = 'detail' } = {}) {
                    loggedMessages.push({ level: channelLevel, text });
                },
            };
            await gameEngine.ResolveEventStack([event], [1, 2], 0, output);
        };

        await resolve('sendDamage', { isMissed: true });
        await resolve('sendDamage', { isMissed: false });
        await resolve('outOfCombat', { author: 1 });

        assert.deepEqual(loggedMessages, [
            { level: 'detail', text: 'sendDamage:detailed' },
            { level: 'detail', text: 'sendDamage:detailed' },
            { level: 'important', text: 'sendDamage:short' },
            { level: 'detail', text: 'outOfCombat:detailed' },
            { level: 'important', text: 'outOfCombat:short' },
        ]);
        assert.deepEqual(summaries, [
            { fighterId: 2, killerId: 1, turn: 4 },
        ]);
        assert.deepEqual(creditedKills, [1]);
        assert.equal(recordedEvents.length, 3);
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
