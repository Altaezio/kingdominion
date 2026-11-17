const assert = require('node:assert/strict');
const test = require('node:test');
const { GetFirstEmoji } = require('../source/discord/emojiUtils.js');

test('GetFirstEmoji returns the first emoji grapheme in mixed text', () => {
    assert.equal(GetFirstEmoji('Player 👩🏽‍🚀 wins 🔥'), '👩🏽‍🚀');
});

test('GetFirstEmoji recognizes flags and keycap emoji', () => {
    assert.equal(GetFirstEmoji('Canada 🇨🇦 and Japan 🇯🇵'), '🇨🇦');
    assert.equal(GetFirstEmoji('Press 1️⃣ to start'), '1️⃣');
});

test('GetFirstEmoji returns undefined when no emoji is present', () => {
    assert.equal(GetFirstEmoji('no emoji here'), undefined);
});
