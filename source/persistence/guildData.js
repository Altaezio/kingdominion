const { AsyncLocalStorage } = require('node:async_hooks');
const fs = require('node:fs');
const path = require('node:path');

const guildContext = new AsyncLocalStorage();
const dataRoot = path.join(__dirname, '..', '..', 'data');
const guildsRoot = path.join(dataRoot, 'guilds');
const automatedSeasonsRoot = path.join(dataRoot, 'automatedSeasons');
const configPath = path.join(__dirname, '..', '..', 'config.json');
const defaultSettings = require('../../settings.json');

function createEmptyArena() {
    return {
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
    };
}

function getGuildId() {
    const context = guildContext.getStore();
    const guildId = context && typeof context === 'object' ? context.guildId : context;
    if (!guildId) {
        throw new Error('Guild data accessed outside a Discord guild context');
    }
    return guildId;
}

function getGuildDirectory(guildId = getGuildId()) {
    if (!/^\d+$/.test(guildId)) {
        throw new Error(`Invalid Discord guild ID: ${guildId}`);
    }
    const context = guildContext.getStore();
    if (context && typeof context === 'object' && context.guildId === guildId) {
        return context.directory;
    }
    return path.join(guildsRoot, guildId);
}

function ensureGuildData(guildId = getGuildId(), guildDirectory = getGuildDirectory(guildId)) {
    if (!/^\d+$/.test(guildId)) {
        throw new Error(`Invalid Discord guild ID: ${guildId}`);
    }
    fs.mkdirSync(guildDirectory, { recursive: true });

    const config = fs.existsSync(configPath)
        ? JSON.parse(fs.readFileSync(configPath, 'utf8'))
        : {};
    const isLegacyGuild = guildDirectory === path.join(guildsRoot, guildId) && guildId === config.guildId;
    const settingsPath = path.join(guildDirectory, 'settings.json');
    if (!fs.existsSync(settingsPath)) {
        const settings = isLegacyGuild
            ? JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'settings.json'), 'utf8'))
            : {
                locale: defaultSettings.locale,
                emptyTile: defaultSettings.emptyTile,
                maxFightersPerUser: defaultSettings.maxFightersPerUser,
                automatedSeasonEnabled: defaultSettings.automatedSeasonEnabled,
                automatedSeasonErrorChannelId: defaultSettings.automatedSeasonErrorChannelId,
            };
        fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 4));
    }

    const legacyFiles = {
        fighters: { filename: 'fighters.json', fallback: { allFighters: {}, nextId: 0 } },
        currentArena: { filename: 'currentArena.json', fallback: createEmptyArena() },
    };
    for (const { filename, fallback } of Object.values(legacyFiles)) {
        const destination = path.join(guildDirectory, filename);
        if (fs.existsSync(destination)) {
            continue;
        }
        const legacyPath = path.join(dataRoot, filename);
        if (isLegacyGuild && fs.existsSync(legacyPath)) {
            fs.copyFileSync(legacyPath, destination);
        }
        else if (fallback !== undefined) {
            fs.writeFileSync(destination, JSON.stringify(fallback, null, 4));
        }
    }

    const surveyPath = path.join(guildDirectory, 'modifierSurvey.json');
    const legacySurveyPath = path.join(dataRoot, 'modifierSurvey.json');
    if (isLegacyGuild && !fs.existsSync(surveyPath) && fs.existsSync(legacySurveyPath)) {
        fs.copyFileSync(legacySurveyPath, surveyPath);
    }

    const usersPath = path.join(guildDirectory, 'users.json');
    if (!fs.existsSync(usersPath)) {
        const users = isLegacyGuild && config.users
            ? { users: config.users, nextUserNumber: config.nextUserNumber ?? 1 }
            : { users: {}, nextUserNumber: 1 };
        fs.writeFileSync(usersPath, JSON.stringify(users, null, 4));
    }

    return guildDirectory;
}

module.exports = {
    run(guildId, callback) {
        if (!guildId) {
            throw new Error('This command can only be used in a Discord server');
        }
        const currentContext = guildContext.getStore();
        const directory = currentContext && typeof currentContext === 'object' &&
			currentContext.guildId === guildId
            ? currentContext.directory
            : path.join(guildsRoot, guildId);
        ensureGuildData(guildId, directory);
        return guildContext.run({ guildId, directory }, callback);
    },

    runAutomatedSeason(guildId, callback) {
        if (!guildId) {
            throw new Error('This command can only be used in a Discord server');
        }
        const directory = path.join(automatedSeasonsRoot, guildId);
        ensureGuildData(guildId, directory);
        return guildContext.run({ guildId, directory }, callback);
    },

    getGuildId,

    getDataContextKey() {
        return getGuildDirectory();
    },

    getFilePath(filename) {
        return path.join(ensureGuildData(), filename);
    },

    getSettings() {
        const guildSettingsPath = this.getFilePath('settings.json');
        return JSON.parse(fs.readFileSync(guildSettingsPath, 'utf8'));
    },
};
