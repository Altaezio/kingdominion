const assert = require('node:assert/strict');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const fighterListCommand = require('../commands/kingdominion/fighter-list.js');

async function executeFighterList({ fighters, users, locale = 'en-US' }) {
    const moduleMocks = new Map([
        [require.resolve('../source/fighters/userHandler.js'), {
            GetLocalUserByLocalId: userLocalId => users[userLocalId],
        }],
        [require.resolve('../source/fighters/barracks.js'), {
            GetFighterHolder: () => ({ allFighters: fighters }),
            GetFighterById: id => fighters[id],
        }],
        [require.resolve('../source/modifiers/modifierManager.js'), {
            GetModifiers: () => ({}),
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

    let deferredPayload;
    let replyPayload;
    try {
        await fighterListCommand.execute({
            locale,
            async deferReply(payload) {
                deferredPayload = payload;
            },
            async editReply(payload) {
                replyPayload = payload;
            },
        });
        return { deferredPayload, replyPayload };
    }
    finally {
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

test('fighter-list has no command options', () => {
    const command = fighterListCommand.data.toJSON();
    assert.equal(command.name, 'fighter-list');
    assert.deepEqual(command.options ?? [], []);
});

test('fighter-list privately lists active and retired fighters while skipping missing records', async () => {
    const result = await executeFighterList({
        fighters: {
            '0': { id: 0, name: 'Active fighter', icon: '🐉', userLocalId: 1 },
            '1': { id: 1, name: 'Retired fighter', icon: '🦊', userLocalId: 2, isRetired: true },
            '2': null,
            '3': { id: 3, name: 'Owner missing', icon: '🐻', userLocalId: 99 },
        },
        users: {
            1: { name: 'Alice' },
            2: { name: 'Bob' },
        },
    });

    assert.equal(result.deferredPayload.flags, MessageFlags.Ephemeral);
    assert.match(result.replyPayload.content, /^List of all fighters:/);
    assert.match(result.replyPayload.content, /🐉 Name: \*\*Active fighter\*\*, Player: \*\*Alice\*\*/);
    assert.match(result.replyPayload.content, /🦊 Name: \*\*Retired fighter\*\*, Player: \*\*Bob\*\* \(retired\)/);
    assert.doesNotMatch(result.replyPayload.content, /Owner missing/);
    assert.doesNotMatch(result.replyPayload.content, /null/);
});

test('fighter-list returns a localized header when there are no fighters', async () => {
    const result = await executeFighterList({
        fighters: {},
        users: {},
        locale: 'fr-FR',
    });

    assert.equal(result.deferredPayload.flags, MessageFlags.Ephemeral);
    assert.equal(result.replyPayload.content, 'Liste de tous les combattants :');
});
