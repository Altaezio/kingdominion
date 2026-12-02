const assert = require('node:assert/strict');
const test = require('node:test');
const dodge = require('../source/modifiers/passive/dodge.js');

function makeDamageEvent(overrides = {}) {
    return {
        id: 'receiveDamage',
        targets: ['fighter'],
        timing: 'before',
        isMissed: false,
        consequences: [],
        ...overrides,
    };
}

test('dodge marks an incoming attack missed at the inclusive chance boundary', () => {
    const event = makeDamageEvent();

    dodge.ProcessEvent({}, 'fighter', { Random: () => 0.5 }, event);

    assert.equal(event.isMissed, true);
    assert.deepEqual(event.consequences, [{
        id: 'dodgeAttack',
        modifierId: 'dodge',
        executor: 'fighter',
        targets: ['fighter'],
        author: 'fighter',
        dodged: true,
    }]);
});

test('dodge records a failed attempt without changing the incoming hit', () => {
    const event = makeDamageEvent();

    dodge.ProcessEvent({}, 'fighter', { Random: () => 0.5001 }, event);

    assert.equal(event.isMissed, false);
    assert.equal(event.consequences[0].dodged, false);
});

test('dodge ignores unrelated, untargeted, late, and already-missed events', () => {
    const ignoredEvents = [
        makeDamageEvent({ id: 'sendDamage' }),
        makeDamageEvent({ targets: ['another-fighter'] }),
        makeDamageEvent({ timing: 'during' }),
        makeDamageEvent({ isMissed: true }),
    ];
    let randomCallCount = 0;
    const arenaManager = {
        Random() {
            randomCallCount++;
            return 0;
        },
    };

    for (const event of ignoredEvents) {
        dodge.ProcessEvent({}, 'fighter', arenaManager, event);
    }

    assert.equal(randomCallCount, 0);
    assert.ok(ignoredEvents.every(event => event.consequences.length === 0));
});
