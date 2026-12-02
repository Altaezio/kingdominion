const assert = require('node:assert/strict');
const test = require('node:test');
const pauseCommand = require('../commands/kingdominion/pause.js');
const arenaManager = require('../source/combat/arenaManager.js');
const discordGameAdapter = require('../source/discord/discordGameAdapter.js');
const guildData = require('../source/persistence/guildData.js');

test('/pause toggles by default and resumes combat using the configured channel', async t => {
    const original = {
        getArena: arenaManager.GetArena,
        saveArena: arenaManager.SaveArena,
        getSettings: guildData.getSettings,
        runCombat: discordGameAdapter.RunCombat,
    };
    t.after(() => {
        arenaManager.GetArena = original.getArena;
        arenaManager.SaveArena = original.saveArena;
        guildData.getSettings = original.getSettings;
        discordGameAdapter.RunCombat = original.runCombat;
    });

    const arena = { paused: false };
    const saves = [];
    const runs = [];
    const replies = [];
    const channel = { id: 'configured-channel' };
    arenaManager.GetArena = () => arena;
    arenaManager.SaveArena = name => saves.push(name);
    guildData.getSettings = () => ({ testChannelId: channel.id });
    discordGameAdapter.RunCombat = (...args) => runs.push(args);

    const interaction = toggle => ({
        options: { getBoolean: () => toggle },
        client: { channels: { cache: new Map([[channel.id, channel]]) } },
        channelId: 'command-channel',
        async deferReply() {
            /* empty */
        },
        async editReply(payload) {
            replies.push(payload);
        },
    });

    await pauseCommand.execute(interaction(null));
    assert.equal(arena.paused, true);
    assert.deepEqual(replies[0], { content: 'Combat paused' });
    assert.deepEqual(saves, ['currentArena']);
    assert.equal(runs.length, 0);

    await pauseCommand.execute(interaction(false));
    assert.equal(arena.paused, false);
    assert.deepEqual(replies[1], { content: 'Combat resumed' });
    assert.deepEqual(saves, ['currentArena', 'currentArena']);
    assert.deepEqual(runs, [[channel]]);
});

test('/pause command accepts an optional boolean toggle', () => {
    const command = pauseCommand.data.toJSON();
    assert.equal(command.name, 'pause');
    assert.equal(command.options[0].name, 'toggle');
    assert.equal(command.options[0].required, false);
});
