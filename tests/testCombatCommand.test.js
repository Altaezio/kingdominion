const assert = require('node:assert/strict');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const testCombatCommand = require('../commands/kingdominion/test-combat.js');
const discordGameAdapter = require('../source/discord/discordGameAdapter.js');
const guildData = require('../source/persistence/guildData.js');
const barracks = require('../source/fighters/barracks.js');

test('/test-combat starts a zero-delay debug fight without persisting fighter stats', async t => {
    const original = {
        getSettings: guildData.getSettings,
        runCombat: discordGameAdapter.RunCombat,
        loadAllFighters: barracks.LoadAllFighters,
        createFighter: barracks.CreateFighter,
    };
    t.after(() => {
        guildData.getSettings = original.getSettings;
        discordGameAdapter.RunCombat = original.runCombat;
        barracks.LoadAllFighters = original.loadAllFighters;
        barracks.CreateFighter = original.createFighter;
    });

    const channel = { id: 'test-channel' };
    let combatArgs;
    let reply;
    const created = [];
    guildData.getSettings = () => ({ testChannelId: channel.id });
    barracks.LoadAllFighters = () => {
        /* empty */
    };
    barracks.CreateFighter = (name, icon, teamId, options) => {
        const fighter = { id: created.length + 1, name, icon, userLocalId: teamId, ...options };
        created.push(fighter);
        return fighter;
    };
    discordGameAdapter.RunCombat = (...args) => {
        combatArgs = args;
    };

    await testCombatCommand.execute({
        locale: 'en-US',
        channelId: 'command-channel',
        client: { channels: { cache: new Map([[channel.id, channel]]) } },
        options: {
            getString: name => name === 'seed' ? 'repeatable-seed' : null,
            getInteger: () => null,
            getBoolean: () => null,
        },
        async reply(payload) {
            reply = payload;
        },
    });

    assert.deepEqual(reply, {
        content: 'Starting one combat',
        flags: MessageFlags.Ephemeral,
    });
    assert.equal(created.length, 5);
    assert.deepEqual(combatArgs, [
        channel,
        'repeatable-seed',
        {
            persistFighterStats: false,
            turnDelaySeconds: 0,
            actionDelaySeconds: 0,
            debug: true,
            fighterIds: ['1', '2', '3', '4', '5'],
            maxFightersPerUser: 100,
        },
        { forceSingleChannel: true },
    ]);
});

test('/test-combat exposes every fighter configuration option', () => {
    const command = testCombatCommand.data.toJSON();
    assert.deepEqual(command.options.map(option => option.name), [
        'fighter-count', 'random', 'maximum', 'teams', 'team-count', 'seed',
    ]);
    assert.equal(command.options.find(option => option.name === 'seed').required, false);
});

test('/test-combat validates random counts and team divisibility', () => {
    const options = values => ({
        getInteger: name => values[name] ?? null,
        getBoolean: name => values[name] ?? null,
        getString: name => values[name] ?? null,
    });

    assert.throws(
        () => testCombatCommand.resolveConfiguration({ options: options({ random: true, maximum: 5, 'fighter-count': 5 }) }),
        /maximum greater than the minimum/,
    );
    assert.throws(
        () => testCombatCommand.resolveConfiguration({ options: options({ teams: true, 'team-count': 3, 'fighter-count': 5 }) }),
        /not divisible/,
    );

    const resolved = testCombatCommand.resolveConfiguration({
        options: options({ random: true, 'fighter-count': 4, maximum: 8, teams: true, 'team-count': 2, seed: 'fixed' }),
    });
    assert.equal(resolved.teams, true);
    assert.equal(resolved.teamCount, 2);
    assert.equal(resolved.fighterCount % 2, 0);
});
