const assert = require('node:assert/strict');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const modifierInfoCommand = require('../commands/kingdominion/modifier-info.js');

async function executeModifierInfo({ modifierId, modifier }) {
    const moduleMocks = new Map([
        [require.resolve('../source/modifiers/modifierManager.js'), {
            GetModifier: id => id === modifierId ? modifier : undefined,
        }],
        [require.resolve('../source/modifiers/tagManager.js'), {
            GetAllTags: tags => tags.length > 0 ? [...tags, 'inherited'] : [],
        }],
        [require.resolve('../source/modifiers/modifierLocalizations.js'), {
            GetName: id => `Name:${id}`,
            GetDescription: id => `Description:${id}`,
        }],
    ]);
    const originalModules = new Map(
        [...moduleMocks.keys()].map(modulePath => [modulePath, require.cache[modulePath]]),
    );
    for (const [modulePath, exports] of moduleMocks) {
        require.cache[modulePath] = {
            id: modulePath,
            filename: modulePath,
            loaded: true,
            exports,
        };
    }

    let deferredPayload;
    let replyPayload;
    try {
        await modifierInfoCommand.execute({
            locale: 'en-US',
            options: { getString: () => modifierId },
            async deferReply(payload) {
                deferredPayload = payload;
            },
            async editReply(payload) {
                replyPayload = payload;
            },
        });
        return { deferredPayload, replyPayload };
    }
    finally {
        for (const [modulePath, originalModule] of originalModules) {
            if (originalModule) {
                require.cache[modulePath] = originalModule;
            }
            else {
                delete require.cache[modulePath];
            }
        }
    }
}

test('modifier-info requires an autocomplete modifier identifier', () => {
    const command = modifierInfoCommand.data.toJSON();
    assert.equal(command.name, 'modifier-info');
    assert.equal(command.options[0].name, 'modifier');
    assert.equal(command.options[0].required, true);
    assert.equal(command.options[0].autocomplete, true);
});

test('modifier-info privately reports an unknown modifier', async () => {
    const result = await executeModifierInfo({ modifierId: 'missing', modifier: undefined });

    assert.equal(result.deferredPayload.flags, MessageFlags.Ephemeral);
    assert.equal(result.replyPayload.content, 'No modifier found with ID \'missing\'.');
});

test('modifier-info displays localized detail, tags, and default data', async () => {
    const result = await executeModifierInfo({
        modifierId: 'testModifier',
        modifier: {
            id: 'testModifier',
            type: 'passive',
            tags: ['defense'],
            defaultData: { charges: 2 },
        },
    });

    assert.equal(result.deferredPayload.flags, MessageFlags.Ephemeral);
    assert.match(result.replyPayload.content, /\*\*Name:testModifier\*\*/);
    assert.match(result.replyPayload.content, /ID : `testModifier`/);
    assert.match(result.replyPayload.content, /Type : \*\*passive\*\*/);
    assert.match(result.replyPayload.content, /Description : Description:testModifier/);
    assert.match(result.replyPayload.content, /Tags : `defense`, `inherited`/);
    assert.match(result.replyPayload.content, /"charges": 2/);
});

test('modifier-info handles modifiers without tags or default data', async () => {
    const result = await executeModifierInfo({
        modifierId: 'simple',
        modifier: { id: 'simple', type: 'action' },
    });

    assert.match(result.replyPayload.content, /Tags : None/);
    assert.doesNotMatch(result.replyPayload.content, /Default data/);
});
