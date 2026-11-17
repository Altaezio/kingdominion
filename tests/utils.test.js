const assert = require('node:assert/strict');
const test = require('node:test');
const { ShuffleInPlace, sleep } = require('../utils.js');

test('ShuffleInPlace mutates the given array using the injected random source', () => {
    const values = [1, 2, 3, 4];
    const randomValues = [0, 0.5, 0.999];
    let randomCall = 0;

    assert.equal(ShuffleInPlace(values, () => randomValues[randomCall++]), undefined);
    assert.deepEqual(values, [4, 3, 2, 1]);
    assert.equal(randomCall, 3);
});

test('ShuffleInPlace does not request randomness for arrays shorter than two items', () => {
    const random = () => {
        throw new Error('random source should not be called');
    };

    assert.equal(ShuffleInPlace([], random), undefined);
    assert.equal(ShuffleInPlace(['only'], random), undefined);
});

test('sleep resolves after its timer completes', async () => {
    await sleep(0);
});
