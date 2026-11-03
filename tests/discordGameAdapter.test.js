const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const arenaManager = require('../source/combat/arenaManager.js');
const discordGameAdapter = require('../source/discord/discordGameAdapter.js');
const guildData = require('../source/persistence/guildData.js');

test('Discord output localizes, records, and routes logs by channel', async t => {
    const guildId = `902${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    const sentMessages = [];
    const channel = {
        async send(message) {
            sentMessages.push(message);
        },
    };
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        arenaManager.ResetArena();
        const importantChannel = { async send(message) { sentMessages.push({ channel: 'important', ...message }); } };
        const summaryChannel = { async send(message) { sentMessages.push({ channel: 'summary', ...message }); } };
        const output = discordGameAdapter.CreateOutput({
            detail: channel,
            important: importantChannel,
            summary: summaryChannel,
        }, 'en');

        await output.log({ key: 'combatStart', values: { seed: 'test-seed' } }, { useConsole: false });
        await output.log({ key: 'beginningOfTurn' }, { sendToChannel: false });
        await output.log('A detail event', { channelLevel: 'detail', useConsole: false });
        await output.log('An important event', { channelLevel: 'important', useConsole: false });
        await output.log('A report', { channelLevel: 'summary', useConsole: false });
        arenaManager.AppendSummaryEntry({ fighterId: 2, killerId: 1 }, 3);

        assert.deepEqual(sentMessages, [
            { content: 'Let the games begin! Seed: test-seed' },
            { content: 'A detail event' },
            { channel: 'important', content: 'An important event' },
            { channel: 'summary', content: 'A report' },
        ]);
        assert.deepEqual(arenaManager.GetArena().log.map(entry => entry.replace(/^\[[^\]]+\]: /, '')), [
            'Let the games begin! Seed: test-seed',
            'Beginning of turn',
            'A detail event',
            'An important event',
            'A report',
        ]);
        assert.ok(arenaManager.GetArena().log.every(entry => /^\[[^\]]+\]: /.test(entry)));
        assert.deepEqual(arenaManager.GetArena().summaryLog, [{ fighterId: 2, killerId: 1, turn: 3 }]);
    });
});
