const assert = require('node:assert/strict');
const test = require('node:test');
const { MessageFlags } = require('discord.js');
const showMapCommand = require('../commands/kingdominion/show-map.js');
const arenaManager = require('../source/combat/arenaManager.js');

test('/show-map privately displays the current localized map', async t => {
    const original = arenaManager.GetMapVisualisation;
    t.after(() => {
        arenaManager.GetMapVisualisation = original;
    });
    arenaManager.GetMapVisualisation = () => '🐉⬛\n⬛🦊';

    let deferred;
    let reply;
    await showMapCommand.execute({
        locale: 'en-US',
        async deferReply(payload) {
            deferred = payload;
        },
        async editReply(payload) {
            reply = payload;
        },
    });

    assert.equal(deferred.flags, MessageFlags.Ephemeral);
    assert.equal(reply.content, 'Combat map:\n🐉⬛\n⬛🦊');
});

test('/show-map has no command options', () => {
    const command = showMapCommand.data.toJSON();
    assert.equal(command.name, 'show-map');
    assert.deepEqual(command.options ?? [], []);
});
