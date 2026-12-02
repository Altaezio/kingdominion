const assert = require('node:assert/strict');
const test = require('node:test');
const joinCommand = require('../commands/kingdominion/join.js');
const joinModifierChoices = require('../source/discord/joinModifierChoices.js');

test('/join keeps only name and icon options', () => {
    assert.deepEqual(
        joinCommand.data.toJSON().options.map(option => option.name),
        ['name', 'icon'],
    );
});

test('missed-survey catch-up offers mode buttons then one menu per survey', async () => {
    const prompts = [];
    const deferUpdates = [];
    const interaction = {
        id: 'join-interaction',
        locale: 'en-US',
        user: { id: 'user-1' },
        async editReply(payload) {
            prompts.push(payload);
            return {
                awaitMessageComponent: async options => {
                    const component = prompts.length === 1
                        ? {
                            customId: 'join-modifier-mode:join-interaction:choose',
                            user: { id: 'user-1' },
                        }
                        : {
                            customId: `join-survey-choice:join-interaction:${prompts.length - 2}`,
                            user: { id: 'user-1' },
                            values: [prompts.length === 2 ? 'health' : 'simpleAttack'],
                        };
                    assert.equal(options.filter(component), true);
                    return {
                        ...component,
                        async deferUpdate() {
                            deferUpdates.push(component.customId);
                        },
                    };
                },
            };
        },
    };
    const modifierManager = {
        GetModifier(id) {
            return { id };
        },
    };
    const surveyHistory = [
        { id: 'survey-1', modifierIds: ['health', 'vision'] },
        { id: 'survey-2', modifierIds: ['simpleAttack', 'simpleCrossMove'] },
    ];

    const result = await joinModifierChoices.ChooseMissedSurveyModifiers(
        interaction,
        surveyHistory,
        modifierManager,
    );

    assert.deepEqual(result, { mode: 'choose', choices: ['health', 'simpleAttack'] });
    assert.equal(prompts.length, 3);
    assert.equal(prompts[0].components[0].components.length, 3);
    assert.match(prompts[1].content, /survey 1 of 2/i);
    assert.match(prompts[2].content, /survey 2 of 2/i);
    assert.equal(deferUpdates.length, 3);
});

test('missed-survey catch-up accepts base-only and random modes without prompting for choices', async () => {
    for (const mode of ['none', 'random']) {
        const prompts = [];
        let deferCount = 0;
        const interaction = {
            id: `join-${mode}`,
            locale: 'en-US',
            user: { id: 'user-1' },
            async editReply(payload) {
                prompts.push(payload);
                return {
                    async awaitMessageComponent(options) {
                        const component = {
                            customId: `join-modifier-mode:join-${mode}:${mode}`,
                            user: { id: 'user-1' },
                        };
                        assert.equal(options.filter(component), true);
                        assert.equal(options.filter({
                            ...component,
                            user: { id: 'another-user' },
                        }), false);
                        return {
                            ...component,
                            async deferUpdate() {
                                deferCount++;
                            },
                        };
                    },
                };
            },
        };

        const result = await joinModifierChoices.ChooseMissedSurveyModifiers(
            interaction,
            [{ id: 'missed', modifierIds: ['health'] }],
            { GetModifier: id => ({ id }) },
        );

        assert.deepEqual(result, { mode, choices: [] });
        assert.equal(prompts.length, 1);
        assert.equal(deferCount, 1);
    }
});

test('missed-survey catch-up clears its prompt when the interaction collector times out', async () => {
    const prompts = [];
    const interaction = {
        id: 'join-timeout',
        locale: 'en-US',
        user: { id: 'user-1' },
        async editReply(payload) {
            prompts.push(payload);
            return {
                async awaitMessageComponent(options) {
                    assert.equal(options.filter({
                        customId: 'join-modifier-mode:join-timeout:none',
                        user: { id: 'user-1' },
                    }), true);
                    const error = new Error('Interaction timed out');
                    error.code = 'InteractionCollectorError';
                    throw error;
                },
            };
        },
    };

    const result = await joinModifierChoices.ChooseMissedSurveyModifiers(
        interaction,
        [],
        { GetModifier: id => ({ id }) },
    );

    assert.equal(result, undefined);
    assert.match(prompts[1].content, /time expired/i);
    assert.deepEqual(prompts[1].components, []);
});

test('missed-survey catch-up rethrows errors other than collector timeouts', async () => {
    const interaction = {
        id: 'join-error',
        locale: 'en-US',
        user: { id: 'user-1' },
        async editReply() {
            return {
                async awaitMessageComponent() {
                    throw new Error('unexpected collector failure');
                },
            };
        },
    };

    await assert.rejects(
        joinModifierChoices.ChooseMissedSurveyModifiers(interaction, [], { GetModifier: id => ({ id }) }),
        /unexpected collector failure/,
    );
});
