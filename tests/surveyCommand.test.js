const assert = require('node:assert/strict');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const surveyCommand = require('../commands/kingdominion/survey.js');
const barracks = require('../source/fighters/barracks.js');
const guildData = require('../source/persistence/guildData.js');
const modifierManager = require('../source/modifiers/modifierManager.js');
const surveyManager = require('../source/modifiers/modifierSurvey.js');

async function withOverrides(overrides, callback) {
    const originals = overrides.map(([target, key]) => [target, key, target[key]]);
    for (const [target, key, value] of overrides) {
        target[key] = value;
    }
    try {
        await callback();
    }
    finally {
        for (const [target, key, original] of originals) {
            target[key] = original;
        }
    }
}

function createInteraction({ channels, channelId = 'command-channel', locale = 'en-US' }) {
    const replies = [];
    return {
        replies,
        interaction: {
            locale,
            channelId,
            client: { channels: { cache: new Map(Object.entries(channels)) } },
            async deferReply(payload) {
                replies.push({ type: 'defer', ...payload });
            },
            async editReply(payload) {
                replies.push({ type: 'edit', ...payload });
            },
        },
    };
}

test('/survey privately starts a survey in its configured channel', async () => {
    const channel = { id: 'survey-channel' };
    const actions = [];
    await withOverrides([
        [surveyManager, 'GetCurrentSurvey', () => undefined],
        [surveyManager, 'StartSurvey', async (...args) => actions.push(['start', ...args])],
        [modifierManager, 'LoadModifiers', () => actions.push(['load'])],
        [guildData, 'getSettings', () => ({ surveyChannelId: channel.id })],
    ], async () => {
        const { interaction, replies } = createInteraction({ channels: { [channel.id]: channel } });
        await surveyCommand.execute(interaction);

        assert.equal(replies[0].flags, MessageFlags.Ephemeral);
        assert.deepEqual(actions, [['load'], ['start', channel, modifierManager]]);
        assert.deepEqual(replies[1], { type: 'edit', content: 'The survey was started.' });
    });
});

test('/survey reports a missing channel without attempting to start', async () => {
    let startCount = 0;
    await withOverrides([
        [surveyManager, 'GetCurrentSurvey', () => undefined],
        [surveyManager, 'StartSurvey', async () => startCount++],
        [modifierManager, 'LoadModifiers', () => {
            /* empty */
        }],
        [guildData, 'getSettings', () => ({ surveyChannelId: 'missing-channel' })],
    ], async () => {
        const { interaction, replies } = createInteraction({ channels: {} });
        await surveyCommand.execute(interaction);

        assert.equal(startCount, 0);
        assert.deepEqual(replies[1], {
            type: 'edit',
            content: 'The survey channel could not be found.',
        });
    });
});

test('/survey closes an open survey and reports the number of applied modifiers', async () => {
    const surveyChannel = { id: 'original-channel' };
    const actions = [];
    const survey = { status: 'open', channelId: surveyChannel.id };
    await withOverrides([
        [surveyManager, 'GetCurrentSurvey', () => survey],
        [surveyManager, 'CloseSurvey', async (...args) => {
            actions.push(args);
            return { appliedModifiers: [{}, {}] };
        }],
        [modifierManager, 'LoadModifiers', () => {
            /* empty */
        }],
        [barracks, 'LoadAllFighters', () => actions.push('load-fighters')],
        [guildData, 'getSettings', () => ({ surveyChannelId: 'fallback-channel' })],
    ], async () => {
        const { interaction, replies } = createInteraction({
            channels: {
                [surveyChannel.id]: surveyChannel,
                'fallback-channel': { id: 'fallback-channel' },
            },
        });
        await surveyCommand.execute(interaction);

        assert.equal(actions[0], 'load-fighters');
        assert.deepEqual(actions[1], [barracks, modifierManager, surveyChannel]);
        assert.deepEqual(replies[1], {
            type: 'edit',
            content: 'The survey is closed. 2 modifier(s) added.',
        });
    });
});

test('/survey returns caught errors to the command interaction', async () => {
    const originalConsoleError = console.error;
    const errors = [];
    console.error = error => errors.push(error);
    try {
        await withOverrides([
            [surveyManager, 'GetCurrentSurvey', () => undefined],
            [modifierManager, 'LoadModifiers', () => {
                throw new Error('survey load failed');
            }],
            [guildData, 'getSettings', () => ({})],
        ], async () => {
            const { interaction, replies } = createInteraction({ channels: {} });
            await surveyCommand.execute(interaction);

            assert.deepEqual(errors.map(error => error.message), ['survey load failed']);
            assert.deepEqual(replies[1], { type: 'edit', content: 'survey load failed' });
        });
    }
    finally {
        console.error = originalConsoleError;
    }
});
