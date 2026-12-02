const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const arenaManager = require('../source/combat/arenaManager.js');
const gameEngine = require('../source/combat/gameEngine.js');
const localGameAdapter = require('../source/combat/localGameAdapter.js');
const barracks = require('../source/fighters/barracks.js');
const modifierManager = require('../source/modifiers/modifierManager.js');
const guildData = require('../source/persistence/guildData.js');
const { ParseArguments } = require('../scripts/run-local-combat.js');

test('local combat arguments require a guild ID and accept an optional seed or resume flag', () => {
    assert.deepEqual(ParseArguments(['123456', 'test-seed']), {
        guildId: '123456',
        seed: 'test-seed',
        resume: false,
    });
    assert.deepEqual(ParseArguments(['123456', '--resume']), {
        guildId: '123456',
        seed: undefined,
        resume: true,
    });
    assert.throws(() => ParseArguments([]), /Usage: npm run combat:local/);
    assert.throws(() => ParseArguments(['not-a-guild']), /Usage: npm run combat:local/);
    assert.throws(() => ParseArguments(['123456', 'seed', '--resume']), /seed cannot be supplied when resuming/);
    assert.throws(() => ParseArguments(['123456', '--unknown']), /Usage: npm run combat:local/);
});

test('local adapter runs a real fight and persists the arena and fighter results without Discord', async t => {
    const guildId = `941${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    const consoleOutput = [];
    const originalConsoleLog = console.log;
    const originalConsoleError = console.error;
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    console.log = (...values) => consoleOutput.push(values.join(' '));
    console.error = (...values) => consoleOutput.push(values.join(' '));
    try {
        await guildData.run(guildId, () => {
            modifierManager.LoadModifiers();
            barracks.LoadAllFighters();
            for (const [name, userLocalId] of [['Alpha', 1], ['Beta', 2]]) {
                const fighter = barracks.CreateFighter(name, name[0], userLocalId, { modifierMode: 'none' });
                fighter.baseModifierIds = ['health', 'vision', 'simpleAttack', 'simpleCrossMove'];
                fighter.baseModifierData = { health: { currentHealth: 10 } };
            }
            barracks.SaveFighters();
        });

        const seed = 'local-integration-fight';
        const result = await localGameAdapter.RunCombat(guildId, seed);
        const savedArena = JSON.parse(fs.readFileSync(
            path.join(guildDirectory, 'currentArena.json'),
            'utf8',
        ));
        const savedFighters = JSON.parse(fs.readFileSync(
            path.join(guildDirectory, 'fighters.json'),
            'utf8',
        )).allFighters;

        assert.equal(result.state, 'finished');
        assert.equal(result.paused, false);
        assert.equal(result.seed, seed);
        assert.ok(result.turnNumber > 0);
        assert.equal(savedArena.state, 'finished');
        assert.ok(savedArena.eventHistory.some(entry => entry.event.id === 'receiveDamage'));
        assert.ok(savedArena.summaryLog.length > 0);
        assert.ok(Object.values(savedFighters).every(fighter => fighter.wins + fighter.losses === 1));
        assert.ok(consoleOutput.some(line => line.includes(seed)));
        assert.ok(consoleOutput.every(line => !line.includes('Error while running game')));
    }
    finally {
        console.log = originalConsoleLog;
        console.error = originalConsoleError;
    }
});

test('local adapter resumes only an existing paused battle and keeps its progress saved', async t => {
    const guildId = `942${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    const originalRunCombat = gameEngine.RunCombat;
    t.after(() => {
        gameEngine.RunCombat = originalRunCombat;
        fs.rmSync(guildDirectory, { recursive: true, force: true });
    });

    await guildData.run(guildId, () => {
        arenaManager.ResetArena();
        const arena = arenaManager.GetArena();
        arena.state = 'battling';
        arena.paused = true;
        arena.turn.number = 4;
        arenaManager.SaveArena('currentArena');
    });

    try {
        gameEngine.RunCombat = async (_output, seed, options) => {
            assert.equal(seed, undefined);
            assert.deepEqual(options, { turnDelaySeconds: 0, actionDelaySeconds: 0, debug: true });
            assert.equal(arenaManager.GetArena().paused, false);
            assert.equal(JSON.parse(fs.readFileSync(
                path.join(guildDirectory, 'currentArena.json'),
                'utf8',
            )).paused, false);
            arenaManager.GetArena().turn.number = 5;
        };

        const result = await localGameAdapter.RunCombat(guildId, undefined, {
            resumePaused: true,
            debug: true,
        });

        assert.equal(result.state, 'battling');
        assert.equal(result.paused, false);
        assert.equal(result.turnNumber, 5);
        assert.throws(
            () => localGameAdapter.RunCombat(guildId, 'new-seed', { resumePaused: true }),
            /seed cannot be supplied when resuming/,
        );
    }
    finally {
        gameEngine.RunCombat = originalRunCombat;
    }
});
