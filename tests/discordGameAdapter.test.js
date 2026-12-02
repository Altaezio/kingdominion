const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const arenaManager = require('../source/combat/arenaManager.js');
const discordGameAdapter = require('../source/discord/discordGameAdapter.js');
const gameEngine = require('../source/combat/gameEngine.js');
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
        const importantChannel = { async send(message) {
            sentMessages.push({ channel: 'important', ...message });
        } };
        const role = { id: 'kingdominion-role', name: 'Kingdominion' };
        const summaryChannel = {
            guild: {
                roles: {
                    cache: {
                        find(predicate) {
                            return predicate(role) ? role : undefined;
                        },
                    },
                },
            },
            async send(message) {
                sentMessages.push({ channel: 'summary', ...message });
            },
        };
        const output = discordGameAdapter.CreateOutput({
            detail: channel,
            important: importantChannel,
            summary: summaryChannel,
        }, 'en');

        await output.log({ key: 'combatStart', values: { seed: 'test-seed' } }, { useConsole: false });
        await output.log({ key: 'beginningOfTurn' }, { sendToChannel: false });
        await output.log('A detail event', { channelLevel: 'detail', useConsole: false });
        await output.log('An important event', { channelLevel: 'important', useConsole: false });
        await output.log('A report', {
            channelLevel: 'summary',
            mentionKingdominion: true,
            useConsole: false,
        });
        arenaManager.AppendSummaryEntry({ fighterId: 2, killerId: 1 }, 3);

        assert.deepEqual(sentMessages, [
            { content: 'Let the games begin! Seed: test-seed' },
            { content: 'A detail event' },
            { channel: 'important', content: 'An important event' },
            {
                channel: 'summary',
                content: '<@&kingdominion-role>\nA report',
                allowedMentions: { roles: ['kingdominion-role'] },
            },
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

test('Discord output localizes French messages, sends ephemeral logs, and reports errors to the fallback', async t => {
    const originalAppendLogEntry = arenaManager.AppendLogEntry;
    const logEntries = [];
    t.after(() => {
        arenaManager.AppendLogEntry = originalAppendLogEntry;
    });
    arenaManager.AppendLogEntry = entry => logEntries.push(entry);

    const sentMessages = [];
    const detailChannel = {
        async send(message) {
            sentMessages.push({ channel: 'detail', message });
        },
    };
    const importantChannel = {
        async send(message) {
            sentMessages.push({ channel: 'important', message });
        },
    };
    const output = discordGameAdapter.CreateOutput({
        detail: detailChannel,
        important: importantChannel,
    }, 'fr-FR');

    await output.log({ fr: 'Combat commencé', en: 'Combat started' }, {
        channelLevel: 'important',
        ephemeral: true,
        useConsole: false,
    });
    await output.log('Only recorded', { sendToChannel: false, useConsole: false });
    await output.sendError({ content: 'Failure details' });

    assert.deepEqual(sentMessages, [
        {
            channel: 'important',
            message: { content: 'Combat commencé', flags: MessageFlags.Ephemeral },
        },
        { channel: 'detail', message: { content: 'Failure details' } },
    ]);
    assert.equal(logEntries.length, 2);
    assert.match(logEntries[0], /Combat commencé$/);
    assert.match(logEntries[1], /Only recorded$/);
});

test('Discord output rejects invalid messages, channel levels, and missing error fallbacks', async () => {
    const output = discordGameAdapter.CreateOutput(undefined, 'en-US');
    await assert.rejects(output.log(null), TypeError);
    await assert.rejects(output.log('message', { channelLevel: 'unknown' }), RangeError);
    await assert.rejects(output.sendError('failure'), /No combat log channel is available/);
});

test('buffered combat logs flush once per destination channel on close', async t => {
    const originalAppendLogEntry = arenaManager.AppendLogEntry;
    const appendedLogs = [];
    t.after(() => {
        arenaManager.AppendLogEntry = originalAppendLogEntry;
    });
    arenaManager.AppendLogEntry = entry => appendedLogs.push(entry);

    const sent = { detail: [], important: [] };
    const output = discordGameAdapter.CreateOutput({
        detail: { async send(message) {
            sent.detail.push(message);
        } },
        important: { async send(message) {
            sent.important.push(message);
        } },
    }, 'en-US');

    output.startLog();
    await output.log('Fighter acts', { channelLevel: 'detail', useConsole: false });
    await output.log('Damage dealt', { channelLevel: 'detail', useConsole: false });
    await output.log('Attack succeeded', { channelLevel: 'important', useConsole: false });
    await output.log('After-action map', { channelLevel: 'detail', useConsole: false });

    assert.deepEqual(sent, { detail: [], important: [] });
    assert.equal(appendedLogs.length, 4);

    await output.closeLog();

    assert.deepEqual(sent, {
        detail: [{ content: 'Fighter acts\nDamage dealt\nAfter-action map' }],
        important: [{ content: 'Attack succeeded' }],
    });

    const singleChannelMessages = [];
    const singleChannelOutput = discordGameAdapter.CreateOutput({
        async send(message) {
            singleChannelMessages.push(message);
        },
    }, 'en-US');
    singleChannelOutput.startLog();
    await singleChannelOutput.log('Detail line', { channelLevel: 'detail', useConsole: false });
    await singleChannelOutput.log('Important line', { channelLevel: 'important', useConsole: false });
    await singleChannelOutput.closeLog();
    assert.deepEqual(singleChannelMessages, [{ content: 'Detail line\nImportant line' }]);
});

test('sendError flushes any open combat log buffer before reporting the error', async t => {
    const originalAppendLogEntry = arenaManager.AppendLogEntry;
    t.after(() => {
        arenaManager.AppendLogEntry = originalAppendLogEntry;
    });
    arenaManager.AppendLogEntry = () => {
        /* empty */
    };

    const sentMessages = [];
    const channel = {
        async send(message) {
            sentMessages.push(message);
        },
    };
    const output = discordGameAdapter.CreateOutput(channel, 'en-US');

    output.startLog();
    await output.log('Partial fighter turn', { useConsole: false });
    await output.sendError('Combat failed');

    assert.deepEqual(sentMessages, [
        { content: 'Partial fighter turn' },
        'Combat failed',
    ]);
});

test('RunCombat routes configured channel levels and rejects unavailable configured channels', async t => {
    const original = {
        getSettings: guildData.getSettings,
        runCombat: gameEngine.RunCombat,
        appendLogEntry: arenaManager.AppendLogEntry,
    };
    t.after(() => {
        guildData.getSettings = original.getSettings;
        gameEngine.RunCombat = original.runCombat;
        arenaManager.AppendLogEntry = original.appendLogEntry;
    });

    const settings = {
        locale: 'fr-FR',
        detailedLogsChannelId: 'detail',
        importantLogsChannelId: 'important',
        reportChannelId: 'summary',
    };
    const sent = { detail: [], important: [], summary: [], fallback: [] };
    const createChannel = name => ({
        async send(message) {
            sent[name].push(message);
        },
    });
    const configuredChannels = new Map([
        ['detail', createChannel('detail')],
        ['important', createChannel('important')],
        ['summary', createChannel('summary')],
    ]);
    const invocationChannel = {
        async send(message) {
            sent.fallback.push(message);
        },
        client: { channels: { cache: configuredChannels } },
    };
    const appendedLogs = [];
    let engineArgs;
    guildData.getSettings = () => settings;
    arenaManager.AppendLogEntry = entry => appendedLogs.push(entry);
    gameEngine.RunCombat = (...args) => {
        engineArgs = args;
        return 'combat-result';
    };

    const options = { debug: true };
    assert.equal(discordGameAdapter.RunCombat(invocationChannel, 'seed', options), 'combat-result');
    assert.equal(engineArgs[1], 'seed');
    assert.strictEqual(engineArgs[2], options);
    await engineArgs[0].log({ fr: 'Détail', en: 'Detail' }, { channelLevel: 'detail', useConsole: false });
    await engineArgs[0].log({ fr: 'Important', en: 'Important' }, { channelLevel: 'important', useConsole: false });
    await engineArgs[0].log({ fr: 'Résumé', en: 'Summary' }, { channelLevel: 'summary', useConsole: false });

    assert.deepEqual(sent.detail, [{ content: 'Détail' }]);
    assert.deepEqual(sent.important, [{ content: 'Important' }]);
    assert.deepEqual(sent.summary, [{ content: 'Résumé' }]);
    assert.deepEqual(sent.fallback, []);
    assert.equal(appendedLogs.length, 3);

    settings.reportChannelId = 'missing';
    assert.throws(
        () => discordGameAdapter.RunCombat(invocationChannel, 'seed', options),
        /Configured reportChannelId channel 'missing' is unavailable/,
    );
});

test('RunCombat can route every test-combat message to one channel despite normal log settings', async t => {
    const original = {
        getSettings: guildData.getSettings,
        runCombat: gameEngine.RunCombat,
        appendLogEntry: arenaManager.AppendLogEntry,
    };
    t.after(() => {
        guildData.getSettings = original.getSettings;
        gameEngine.RunCombat = original.runCombat;
        arenaManager.AppendLogEntry = original.appendLogEntry;
    });

    const sent = { detail: [], important: [], summary: [], test: [] };
    const createChannel = name => ({
        async send(message) {
            sent[name].push(message);
        },
    });
    const channels = new Map([
        ['detail', createChannel('detail')],
        ['important', createChannel('important')],
        ['summary', createChannel('summary')],
    ]);
    const testChannel = {
        ...createChannel('test'),
        client: { channels: { cache: channels } },
    };
    guildData.getSettings = () => ({
        locale: 'en-US',
        detailedLogsChannelId: 'detail',
        importantLogsChannelId: 'important',
        reportChannelId: 'summary',
    });
    arenaManager.AppendLogEntry = () => {
        /* empty */
    };
    let output;
    gameEngine.RunCombat = receivedOutput => {
        output = receivedOutput;
    };

    discordGameAdapter.RunCombat(testChannel, 'seed', {}, { forceSingleChannel: true });
    await output.log('A detail message', { channelLevel: 'detail', useConsole: false });
    await output.log('An important message', { channelLevel: 'important', useConsole: false });
    await output.log('A report', { channelLevel: 'summary', useConsole: false });
    await output.sendError('A combat error');

    assert.deepEqual(sent, {
        detail: [],
        important: [],
        summary: [],
        test: [
            { content: 'A detail message' },
            { content: 'An important message' },
            { content: 'A report' },
            'A combat error',
        ],
    });
});
