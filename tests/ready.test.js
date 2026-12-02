const assert = require('node:assert/strict');
const test = require('node:test');
const gameScheduler = require('../source/scheduling/gameScheduler.js');
const guildData = require('../source/persistence/guildData.js');
const readyEvent = require('../events/ready.js');

test('ready event schedules automated seasons only for enabled guilds', t => {
    const originals = {
        run: guildData.run,
        getSettings: guildData.getSettings,
        schedule: gameScheduler.ScheduleAutomatedSeason,
        log: console.log,
        error: console.error,
    };
    const settingsByGuild = new Map([
        ['123', { automatedSeasonEnabled: true, automatedSeasonErrorChannelId: 'errors' }],
        ['456', { automatedSeasonEnabled: false }],
    ]);
    const scheduled = [];
    const errors = [];
    let currentGuildId;
    t.after(() => {
        guildData.run = originals.run;
        guildData.getSettings = originals.getSettings;
        gameScheduler.ScheduleAutomatedSeason = originals.schedule;
        console.log = originals.log;
        console.error = originals.error;
    });

    guildData.run = (guildId, callback) => {
        currentGuildId = guildId;
        return callback();
    };
    guildData.getSettings = () => {
        if (!settingsByGuild.has(currentGuildId)) {
            throw new Error('test settings failure');
        }
        return settingsByGuild.get(currentGuildId);
    };
    gameScheduler.ScheduleAutomatedSeason = (...args) => scheduled.push(args);
    console.log = () => {
        /* empty */
    };
    console.error = (...args) => errors.push(args);

    const client = {
        user: { tag: 'test-bot' },
        guilds: {
            cache: new Map([
                ['123', { id: '123' }],
                ['456', { id: '456' }],
                ['789', { id: '789' }],
            ]),
        },
    };
    readyEvent.execute(client);

    assert.deepEqual(scheduled, [[
        client,
        '123',
        { automatedSeasonEnabled: true, automatedSeasonErrorChannelId: 'errors' },
    ]]);
    assert.equal(errors.length, 1);
    assert.match(errors[0][0], /Unable to schedule automated season for guild 789/);
});
