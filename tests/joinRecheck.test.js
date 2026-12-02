const assert = require('node:assert/strict');
const test = require('node:test');
const joinCommand = require('../commands/kingdominion/join.js');
const joinModifierChoices = require('../source/discord/joinModifierChoices.js');
const modifierManager = require('../source/modifiers/modifierManager.js');
const modifierPool = require('../source/modifiers/modifierPool.js');
const barracks = require('../source/fighters/barracks.js');
const userHandler = require('../source/fighters/userHandler.js');
const guildData = require('../source/persistence/guildData.js');

test('/join rechecks fighter name after catch-up choices', async t => {
    const original = {
        getUser: userHandler.GetLocalUserByDiscordUser,
        nameIsTaken: barracks.NameIsTaken,
        getFighters: barracks.GetFightersForUser,
        createFighter: barracks.CreateFighter,
        loadModifiers: modifierManager.LoadModifiers,
        getHistory: modifierPool.GetSurveyHistory,
        choose: joinModifierChoices.ChooseMissedSurveyModifiers,
        getSettings: guildData.getSettings,
    };
    t.after(() => {
        userHandler.GetLocalUserByDiscordUser = original.getUser;
        barracks.NameIsTaken = original.nameIsTaken;
        barracks.GetFightersForUser = original.getFighters;
        barracks.CreateFighter = original.createFighter;
        modifierManager.LoadModifiers = original.loadModifiers;
        modifierPool.GetSurveyHistory = original.getHistory;
        joinModifierChoices.ChooseMissedSurveyModifiers = original.choose;
        guildData.getSettings = original.getSettings;
    });

    let nameChecks = 0;
    let createCount = 0;
    const replies = [];
    userHandler.GetLocalUserByDiscordUser = () => ({ id: 1 });
    barracks.NameIsTaken = () => ++nameChecks > 1;
    barracks.GetFightersForUser = () => [];
    barracks.CreateFighter = () => {
        createCount++;
        return { icon: '🐉', name: 'New fighter' };
    };
    modifierManager.LoadModifiers = () => {
        /* empty */
    };
    modifierPool.GetSurveyHistory = () => [{ id: 'past-survey', modifierIds: ['health'] }];
    joinModifierChoices.ChooseMissedSurveyModifiers = async () => ({ mode: 'none', choices: [] });
    guildData.getSettings = () => ({ maxFightersPerUser: 1 });

    const interaction = {
        user: { id: 'discord-user' },
        locale: 'en-US',
        options: {
            getString(name) {
                return name === 'name' ? 'New fighter' : '🐉';
            },
        },
        async deferReply() {
            /* empty */
        },
        async reply(payload) {
            replies.push(payload);
        },
        async editReply(payload) {
            replies.push(payload);
        },
    };

    await joinCommand.execute(interaction);

    assert.equal(nameChecks, 2);
    assert.equal(createCount, 0);
    assert.match(replies.at(-1).content, /name already used/i);
});

test('/join rechecks the player fighter limit after catch-up choices', async t => {
    const original = {
        getUser: userHandler.GetLocalUserByDiscordUser,
        nameIsTaken: barracks.NameIsTaken,
        getFighters: barracks.GetFightersForUser,
        createFighter: barracks.CreateFighter,
        loadModifiers: modifierManager.LoadModifiers,
        getHistory: modifierPool.GetSurveyHistory,
        choose: joinModifierChoices.ChooseMissedSurveyModifiers,
        getSettings: guildData.getSettings,
    };
    t.after(() => {
        userHandler.GetLocalUserByDiscordUser = original.getUser;
        barracks.NameIsTaken = original.nameIsTaken;
        barracks.GetFightersForUser = original.getFighters;
        barracks.CreateFighter = original.createFighter;
        modifierManager.LoadModifiers = original.loadModifiers;
        modifierPool.GetSurveyHistory = original.getHistory;
        joinModifierChoices.ChooseMissedSurveyModifiers = original.choose;
        guildData.getSettings = original.getSettings;
    });

    let fighterCountChecks = 0;
    let createCount = 0;
    const replies = [];
    userHandler.GetLocalUserByDiscordUser = () => ({ id: 1 });
    barracks.NameIsTaken = () => false;
    barracks.GetFightersForUser = () => ++fighterCountChecks === 1 ? [] : [{ id: 2 }];
    barracks.CreateFighter = () => {
        createCount++;
        return { icon: '🐉', name: 'New fighter' };
    };
    modifierManager.LoadModifiers = () => {
        /* empty */
    };
    modifierPool.GetSurveyHistory = () => [{ id: 'past-survey', modifierIds: ['health'] }];
    joinModifierChoices.ChooseMissedSurveyModifiers = async () => ({ mode: 'none', choices: [] });
    guildData.getSettings = () => ({ maxFightersPerUser: 1 });

    const interaction = {
        user: { id: 'discord-user' },
        locale: 'en-US',
        options: {
            getString(name) {
                return name === 'name' ? 'New fighter' : '🐉';
            },
        },
        async deferReply() {
            /* empty */
        },
        async reply(payload) {
            replies.push(payload);
        },
        async editReply(payload) {
            replies.push(payload);
        },
    };

    await joinCommand.execute(interaction);

    assert.equal(fighterCountChecks, 2);
    assert.equal(createCount, 0);
    assert.match(replies.at(-1).content, /reached the limit/i);
});

test('/join announces a created fighter publicly and keeps its confirmation ephemeral', async t => {
    const original = {
        getUser: userHandler.GetLocalUserByDiscordUser,
        nameIsTaken: barracks.NameIsTaken,
        getFighters: barracks.GetFightersForUser,
        createFighter: barracks.CreateFighter,
        loadModifiers: modifierManager.LoadModifiers,
        getHistory: modifierPool.GetSurveyHistory,
        getSettings: guildData.getSettings,
    };
    t.after(() => {
        userHandler.GetLocalUserByDiscordUser = original.getUser;
        barracks.NameIsTaken = original.nameIsTaken;
        barracks.GetFightersForUser = original.getFighters;
        barracks.CreateFighter = original.createFighter;
        modifierManager.LoadModifiers = original.loadModifiers;
        modifierPool.GetSurveyHistory = original.getHistory;
        guildData.getSettings = original.getSettings;
    });

    const replies = [];
    const announcements = [];
    const operations = [];
    const role = { id: 'kingdominion-role', name: 'kingdominion' };
    userHandler.GetLocalUserByDiscordUser = () => ({ id: 1 });
    barracks.NameIsTaken = () => false;
    barracks.GetFightersForUser = () => [];
    barracks.CreateFighter = () => {
        operations.push('create-fighter');
        return { icon: '🐉', name: 'New fighter' };
    };
    modifierManager.LoadModifiers = () => {
        /* empty */
    };
    modifierPool.GetSurveyHistory = () => [];
    guildData.getSettings = () => ({ maxFightersPerUser: 1 });

    const interaction = {
        user: { id: 'discord-user' },
        locale: 'en-US',
        options: {
            getString(name) {
                return name === 'name' ? 'New fighter' : '🐉';
            },
        },
        guild: {
            roles: {
                cache: {
                    find(predicate) {
                        return predicate(role) ? role : undefined;
                    },
                },
            },
            members: {
                async fetch(userId) {
                    assert.equal(userId, 'discord-user');
                    return {
                        roles: {
                            cache: { has: () => false },
                            async add(addedRole) {
                                assert.equal(addedRole, role);
                                operations.push('add-role');
                            },
                        },
                    };
                },
            },
        },
        channel: {
            async send(payload) {
                announcements.push(payload);
            },
        },
        async deferReply(payload) {
            replies.push({ type: 'defer', ...payload });
        },
        async reply(payload) {
            replies.push(payload);
        },
        async editReply(payload) {
            replies.push({ type: 'edit', ...payload });
        },
    };

    await joinCommand.execute(interaction);

    assert.equal(replies[0].type, 'defer');
    assert.equal(replies[0].flags, require('discord.js').MessageFlags.Ephemeral);
    assert.match(announcements[0].content, /New fighter/);
    assert.deepEqual(operations, ['add-role', 'create-fighter']);
    assert.equal(replies.at(-1).type, 'edit');
    assert.match(replies.at(-1).content, /announced in this channel/i);
    assert.deepEqual(replies.at(-1).components, []);
});

test('/join does not create a fighter when the Kingdominion role is missing', async t => {
    const original = {
        getUser: userHandler.GetLocalUserByDiscordUser,
        nameIsTaken: barracks.NameIsTaken,
        getFighters: barracks.GetFightersForUser,
        createFighter: barracks.CreateFighter,
        loadModifiers: modifierManager.LoadModifiers,
        getHistory: modifierPool.GetSurveyHistory,
        getSettings: guildData.getSettings,
    };
    t.after(() => {
        userHandler.GetLocalUserByDiscordUser = original.getUser;
        barracks.NameIsTaken = original.nameIsTaken;
        barracks.GetFightersForUser = original.getFighters;
        barracks.CreateFighter = original.createFighter;
        modifierManager.LoadModifiers = original.loadModifiers;
        modifierPool.GetSurveyHistory = original.getHistory;
        guildData.getSettings = original.getSettings;
    });

    let createCount = 0;
    userHandler.GetLocalUserByDiscordUser = () => ({ id: 1 });
    barracks.NameIsTaken = () => false;
    barracks.GetFightersForUser = () => [];
    barracks.CreateFighter = () => {
        createCount++;
    };
    modifierManager.LoadModifiers = () => {
        /* empty */
    };
    modifierPool.GetSurveyHistory = () => [];
    guildData.getSettings = () => ({ maxFightersPerUser: 1 });

    const interaction = {
        user: { id: 'discord-user' },
        locale: 'en-US',
        options: {
            getString(name) {
                return name === 'name' ? 'New fighter' : '🐉';
            },
        },
        guild: {
            roles: { cache: { find: () => undefined } },
            members: {
                fetch() {
                    throw new Error('Member fetch should not run without the role');
                },
            },
        },
        channel: {
            async send() {
                /* empty */
            },
        },
        async deferReply() {
            /* empty */
        },
        async editReply() {
            /* empty */
        },
    };

    await assert.rejects(
        joinCommand.execute(interaction),
        /Required role "Kingdominion" was not found/,
    );
    assert.equal(createCount, 0);
});
