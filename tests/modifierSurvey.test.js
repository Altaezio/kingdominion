const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const guildData = require('../source/persistence/guildData.js');
const modifierPool = require('../source/modifiers/modifierPool.js');
const modifierSurvey = require('../source/modifiers/modifierSurvey.js');

function makeModifierManager() {
    const modifierIds = ['lanceAttack', 'dodge', 'spinAttack', 'bowShoot', 'dash'];
    return {
        GetSurveyableModifiers() {
            throw new Error('StartSurvey should not separately read the pool');
        },
        SelectModifiersForSurvey(count) {
            assert.equal(count, 5);
            return modifierIds.map(id => ({ id }));
        },
        GetModifier(id) {
            return { id };
        },
    };
}

test('starting a survey selects directly without a separate pool read', async t => {
    const guildId = `905${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        const modifierManager = makeModifierManager();
        const sentMessages = [];
        const role = { id: 'kingdominion-role', name: 'Kingdominion' };
        const channel = {
            id: 'survey-channel',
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
                sentMessages.push(message);
                return { id: 'survey-message' };
            },
        };

        const survey = await modifierSurvey.StartSurvey(channel, modifierManager);

        assert.equal(survey.modifierIds.length, 5);
        assert.equal(sentMessages.length, 1);
        assert.match(sentMessages[0].content, /^<@&kingdominion-role>\n/);
        assert.deepEqual(sentMessages[0].allowedMentions, { roles: ['kingdominion-role'] });
        assert.equal(modifierSurvey.GetCurrentSurvey().messageId, 'survey-message');
    });
});

test('an open survey cannot be started a second time', async t => {
    const guildId = `909${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        modifierSurvey.CreateSurvey(['health']);
        let sendCount = 0;
        const channel = {
            async send() {
                sendCount++;
            },
        };
        const modifierManager = {
            SelectModifiersForSurvey() {
                throw new Error('An existing open survey should prevent reselection');
            },
        };

        assert.equal(await modifierSurvey.StartSurvey(channel, modifierManager), undefined);
        assert.equal(sendCount, 0);
    });
});

test('survey messages show localized vote counts and disable voting after closure', async t => {
    const guildId = `910${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        const modifierManager = { GetModifier: id => ({ id }) };
        const role = { id: 'kingdominion-role', name: 'Kingdominion' };
        const channel = {
            guild: {
                roles: {
                    cache: {
                        find(predicate) {
                            return predicate(role) ? role : undefined;
                        },
                    },
                },
            },
        };
        const survey = {
            id: 'localized-survey',
            modifierIds: ['health', 'dodge'],
            votes: { '1': 'health', '2': 'invalid-option' },
            status: 'open',
        };
        const openMessage = modifierSurvey.BuildMessage(survey, modifierManager, channel);
        const openMenu = openMessage.components[0].toJSON().components[0];

        assert.match(openMessage.content, /^<@&kingdominion-role>\n/);
        assert.deepEqual(openMessage.allowedMentions, { roles: ['kingdominion-role'] });
        assert.match(openMessage.content, /Vie: 1 vote\(s\)/);
        assert.match(openMessage.content, /Esquive: 0 vote\(s\)/);
        assert.equal(openMenu.custom_id, 'modifier-survey:localized-survey');
        assert.equal(openMenu.disabled, false);
        assert.deepEqual(openMenu.options.map(option => option.value), ['health', 'dodge']);

        const closedMessage = modifierSurvey.BuildMessage(
            { ...survey, status: 'closed' },
            modifierManager,
            channel,
        );
        const closedMenu = closedMessage.components[0].toJSON().components[0];
        assert.match(closedMessage.content, /^Sondage terminé/);
        assert.equal(closedMessage.allowedMentions, undefined);
        assert.equal(closedMenu.disabled, true);
    });
});

test('votes and message location are validated and persisted', async t => {
    const guildId = `911${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        const survey = modifierSurvey.CreateSurvey(['health', 'dodge']);
        assert.equal(modifierSurvey.RegisterVote('wrong-survey', 7, 'health'), false);
        assert.equal(modifierSurvey.RegisterVote(survey.id, 7, 'not-an-option'), false);
        assert.equal(modifierSurvey.RegisterVote(survey.id, 7, 'dodge'), true);

        assert.throws(
            () => modifierSurvey.SetMessageLocation('wrong-survey', 'channel', 'message'),
            /Survey not found/,
        );
        modifierSurvey.SetMessageLocation(survey.id, 'channel-1', 'message-1');
        assert.deepEqual(
            {
                vote: modifierSurvey.GetCurrentSurvey().votes['7'],
                channelId: modifierSurvey.GetCurrentSurvey().channelId,
                messageId: modifierSurvey.GetCurrentSurvey().messageId,
            },
            { vote: 'dodge', channelId: 'channel-1', messageId: 'message-1' },
        );

        const savedSurvey = modifierSurvey.GetCurrentSurvey();
        savedSurvey.status = 'closed';
        fs.writeFileSync(
            path.join(guildDirectory, 'modifierSurvey.json'),
            JSON.stringify(savedSurvey),
        );
        assert.equal(modifierSurvey.RegisterVote(survey.id, 8, 'health'), false);
    });
});

test('closing a survey randomly awards an option to fighters without votes', async t => {
    const guildId = `906${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        const survey = modifierSurvey.CreateSurvey(['lanceAttack', 'dodge', 'spinAttack']);
        const fighters = {
            '1': { id: 1, baseModifierIds: [], baseModifierData: {} },
            '2': { id: 2, baseModifierIds: [], baseModifierData: {} },
            '3': { id: 3, baseModifierIds: ['lanceAttack', 'dodge', 'spinAttack'], baseModifierData: {} },
        };
        modifierSurvey.RegisterVote(survey.id, 1, 'dodge');
        let saveCount = 0;
        const barracks = {
            GetFighterHolder: () => ({ allFighters: fighters }),
            SaveFighters: () => {
                saveCount++;
            },
        };
        const modifierManager = {
            GetModifier: id => ({ id }),
        };

        const result = await modifierSurvey.CloseSurvey(barracks, modifierManager, undefined, { random: () => 0 });

        assert.equal(fighters['1'].baseModifierIds[0], 'dodge');
        assert.equal(fighters['2'].baseModifierIds[0], 'lanceAttack');
        assert.deepEqual(fighters['3'].baseModifierIds, ['lanceAttack', 'dodge', 'spinAttack']);
        assert.equal(result.survey.votes['1'], 'dodge');
        assert.equal(result.survey.votes['2'], undefined);
        assert.equal(result.survey.autoAssignments['2'], 'lanceAttack');
        assert.equal(result.appliedModifiers.length, 2);
        assert.equal(saveCount, 1);
    });
});

test('closing a survey skips retired or ineligible fighters and updates its Discord message', async t => {
    const guildId = `912${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        const survey = modifierSurvey.CreateSurvey(['health', 'dodge']);
        modifierSurvey.SetMessageLocation(survey.id, 'survey-channel', 'survey-message');
        modifierSurvey.RegisterVote(survey.id, 1, 'dodge');

        const fighters = {
            '1': { id: 1, baseModifierIds: [], baseModifierData: {} },
            '2': { id: 2, isRetired: true, baseModifierIds: [], baseModifierData: {} },
            '3': { id: 3, baseModifierIds: ['health', 'dodge'], baseModifierData: {} },
            '4': { id: 4, baseModifierIds: ['health'], baseModifierData: {} },
            '5': { id: 5, baseModifierIds: [], baseModifierData: {} },
        };
        let saveCount = 0;
        const barracks = {
            GetFighterHolder: () => ({ allFighters: fighters }),
            SaveFighters: () => {
                saveCount++;
            },
        };
        const defaultData = { charges: 2 };
        const modifierManager = {
            GetModifier: id => ({ id, defaultData }),
        };
        let editedMessage;
        const channel = {
            messages: {
                async fetch(messageId) {
                    assert.equal(messageId, 'survey-message');
                    return {
                        async edit(message) {
                            editedMessage = message;
                        },
                    };
                },
            },
        };

        const result = await modifierSurvey.CloseSurvey(
            barracks,
            modifierManager,
            channel,
            { random: () => 0 },
        );

        assert.deepEqual(fighters['1'].baseModifierIds, ['dodge']);
        assert.deepEqual(fighters['1'].baseModifierData.dodge, { charges: 2 });
        assert.notEqual(fighters['1'].baseModifierData.dodge, defaultData);
        assert.deepEqual(fighters['2'].baseModifierIds, []);
        assert.deepEqual(fighters['3'].baseModifierIds, ['health', 'dodge']);
        assert.deepEqual(fighters['4'].baseModifierIds, ['health', 'dodge']);
        assert.deepEqual(fighters['5'].baseModifierIds, ['health']);
        assert.deepEqual(result.survey.autoAssignments, { '4': 'dodge', '5': 'health' });
        assert.equal(result.survey.status, 'closed');
        assert.equal(result.appliedModifiers.length, 3);
        assert.equal(saveCount, 1);
        assert.match(editedMessage.content, /^Sondage terminé/);
        assert.equal(editedMessage.components[0].toJSON().components[0].disabled, true);
        assert.deepEqual(modifierPool.GetSurveyHistory(), [
            { id: survey.id, modifierIds: ['health', 'dodge'] },
        ]);
    });
});
