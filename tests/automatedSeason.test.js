const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const arenaManager = require('../source/combat/arenaManager.js');
const automatedSeason = require('../source/combat/automatedSeason.js');
const barracks = require('../source/fighters/barracks.js');
const guildData = require('../source/persistence/guildData.js');
const localGameAdapter = require('../source/combat/localGameAdapter.js');

function createGuildId() {
    return `991${Date.now()}${Math.floor(Math.random() * 1000000)}`;
}

function getGuildDirectories(guildId) {
    const dataRoot = path.join(__dirname, '..', 'data');
    return {
        guild: path.join(dataRoot, 'guilds', guildId),
        season: path.join(dataRoot, 'automatedSeasons', guildId),
    };
}

function removeGuildDirectories(directories) {
    fs.rmSync(directories.guild, { recursive: true, force: true });
    fs.rmSync(directories.season, { recursive: true, force: true });
}

function prepareGuild(guildId) {
    guildData.run(guildId, () => {
        const settings = guildData.getSettings();
        settings.automatedSeasonEnabled = true;
        settings.automatedSeasonErrorChannelId = 'season-errors';
        fs.writeFileSync(guildData.getFilePath('settings.json'), JSON.stringify(settings, null, 4));
    });
}

function completeMockFight(seed, options) {
    assert.equal(options.turnDelaySeconds, 0);
    assert.equal(options.actionDelaySeconds, 0);
    assert.equal(options.maxFightersPerUser, 4);
    assert.equal(options.fighterIds.length, 8);
    arenaManager.ResetArena();
    const arena = arenaManager.GetArena();
    arena.seed = seed;
    arena.state = 'finished';
    arenaManager.SaveArena('currentArena');
    return { state: 'finished' };
}

test('daily season resumes failed fights without rerunning completed fights and notifies errors', async t => {
    const guildId = createGuildId();
    const directories = getGuildDirectories(guildId);
    const originalRunCombat = localGameAdapter.RunCombat;
    const sentErrors = [];
    const errorChannel = {
        async send(message) {
            sentErrors.push(message);
        },
    };
    const client = { channels: { cache: new Map([['season-errors', errorChannel]]) } };
    const fightSeeds = [];
    let shouldFailSecondFight = true;
    let addedOutsideFighter = false;
    t.after(() => {
        localGameAdapter.RunCombat = originalRunCombat;
        removeGuildDirectories(directories);
    });
    prepareGuild(guildId);

    localGameAdapter.RunCombat = async (id, seed, options) => {
        assert.equal(id, guildId);
        fightSeeds.push(seed);
        if (shouldFailSecondFight && fightSeeds.length === 2) {
            throw new Error('test combat failure');
        }
        if (!addedOutsideFighter) {
            addedOutsideFighter = true;
            barracks.CreateFighter('Outside season fighter', '🐲', 3, { modifierMode: 'none' });
        }
        return completeMockFight(seed, options);
    };

    await assert.rejects(
        automatedSeason.RunDailyCycle(client, guildId, { random: () => 0 }),
        /test combat failure/,
    );
    const failedState = JSON.parse(fs.readFileSync(
        path.join(directories.season, 'automatedSeason.json'),
        'utf8',
    ));
    assert.equal(failedState.cycle.fightCount, 4);
    assert.equal(failedState.cycle.completedFights, 1);
    assert.equal(failedState.cycle.inProgressFight.number, 2);
    assert.equal(sentErrors.length, 1);
    assert.deepEqual(sentErrors[0].allowedMentions, { parse: [] });

    shouldFailSecondFight = false;
    const result = await automatedSeason.RunDailyCycle(client, guildId, { random: () => 0 });

    assert.equal(result.status, 'completed');
    assert.equal(result.fights, 4);
    const fightNumbers = fightSeeds.map(seed => seed.slice(seed.lastIndexOf('-') + 1));
    assert.equal(fightNumbers.filter(number => number === '1').length, 1);
    assert.equal(fightNumbers.filter(number => number === '2').length, 2);
    const completedState = JSON.parse(fs.readFileSync(
        path.join(directories.season, 'automatedSeason.json'),
        'utf8',
    ));
    assert.equal(completedState.completedDays, 1);
    assert.equal(completedState.cycle, null);
    assert.equal(completedState.completedSurveys.length, 1);
    const fighterHolder = guildData.runAutomatedSeason(guildId, () => barracks.GetFighterHolder());
    assert.ok(completedState.rosterIds.every(fighterId =>
        fighterHolder.allFighters[fighterId].baseModifierIds.length === 5,
    ));
    const outsideFighter = Object.values(fighterHolder.allFighters)
        .find(fighter => fighter.name === 'Outside season fighter');
    assert.equal(outsideFighter.baseModifierIds.length, 4);
    const normalState = guildData.run(guildId, () => ({
        fighterCount: Object.keys(barracks.GetFighterHolder().allFighters).length,
        arenaState: arenaManager.GetArena().state,
    }));
    assert.deepEqual(normalState, { fighterCount: 0, arenaState: 'initialisation' });
    assert.equal((await automatedSeason.RunDailyCycle(client, guildId)).status, 'already-completed');
});

test('daily season runs six fights at the upper random boundary', async t => {
    const guildId = createGuildId();
    const directories = getGuildDirectories(guildId);
    const originalRunCombat = localGameAdapter.RunCombat;
    let fightCount = 0;
    t.after(() => {
        localGameAdapter.RunCombat = originalRunCombat;
        removeGuildDirectories(directories);
    });
    prepareGuild(guildId);
    localGameAdapter.RunCombat = async (_id, seed, options) => {
        fightCount++;
        return completeMockFight(seed, options);
    };

    const result = await automatedSeason.RunDailyCycle(
        { channels: { cache: new Map(), fetch: async () => undefined } },
        guildId,
        { random: () => 0.999999 },
    );

    assert.equal(result.fights, 6);
    assert.equal(fightCount, 6);
});

test('completing seven daily cycles archives the old roster and starts eight new fighters', async t => {
    const guildId = createGuildId();
    const directories = getGuildDirectories(guildId);
    const originalRunCombat = localGameAdapter.RunCombat;
    t.after(() => {
        localGameAdapter.RunCombat = originalRunCombat;
        removeGuildDirectories(directories);
    });
    prepareGuild(guildId);
    localGameAdapter.RunCombat = async (_id, seed, options) => completeMockFight(seed, options);

    await automatedSeason.RunDailyCycle(
        { channels: { cache: new Map() } },
        guildId,
        { random: () => 0 },
    );
    const firstState = JSON.parse(fs.readFileSync(
        path.join(directories.season, 'automatedSeason.json'),
        'utf8',
    ));
    const priorCycleDate = new Date();
    priorCycleDate.setDate(priorCycleDate.getDate() - 1);
    const priorDate = `${priorCycleDate.getFullYear()}-${String(priorCycleDate.getMonth() + 1).padStart(2, '0')}-${String(priorCycleDate.getDate()).padStart(2, '0')}`;
    firstState.completedDays = 6;
    firstState.lastCycleDate = priorDate;
    firstState.lastRunDate = priorDate;
    fs.writeFileSync(
        path.join(directories.season, 'automatedSeason.json'),
        JSON.stringify(firstState, null, 4),
    );

    const result = await automatedSeason.RunDailyCycle(
        { channels: { cache: new Map() } },
        guildId,
        { random: () => 0 },
    );

    assert.equal(result.status, 'completed');
    assert.equal(result.seasonNumber, 2);
    const newState = JSON.parse(fs.readFileSync(
        path.join(directories.season, 'automatedSeason.json'),
        'utf8',
    ));
    const newFighters = JSON.parse(fs.readFileSync(
        path.join(directories.season, 'fighters.json'),
        'utf8',
    ));
    const archiveDirectory = path.join(
        directories.season,
        'archives',
        `season-0001-${firstState.seasonStartedAt}`,
    );
    const archivedFighters = JSON.parse(fs.readFileSync(
        path.join(archiveDirectory, 'fighters.json'),
        'utf8',
    ));

    assert.equal(newState.seasonNumber, 2);
    assert.equal(newState.completedDays, 0);
    assert.equal(newState.rosterIds.length, 8);
    assert.equal(Object.keys(newFighters.allFighters).length, 8);
    assert.ok(Object.values(newFighters.allFighters).every(fighter => fighter.automatedSeasonNumber === 2));
    assert.equal(Object.keys(archivedFighters.allFighters).length, 8);
    assert.equal(
        JSON.parse(fs.readFileSync(path.join(archiveDirectory, 'automatedSeason.json'), 'utf8')).completedDays,
        7,
    );
    assert.equal(
        (await automatedSeason.RunDailyCycle(
            { channels: { cache: new Map() } },
            guildId,
        )).status,
        'already-completed',
    );
    assert.equal(JSON.parse(fs.readFileSync(
        path.join(directories.season, 'automatedSeason.json'),
        'utf8',
    )).cycle, null);
});
