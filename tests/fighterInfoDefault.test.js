const assert = require('node:assert/strict');
const test = require('node:test');

async function executeFighterInfo({ arena, inCombat }) {
    const modulePaths = [
        require.resolve('../source/fighters/barracks.js'),
        require.resolve('../source/combat/arenaManager.js'),
        require.resolve('../source/fighters/userHandler.js'),
        require.resolve('../source/modifiers/modifierManager.js'),
        require.resolve('../source/modifiers/modifierLocalizations.js'),
    ];
    const originalModules = new Map(modulePaths.map(modulePath => [modulePath, require.cache[modulePath]]));
    const fighter = {
        id: 1,
        name: 'Alice',
        icon: '🐉',
        userLocalId: 23,
        baseModifierIds: [],
        baseModifierData: {},
    };

    function mockModule(modulePath, exports) {
        require.cache[modulePath] = {
            id: modulePath,
            filename: modulePath,
            loaded: true,
            exports,
        };
    }

    mockModule(modulePaths[0], { GetFighterByName: () => fighter });
    mockModule(modulePaths[1], { GetArena: () => arena });
    mockModule(modulePaths[2], {
        GetLocalUserByLocalId: () => ({ name: 'Fighter owner' }),
    });
    mockModule(modulePaths[3], { GetModifiers: () => ({}) });
    mockModule(modulePaths[4], {});

    const commandPath = require.resolve('../commands/kingdominion/fighter-info.js');
    const originalCommand = require.cache[commandPath];
    delete require.cache[commandPath];

    try {
        const command = require('../commands/kingdominion/fighter-info.js');
        let reply;
        await command.execute({
            locale: 'en-US',
            options: {
                getString: () => 'Alice',
                getBoolean: () => inCombat,
            },
            async deferReply() {
                /* empty */
            },
            async editReply(payload) {
                reply = payload.content;
            },
        });
        return reply;
    }
    finally {
        if (originalCommand) {
            require.cache[commandPath] = originalCommand;
        }
        else {
            delete require.cache[commandPath];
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
}

test('/fighter-info defaults to current combat information only while a combat is in progress', async () => {
    const baseArena = { state: 'initialisation', fighterData: {} };
    const activeArena = {
        state: 'battling',
        fighterData: {
            1: { modifierIds: [], modifierData: {}, isOutOfCombat: false },
        },
    };
    const finishedArena = { state: 'finished', fighterData: {} };

    assert.match(await executeFighterInfo({ arena: baseArena, inCombat: null }), /base modifier/i);
    assert.match(await executeFighterInfo({ arena: activeArena, inCombat: null }), /currently has \*\*0\*\* modifier/i);
    assert.match(await executeFighterInfo({ arena: finishedArena, inCombat: null }), /base modifier/i);
});

test('/fighter-info explicit in-combat option overrides the running-combat default', async () => {
    const activeArena = {
        state: 'battling',
        fighterData: {
            1: { modifierIds: [], modifierData: {}, isOutOfCombat: false },
        },
    };

    assert.match(await executeFighterInfo({ arena: activeArena, inCombat: false }), /base modifier/i);
});
