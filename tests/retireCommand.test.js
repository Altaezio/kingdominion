const assert = require('node:assert/strict');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const retireCommand = require('../commands/kingdominion/retire.js');

async function executeRetire({ fighters }) {
    const retiredFighterIds = [];
    const moduleMocks = new Map([
        [require.resolve('../source/fighters/userHandler.js'), {
            GetLocalUserByDiscordUser: () => ({ id: 8 }),
        }],
        [require.resolve('../source/fighters/barracks.js'), {
            GetFightersForUser: userId => {
                assert.equal(userId, 8);
                return fighters;
            },
            RetireFighter: fighterId => {
                retiredFighterIds.push(fighterId);
            },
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

    const replies = [];
    try {
        await retireCommand.execute({
            locale: 'en-US',
            user: { id: 'discord-user' },
            options: { getString: () => '  Alice  ' },
            async reply(payload) {
                replies.push(payload);
            },
        });
        return { replies, retiredFighterIds };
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

test('retire requires an autocomplete fighter name', () => {
    const command = retireCommand.data.toJSON();
    assert.equal(command.name, 'retire');
    assert.equal(command.options[0].name, 'name');
    assert.equal(command.options[0].required, true);
    assert.equal(command.options[0].autocomplete, true);
});

test('retire privately retires the matching fighter owned by the interacting user', async () => {
    const { replies, retiredFighterIds } = await executeRetire({
        fighters: [{ id: 4, name: 'Alice', icon: '🐉' }],
    });

    assert.deepEqual(retiredFighterIds, [4]);
    assert.equal(replies[0].flags, MessageFlags.Ephemeral);
    assert.match(replies[0].content, /\*\*Alice\*\* has been retired/);
});

test('retire privately reports when the interacting user has no matching fighter', async () => {
    const { replies, retiredFighterIds } = await executeRetire({ fighters: [] });

    assert.deepEqual(retiredFighterIds, []);
    assert.equal(replies[0].flags, MessageFlags.Ephemeral);
    assert.match(replies[0].content, /do not have an active fighter named \*\*Alice\*\*/);
});
