const assert = require('node:assert/strict');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const testCombatCommand = require('../commands/kingdominion/test-combat.js');
const discordGameAdapter = require('../source/discord/discordGameAdapter.js');
const guildData = require('../source/persistence/guildData.js');

test('/test-combat starts a zero-delay debug fight without persisting fighter stats', async t => {
    const original = {
        getSettings: guildData.getSettings,
        runCombat: discordGameAdapter.RunCombat,
    };
    t.after(() => {
        guildData.getSettings = original.getSettings;
        discordGameAdapter.RunCombat = original.runCombat;
    });

    const channel = { id: 'test-channel' };
    let combatArgs;
    let reply;
    guildData.getSettings = () => ({ testChannelId: channel.id });
    discordGameAdapter.RunCombat = (...args) => {
        combatArgs = args;
    };

    await testCombatCommand.execute({
        locale: 'en-US',
        channelId: 'command-channel',
        client: { channels: { cache: new Map([[channel.id, channel]]) } },
        options: { getString: () => 'repeatable-seed' },
        async reply(payload) { reply = payload; },
    });

    assert.deepEqual(reply, {
        content: 'Starting one combat',
        flags: MessageFlags.Ephemeral,
    });
    assert.deepEqual(combatArgs, [
        channel,
        'repeatable-seed',
        {
            persistFighterStats: false,
            turnDelaySeconds: 0,
            actionDelaySeconds: 0,
            debug: true,
        },
        { forceSingleChannel: true },
    ]);
});

test('/test-combat has an optional bounded seed option', () => {
    const command = testCombatCommand.data.toJSON();
    assert.equal(command.name, 'test-combat');
    assert.equal(command.options[0].name, 'seed');
    assert.equal(command.options[0].required, false);
    assert.equal(command.options[0].min_length, 1);
    assert.equal(command.options[0].max_length, 100);
});
