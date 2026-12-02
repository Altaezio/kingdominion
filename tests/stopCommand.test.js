const assert = require('node:assert/strict');
const test = require('node:test');
const stopCommand = require('../commands/kingdominion/stop.js');
const arenaManager = require('../source/combat/arenaManager.js');
const guildData = require('../source/persistence/guildData.js');
const schedule = require('node-schedule');

test('/stop archives the current arena and resets it', async t => {
    const original = {
        getArena: arenaManager.GetArena,
        setState: arenaManager.SetState,
        saveArena: arenaManager.SaveArena,
        resetArena: arenaManager.ResetArena,
    };
    t.after(() => {
        arenaManager.GetArena = original.getArena;
        arenaManager.SetState = original.setState;
        arenaManager.SaveArena = original.saveArena;
        arenaManager.ResetArena = original.resetArena;
    });

    const actions = [];
    arenaManager.GetArena = () => ({ state: 'battling' });
    arenaManager.SetState = state => actions.push(['state', state]);
    arenaManager.SaveArena = name => actions.push(['save', name]);
    arenaManager.ResetArena = () => actions.push(['reset']);

    let deferred = false;
    let reply;
    await stopCommand.execute({
        options: { getBoolean: () => false },
        async deferReply() {
            deferred = true;
        },
        async editReply(payload) {
            reply = payload;
        },
    });

    assert.equal(deferred, true);
    assert.deepEqual(actions[0], ['state', 'finished']);
    assert.match(actions[1][1], /^\d{2}-\d{2}-\d{4}_currentArena$/);
    assert.deepEqual(actions[2], ['reset']);
    assert.deepEqual(reply, { content: 'Combat stopped' });
});

test('/stop-all reports successful and unsuccessful schedule cancellation', async t => {
    const original = {
        getArena: arenaManager.GetArena,
        getGuildId: guildData.getGuildId,
        saveArena: arenaManager.SaveArena,
        cancelJob: schedule.cancelJob,
        consoleError: console.error,
    };
    t.after(() => {
        arenaManager.GetArena = original.getArena;
        guildData.getGuildId = original.getGuildId;
        arenaManager.SaveArena = original.saveArena;
        schedule.cancelJob = original.cancelJob;
        console.error = original.consoleError;
    });

    const canceledJobs = [];
    const savedArenas = [];
    const replies = [];
    let cancellationResult = true;
    arenaManager.GetArena = () => ({ state: 'battling' });
    guildData.getGuildId = () => 'guild-123';
    arenaManager.SaveArena = name => savedArenas.push(name);
    schedule.cancelJob = name => {
        canceledJobs.push(name);
        return cancellationResult;
    };
    console.error = () => {
        /* empty */
    };

    const interaction = {
        options: { getBoolean: () => true },
        async deferReply() {
            /* empty */
        },
        async editReply(payload) {
            replies.push(payload);
        },
    };

    await stopCommand.execute(interaction);
    cancellationResult = false;
    await stopCommand.execute(interaction);

    assert.deepEqual(canceledJobs, ['runningGame:guild-123', 'runningGame:guild-123']);
    assert.deepEqual(savedArenas, ['currentArena', 'currentArena']);
    assert.deepEqual(replies, [
        { content: 'Game stopped' },
        { content: 'Failed to stop the game' },
    ]);
});

test('/stop exposes an optional stop-all option', () => {
    const command = stopCommand.data.toJSON();
    assert.equal(command.name, 'stop');
    assert.equal(command.options[0].name, 'stop-all');
    assert.equal(command.options[0].required, false);
});
