const assert = require('node:assert/strict');
const test = require('node:test');

test('available action commands take priority over movement instructions', async () => {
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
        fighterData: {
            1: { isOutOfCombat: false, modifierIds: ['action', 'move'] },
        },
    };
    let actionAvailable = true;
    let instructionAvailable = true;
    let movementAvailable = true;
    let moveCommandCalls = 0;
    let resolvedAction;
    const outputCalls = [];
    const actionModifier = {
        id: 'action',
        type: 'action',
        GatherWantedInfo() {
            /* empty */
        },
        GatherInfo() {
            /* empty */
        },
        GetCommand() {
            return actionAvailable
                ? { type: 'actionCommand', weight: 1, resultingEvent: { id: 'actionResult' } }
                : instructionAvailable
                    ? { type: 'instruction', id: 'moveTowardsClosest', weight: 1 }
                    : undefined;
        },
    };
    const moveModifier = {
        id: 'move',
        type: 'move',
        GatherWantedInfo() {
            /* empty */
        },
        GatherInfo() {
            /* empty */
        },
        ProcessEvent() {
            /* empty */
        },
        GetCommand() {
            moveCommandCalls++;
            return movementAvailable
                ? { type: 'moveCommand', weight: -1, resultingEvent: { id: 'moveResult' } }
                : undefined;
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

    mockModule(modulePaths[0], { getSettings: () => ({ locale: 'en' }) });
    mockModule(modulePaths[1], {
        GetFighterHolder: () => ({ allFighters: { 1: { id: 1 } } }),
        GetFighterFullNameById: () => 'Fighter',
        GetFighterFullName: () => 'Fighter',
    });
    mockModule(modulePaths[2], {
        GetArena: () => arena,
        Random: () => 0,
        GetMapVisualisation: () => 'map',
    });
    mockModule(modulePaths[3], {
        GetModifier(id) {
            return id === 'action' ? actionModifier : moveModifier;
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
        gameEngine.ResolveEventStack = async eventStack => {
            const resultingEvent = eventStack.find(event =>
                event.id === 'actionResult' || event.id === 'moveResult',
            );
            if (resultingEvent) {
                resolvedAction = resultingEvent.id;
            }
            eventStack.length = 0;
        };
        const output = {
            startLog() {
                outputCalls.push('start');
            },
            async closeLog() {
                outputCalls.push('close');
            },
            async log(message) {
                outputCalls.push(message?.key ?? message);
            },
        };
        const createTurn = () => ({
            number: 1,
            turnOrder: ['1'],
            currentTurnTakerInd: 0,
            fightersOnMapIds: ['1'],
        });

        await gameEngine.NewTurn(createTurn(), output, { actionDelaySeconds: 0 });
        assert.equal(resolvedAction, 'actionResult');
        assert.equal(moveCommandCalls, 0);
        assert.ok(outputCalls.indexOf('start') < outputCalls.indexOf('action'));
        assert.ok(outputCalls.indexOf('action') < outputCalls.indexOf('afterAction'));
        assert.ok(outputCalls.indexOf('afterAction') < outputCalls.indexOf('close'));

        actionAvailable = false;
        resolvedAction = undefined;
        await gameEngine.NewTurn(createTurn(), output, { actionDelaySeconds: 0 });
        assert.equal(resolvedAction, 'moveResult');
        assert.equal(moveCommandCalls, 1);

        instructionAvailable = false;
        resolvedAction = undefined;
        await gameEngine.NewTurn(createTurn(), output, { actionDelaySeconds: 0 });
        assert.equal(resolvedAction, undefined);
        assert.equal(moveCommandCalls, 1);

        instructionAvailable = true;
        movementAvailable = false;
        await gameEngine.NewTurn(createTurn(), output, { actionDelaySeconds: 0 });
        assert.equal(resolvedAction, undefined);
        assert.equal(moveCommandCalls, 2);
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
