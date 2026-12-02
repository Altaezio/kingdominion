const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const guildData = require('../source/persistence/guildData.js');
const barracks = require('../source/fighters/barracks.js');
const arenaManager = require('../source/combat/arenaManager.js');
const userHandler = require('../source/fighters/userHandler.js');

test('guildData rejects access outside a guild and invalid guild identifiers', () => {
    assert.throws(() => guildData.getGuildId(), /outside a Discord guild context/);
    assert.throws(() => guildData.getFilePath('fighters.json'), /outside a Discord guild context/);
    assert.throws(() => guildData.getSettings(), /outside a Discord guild context/);
    assert.throws(() => guildData.run(undefined, () => {
        /* empty */
    }), /only be used in a Discord server/);
    assert.throws(() => guildData.run('', () => {
        /* empty */
    }), /only be used in a Discord server/);
    assert.throws(() => guildData.run('not-a-guild-id', () => {
        /* empty */
    }), /Invalid Discord guild ID/);
});

test('guildData initializes isolated default settings and persisted files', async t => {
    const guildId = `909${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    const result = await guildData.run(guildId, async () => {
        assert.equal(guildData.getGuildId(), guildId);
        await Promise.resolve();
        assert.equal(guildData.getGuildId(), guildId);

        const settings = guildData.getSettings();
        assert.deepEqual(settings, {
            locale: 'fr',
            emptyTile: '⬛',
            maxFightersPerUser: 1,
            automatedSeasonEnabled: false,
            automatedSeasonErrorChannelId: null,
        });
        assert.equal(guildData.getFilePath('custom.json'), path.join(guildDirectory, 'custom.json'));

        assert.deepEqual(
            JSON.parse(fs.readFileSync(path.join(guildDirectory, 'fighters.json'), 'utf8')),
            { allFighters: {}, nextId: 0 },
        );
        assert.deepEqual(
            JSON.parse(fs.readFileSync(path.join(guildDirectory, 'currentArena.json'), 'utf8')),
            {
                state: 'initialisation',
                turn: { number: 0, turnOrder: [], currentTurnTakerInd: 0 },
                paused: false,
                width: 5,
                height: 5,
                map: {},
                fighterData: {},
                log: [],
                eventHistory: [],
                summaryLog: [],
            },
        );
        assert.deepEqual(
            JSON.parse(fs.readFileSync(path.join(guildDirectory, 'users.json'), 'utf8')),
            { users: {}, nextUserNumber: 1 },
        );
        assert.equal(fs.existsSync(path.join(guildDirectory, 'modifierSurvey.json')), false);
        return 'guild callback result';
    });

    assert.equal(result, 'guild callback result');
});

test('automated season storage is isolated and nested guild access keeps its context', async t => {
    const guildId = `908${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const dataRoot = path.join(__dirname, '..', 'data');
    const guildDirectory = path.join(dataRoot, 'guilds', guildId);
    const seasonDirectory = path.join(dataRoot, 'automatedSeasons', guildId);
    t.after(() => {
        fs.rmSync(guildDirectory, { recursive: true, force: true });
        fs.rmSync(seasonDirectory, { recursive: true, force: true });
    });

    await guildData.run(guildId, async () => {
        const normalFighterPath = guildData.getFilePath('fighters.json');
        assert.equal(normalFighterPath, path.join(guildDirectory, 'fighters.json'));

        await guildData.runAutomatedSeason(guildId, async () => {
            const seasonFighterPath = guildData.getFilePath('fighters.json');
            assert.equal(seasonFighterPath, path.join(seasonDirectory, 'fighters.json'));
            assert.equal(guildData.getDataContextKey(), seasonDirectory);
            assert.equal(
                await guildData.run(guildId, () => guildData.getFilePath('fighters.json')),
                seasonFighterPath,
            );
        });

        assert.equal(guildData.getDataContextKey(), guildDirectory);
        assert.equal(guildData.getFilePath('fighters.json'), normalFighterPath);
    });
});

test('guildData migrates legacy settings, files, surveys, and users without touching real files', () => {
    const guildId = '123456789';
    const repoRoot = path.join(__dirname, '..');
    const dataRoot = path.join(repoRoot, 'data');
    const guildDirectory = path.join(dataRoot, 'guilds', guildId);
    const configPath = path.join(repoRoot, 'config.json');
    const legacySettingsPath = path.join(repoRoot, 'source', 'settings.json');
    const legacyFiles = {
        fighters: path.join(dataRoot, 'fighters.json'),
        currentArena: path.join(dataRoot, 'currentArena.json'),
        modifierSurvey: path.join(dataRoot, 'modifierSurvey.json'),
    };
    const migratedSettings = {
        locale: 'en',
        emptyTile: '.',
        maxFightersPerUser: 3,
        reportChannelId: 'legacy-report',
    };
    const legacyFighters = { allFighters: { '0': { id: 0, name: 'Legacy fighter' } }, nextId: 1 };
    const legacyArena = { state: 'finished', width: 7, height: 7, map: {} };
    const legacySurvey = { id: 'legacy-survey', status: 'open' };
    const legacyConfig = {
        guildId,
        users: { 'discord-user': { id: 9, name: 'Legacy player' } },
        nextUserNumber: 10,
    };
    const virtualFiles = new Map([
        [path.resolve(configPath), JSON.stringify(legacyConfig)],
        [path.resolve(legacySettingsPath), JSON.stringify(migratedSettings)],
        [path.resolve(legacyFiles.fighters), JSON.stringify(legacyFighters)],
        [path.resolve(legacyFiles.currentArena), JSON.stringify(legacyArena)],
        [path.resolve(legacyFiles.modifierSurvey), JSON.stringify(legacySurvey)],
    ]);
    const copiedFiles = [];
    const originalFs = {
        existsSync: fs.existsSync,
        readFileSync: fs.readFileSync,
        mkdirSync: fs.mkdirSync,
        writeFileSync: fs.writeFileSync,
        copyFileSync: fs.copyFileSync,
    };
    fs.existsSync = filePath => virtualFiles.has(path.resolve(filePath));
    fs.readFileSync = (filePath, encoding) => {
        const content = virtualFiles.get(path.resolve(filePath));
        if (content === undefined) {
            throw new Error(`No virtual file at ${filePath}`);
        }
        return encoding ? content : Buffer.from(content);
    };
    fs.mkdirSync = () => {
        /* empty */
    };
    fs.writeFileSync = (filePath, content) => {
        virtualFiles.set(path.resolve(filePath), String(content));
    };
    fs.copyFileSync = (sourcePath, destinationPath) => {
        const source = path.resolve(sourcePath);
        const destination = path.resolve(destinationPath);
        const content = virtualFiles.get(source);
        if (content === undefined) {
            throw new Error(`No virtual source file at ${sourcePath}`);
        }
        virtualFiles.set(destination, content);
        copiedFiles.push([source, destination]);
    };

    try {
        guildData.run(guildId, () => {
            assert.equal(guildData.getGuildId(), guildId);
            assert.deepEqual(guildData.getSettings(), migratedSettings);
            assert.deepEqual(
                JSON.parse(fs.readFileSync(path.join(guildDirectory, 'fighters.json'), 'utf8')),
                legacyFighters,
            );
            assert.deepEqual(
                JSON.parse(fs.readFileSync(path.join(guildDirectory, 'currentArena.json'), 'utf8')),
                legacyArena,
            );
            assert.deepEqual(
                JSON.parse(fs.readFileSync(path.join(guildDirectory, 'modifierSurvey.json'), 'utf8')),
                legacySurvey,
            );
            assert.deepEqual(
                JSON.parse(fs.readFileSync(path.join(guildDirectory, 'users.json'), 'utf8')),
                { users: legacyConfig.users, nextUserNumber: legacyConfig.nextUserNumber },
            );
        });

        assert.deepEqual(copiedFiles, [
            [path.resolve(legacyFiles.fighters), path.resolve(path.join(guildDirectory, 'fighters.json'))],
            [path.resolve(legacyFiles.currentArena), path.resolve(path.join(guildDirectory, 'currentArena.json'))],
            [path.resolve(legacyFiles.modifierSurvey), path.resolve(path.join(guildDirectory, 'modifierSurvey.json'))],
        ]);
    }
    finally {
        fs.existsSync = originalFs.existsSync;
        fs.readFileSync = originalFs.readFileSync;
        fs.mkdirSync = originalFs.mkdirSync;
        fs.writeFileSync = originalFs.writeFileSync;
        fs.copyFileSync = originalFs.copyFileSync;
    }
});

test('guild fighter and arena state stays isolated', t => {
    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildA = `900${suffix}`;
    const guildB = `901${suffix}`;
    const guildDirectoryA = path.join(__dirname, '..', 'data', 'guilds', guildA);
    const guildDirectoryB = path.join(__dirname, '..', 'data', 'guilds', guildB);
    t.after(() => {
        fs.rmSync(guildDirectoryA, { recursive: true, force: true });
        fs.rmSync(guildDirectoryB, { recursive: true, force: true });
    });

    guildData.run(guildA, () => {
        barracks.LoadAllFighters();
        const fighterHolder = barracks.GetFighterHolder();
        fighterHolder.allFighters['0'] = { id: 0, name: 'Guild A fighter' };
        fighterHolder.nextId = 1;
        barracks.SaveFighters();
        userHandler.GetLocalUserByDiscordUser({ id: '1001', globalName: 'Guild A', username: 'guild-a' });

        arenaManager.ResetArena();
        arenaManager.GetArena().state = 'battling';
        arenaManager.SaveArena('currentArena');
    });

    guildData.run(guildB, () => {
        barracks.LoadAllFighters();
        assert.deepEqual(barracks.GetFighterHolder().allFighters, {});
        userHandler.GetLocalUserByDiscordUser({ id: '1002', globalName: 'Guild B', username: 'guild-b' });
        assert.deepEqual(Object.keys(userHandler.GetConfig().users), ['1002']);
        assert.equal(arenaManager.GetArena().state, 'initialisation');
    });

    guildData.run(guildA, () => {
        assert.equal(barracks.GetFighterHolder().allFighters['0'].name, 'Guild A fighter');
        assert.deepEqual(Object.keys(userHandler.GetConfig().users), ['1001']);
        assert.equal(arenaManager.GetArena().state, 'battling');
    });
});
