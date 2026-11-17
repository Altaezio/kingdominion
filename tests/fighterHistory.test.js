const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const fighterHistoryCommand = require('../commands/kingdominion/fighter-history.js');
const barracks = require('../source/fighters/barracks.js');
const guildData = require('../source/persistence/guildData.js');
const userHandler = require('../source/fighters/userHandler.js');

async function withGuildData(t, callback) {
    const guildId = `906${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        barracks.LoadAllFighters();
        const fighterHolder = barracks.GetFighterHolder();
        fighterHolder.allFighters = {};
        fighterHolder.nextId = 0;
        await callback(fighterHolder);
    });
}

function createInteraction(name) {
    const replies = [];
    return {
        replies,
        interaction: {
            locale: 'en-US',
            options: {
                getString: () => name,
            },
            async reply(payload) {
                replies.push(payload);
            },
        },
    };
}

test('fighter-history requires a name and enables autocomplete', () => {
    const command = fighterHistoryCommand.data.toJSON();
    assert.equal(command.name, 'fighter-history');
    assert.equal(command.options[0].name, 'name');
    assert.equal(command.options[0].required, true);
    assert.equal(command.options[0].autocomplete, true);
});

test('fighter-history privately reports missing, current-only, and previous identities', async t => {
    await withGuildData(t, async fighterHolder => {
        fighterHolder.allFighters = {
            '0': { id: 0, name: 'Current', icon: '🦁' },
            '1': {
                id: 1,
                name: 'Latest',
                icon: '🦊',
                identityHistory: [
                    { name: 'Older @everyone', icon: '🐉', changedAt: '2024-01-01T00:00:00.000Z' },
                    { name: 'Newer', icon: '🐻', changedAt: '2024-02-01T00:00:00.000Z' },
                ],
            },
        };

        const missing = createInteraction(' Missing ');
        await fighterHistoryCommand.execute(missing.interaction);
        assert.match(missing.replies[0].content, /Missing/);
        assert.equal(missing.replies[0].flags, MessageFlags.Ephemeral);

        const current = createInteraction('Current');
        await fighterHistoryCommand.execute(current.interaction);
        assert.match(current.replies[0].content, /Current identity: 🦁 \*\*Current\*\*/);
        assert.match(current.replies[0].content, /No name or icon changes have been recorded/);
        assert.deepEqual(current.replies[0].allowedMentions, { parse: [] });
        assert.equal(current.replies[0].flags, MessageFlags.Ephemeral);

        const history = createInteraction('Latest');
        await fighterHistoryCommand.execute(history.interaction);
        const content = history.replies[0].content;
        assert.ok(content.indexOf('🐻 **Newer**') < content.indexOf('🐉 **Older @everyone**'));
        assert.match(content, /Current identity: 🦊 \*\*Latest\*\*/);
        assert.deepEqual(history.replies[0].allowedMentions, { parse: [] });
        assert.equal(history.replies[0].flags, MessageFlags.Ephemeral);
    });
});

test('fighter-history omits older entries when the reply approaches Discord’s content limit', async t => {
    await withGuildData(t, async fighterHolder => {
        const identityHistory = Array.from({ length: 30 }, (_, index) => ({
            name: `Historical identity ${String(index).padStart(2, '0')} ${'x'.repeat(140)}`,
            icon: '🐉',
            changedAt: '2024-01-01T00:00:00.000Z',
        }));
        fighterHolder.allFighters = {
            '0': { id: 0, name: 'Current', icon: '🦁', identityHistory },
        };

        const { interaction, replies } = createInteraction('Current');
        await fighterHistoryCommand.execute(interaction);

        assert.ok(replies[0].content.length <= 2000);
        assert.ok(replies[0].content.includes(identityHistory.at(-1).name));
        assert.ok(!replies[0].content.includes(identityHistory[0].name));
        assert.match(replies[0].content, /and \d+ earlier change/);
    });
});

test('fighter-history autocomplete prioritizes the current user and returns at most 25 matches', async t => {
    await withGuildData(t, async fighterHolder => {
        fighterHolder.allFighters = Object.fromEntries(
            Array.from({ length: 30 }, (_, index) => [
                String(index),
                { id: index, name: `Alpha ${index}`, icon: '🐉', userLocalId: index === 29 ? 42 : 7 },
            ])
        );
        fs.writeFileSync(
            guildData.getFilePath('users.json'),
            JSON.stringify({ users: { 'history-user': { id: 42 } }, nextUserNumber: 43 })
        );

        let choices;
        await fighterHistoryCommand.autocomplete({
            user: { id: 'history-user' },
            options: { getFocused: () => 'ALPHA' },
            async respond(result) {
                choices = result;
            },
        });

        assert.equal(choices.length, 25);
        assert.deepEqual(choices[0], { name: '🐉 Alpha 29', value: 'Alpha 29' });
        assert.ok(choices.every(choice => choice.value.toLocaleLowerCase().includes('alpha')));
    });
});
