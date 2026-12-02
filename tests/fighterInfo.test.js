const assert = require('node:assert/strict');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const fighterInfoCommand = require('../commands/kingdominion/fighter-info.js');

async function executeFighterInfo({
    fighter = {
        id: 1,
        name: 'Alice',
        icon: '🐉',
        userLocalId: 23,
        baseModifierIds: [],
        baseModifierData: {},
    },
    arena = null,
    user = { name: 'Fighter owner' },
    modifiers = {},
    inCombat = null,
} = {}) {
    const moduleMocks = new Map([
        [require.resolve('../source/fighters/barracks.js'), { GetFighterByName: () => fighter }],
        [require.resolve('../source/combat/arenaManager.js'), { GetArena: () => arena }],
        [require.resolve('../source/fighters/userHandler.js'), { GetLocalUserByLocalId: () => user }],
        [require.resolve('../source/modifiers/modifierManager.js'), { GetModifiers: () => modifiers }],
        [require.resolve('../source/modifiers/modifierLocalizations.js'), {
            GetName: id => `Name:${id}`,
            GetDescription: id => `Description:${id}`,
        }],
    ]);
    const originalModules = new Map(
        [...moduleMocks.keys()].map(modulePath => [modulePath, require.cache[modulePath]]),
    );
    for (const [modulePath, exports] of moduleMocks) {
        require.cache[modulePath] = {
            id: modulePath,
            filename: modulePath,
            loaded: true,
            exports,
        };
    }

    const originalConsoleError = console.error;
    const errors = [];
    console.error = (...args) => errors.push(args);
    let deferredPayload;
    let replyPayload;
    try {
        await fighterInfoCommand.execute({
            locale: 'en-US',
            options: {
                getString: () => 'Alice',
                getBoolean: () => inCombat,
            },
            async deferReply(payload) {
                deferredPayload = payload;
            },
            async editReply(payload) {
                replyPayload = payload;
            },
        });
        return { deferredPayload, replyPayload, errors };
    }
    finally {
        console.error = originalConsoleError;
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

test('fighter-info requires an autocomplete fighter name and supports the in-combat override', () => {
    const command = fighterInfoCommand.data.toJSON();
    assert.equal(command.name, 'fighter-info');
    assert.deepEqual(
        command.options.map(({ name, required, autocomplete, type }) => ({
            name,
            required: required ?? false,
            autocomplete: autocomplete ?? false,
            type,
        })),
        [
            { name: 'name', required: true, autocomplete: true, type: 3 },
            { name: 'in-combat', required: false, autocomplete: false, type: 5 },
        ],
    );
    assert.equal(command.options[0].min_length, 3);
});

test('fighter-info privately defers and reports unavailable fighter or combat data', async () => {
    const cases = [
        {
            options: { fighter: null },
            expected: /No fighter found with name 'Alice'/,
            errorCount: 0,
        },
        {
            options: { inCombat: true },
            expected: /No arena is currently loaded/,
            errorCount: 1,
        },
        {
            options: { arena: { fighterData: {} }, inCombat: true },
            expected: /No combat data is available for Alice/,
            errorCount: 1,
        },
        {
            options: { user: null, inCombat: false },
            expected: /No user found with ID '23'/,
            errorCount: 0,
        },
        {
            options: { modifiers: null, inCombat: false },
            expected: /No modifier loaded/,
            errorCount: 0,
        },
    ];

    for (const { options, expected, errorCount } of cases) {
        const result = await executeFighterInfo(options);
        assert.equal(result.deferredPayload.flags, MessageFlags.Ephemeral);
        assert.match(result.replyPayload.content, expected);
        assert.equal(result.errors.length, errorCount);
    }
});

test('fighter-info shows base modifier descriptions, data, and default statistics', async () => {
    const result = await executeFighterInfo({
        fighter: {
            id: 1,
            name: 'Alice',
            icon: '🐉',
            userLocalId: 23,
            baseModifierIds: ['health', 'dodge'],
            baseModifierData: { health: { currentHealth: 7 }, dodge: {} },
        },
        modifiers: {
            health: { id: 'health', type: 'passive' },
            dodge: { id: 'dodge', type: 'passive' },
        },
        inCombat: false,
    });

    const lines = result.replyPayload.content.split('\n');
    assert.ok(lines.includes('Wins : **0**'));
    assert.ok(lines.includes('Losses : **0**'));
    assert.ok(lines.includes('Kills : **0**'));
    assert.match(result.replyPayload.content, /\*\*2\*\* base modifier/);
    assert.match(result.replyPayload.content, /Name:health.*Description:health/);
    assert.match(result.replyPayload.content, /currentHealth: \*\*7\*\*/);
    const dodgeLine = lines.find(line => line.includes('Name:dodge'));
    assert.match(dodgeLine, /Description:dodge/);
    assert.doesNotMatch(dodgeLine, /__Data__/);
});

test('fighter-info shows current combat modifiers and out-of-combat status when explicitly requested', async () => {
    const result = await executeFighterInfo({
        fighter: {
            id: 1,
            name: 'Alice',
            icon: '🐉',
            userLocalId: 23,
            baseModifierIds: ['health'],
            baseModifierData: { health: { currentHealth: 7 } },
        },
        arena: {
            fighterData: {
                1: {
                    modifierIds: ['combatShield'],
                    modifierData: { combatShield: { charges: 2 } },
                    isOutOfCombat: true,
                },
            },
        },
        modifiers: { combatShield: { id: 'combatShield', type: 'passive' } },
        inCombat: true,
    });

    assert.match(result.replyPayload.content, /Fighter is currently out of combat/);
    assert.match(result.replyPayload.content, /currently has \*\*1\*\* modifier/);
    assert.match(result.replyPayload.content, /Name:combatShield.*Description:combatShield/);
    assert.match(result.replyPayload.content, /charges: \*\*2\*\*/);
    assert.doesNotMatch(result.replyPayload.content, /Name:health/);
});
