const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const arenaManager = require('../source/combat/arenaManager.js');
const guildData = require('../source/persistence/guildData.js');

async function withArena(t, callback) {
    const guildId = `910${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        arenaManager.ResetArena();
        await callback(arenaManager.GetArena());
    });
}

test('ArenaIsValid distinguishes complete arena state from missing required data', async t => {
    await withArena(t, arena => {
        assert.equal(arenaManager.ArenaIsValid(arena), true);
        assert.equal(arenaManager.ArenaIsValid(undefined), false);
        assert.equal(arenaManager.ArenaIsValid({ ...arena, turn: undefined }), false);
        assert.equal(arenaManager.ArenaIsValid({ ...arena, turn: null }), false);
        const arenaWithoutMap = { ...arena };
        delete arenaWithoutMap.map;
        assert.equal(arenaManager.ArenaIsValid(arenaWithoutMap), false);
        assert.equal(arenaManager.ArenaIsValid({ ...arena, turn: { number: 0 } }), false);
    });
});

test('arena seeds reproduce random values and valid spawn positions', async t => {
    await withArena(t, arena => {
        arenaManager.SetSeed('repeatable-seed');
        const firstSequence = [arenaManager.Random(), arenaManager.Random(), arenaManager.Random()];
        assert.ok(firstSequence.every(value => value >= 0 && value < 1));

        arenaManager.SetSeed('repeatable-seed');
        assert.deepEqual(
            [arenaManager.Random(), arenaManager.Random(), arenaManager.Random()],
            firstSequence,
        );

        arenaManager.SetSeed('spawn-seed');
        const firstSpawnPoints = arenaManager.GetSpawnPoints(4);
        arenaManager.SetSeed('spawn-seed');
        assert.deepEqual(arenaManager.GetSpawnPoints(4), firstSpawnPoints);
        assert.equal(new Set(firstSpawnPoints.map(({ x, y }) => `${x};${y}`)).size, 4);
        assert.ok(firstSpawnPoints.every(({ x, y }) =>
            Number.isInteger(x) && Number.isInteger(y) &&
            x >= 0 && x < arena.width && y >= 0 && y < arena.height,
        ));
        assert.deepEqual(arenaManager.GetSpawnPoints(0), []);
        assert.deepEqual(arenaManager.GetSpawnPoints(arena.width * arena.height + 1), []);

        assert.throws(() => arenaManager.SetSeed(''), /seed cannot be empty/i);
    });
});

test('RecordEvent stores independent event and arena-state snapshots', async t => {
    await withArena(t, arena => {
        arena.map = { '1;2': [7] };
        arena.fighterData = { 7: { modifierData: { health: { currentHealth: 5 } } } };
        const event = { id: 'healthLoss', targets: [7], values: { amount: 2 } };

        arenaManager.RecordEvent(event, 4);
        event.values.amount = 99;
        arena.map['1;2'].push(8);
        arena.fighterData['7'].modifierData.health.currentHealth = 0;

        assert.equal(arena.eventHistory.length, 1);
        assert.equal(arena.eventHistory[0].sequence, 0);
        assert.equal(arena.eventHistory[0].turn, 4);
        assert.deepEqual(arena.eventHistory[0].event, {
            id: 'healthLoss',
            targets: [7],
            values: { amount: 2 },
        });
        assert.deepEqual(arena.eventHistory[0].stateAfter, {
            map: { '1;2': [7] },
            fighterData: { 7: { modifierData: { health: { currentHealth: 5 } } } },
        });
        assert.match(arena.eventHistory[0].timestamp, /^\d{4}-\d\d-\d\dT/);
    });
});

test('summary recording initializes older arenas and prevents duplicate deaths', async t => {
    await withArena(t, arena => {
        arena.summaryLog = undefined;

        arenaManager.AppendSummaryEntry({ fighterId: 1, killerId: 2 }, 3);
        assert.deepEqual(arena.summaryLog, [{ fighterId: 1, killerId: 2, turn: 3 }]);
        assert.equal(arenaManager.RecordDeath(2, 1, 4), true);
        assert.equal(arenaManager.RecordDeath('2', 3, 5), false);
        assert.deepEqual(arena.summaryLog, [
            { fighterId: 1, killerId: 2, turn: 3 },
            { fighterId: 2, killerId: 1, turn: 4 },
        ]);
    });
});
