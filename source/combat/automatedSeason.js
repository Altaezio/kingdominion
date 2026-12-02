const fs = require('node:fs');
const path = require('node:path');
const guildData = require('../persistence/guildData.js');
const barracks = require('../fighters/barracks.js');
const arenaManager = require('./arenaManager.js');
const localGameAdapter = require('./localGameAdapter.js');
const modifierManager = require('../modifiers/modifierManager.js');
const surveyManager = require('../modifiers/modifierSurvey.js');

const fightsPerDay = { minimum: 4, maximum: 6 };
const daysPerSeason = 7;
const fightersPerTeam = 4;
const surveyModifierCount = 5;
const activeRuns = new Set();

function getLocalDate() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getSeasonDirectory() {
    return path.dirname(guildData.getFilePath('automatedSeason.json'));
}

function getSeasonStatePath() {
    return guildData.getFilePath('automatedSeason.json');
}

function saveSeasonState(state) {
    fs.writeFileSync(getSeasonStatePath(), JSON.stringify(state, null, 4));
}

function loadSeasonState() {
    const statePath = getSeasonStatePath();
    if (!fs.existsSync(statePath)) {
        return undefined;
    }

    const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    if (!state || state.version !== 1 || !Number.isInteger(state.seasonNumber) ||
		!Number.isInteger(state.completedDays) || !Array.isArray(state.rosterIds)) {
        throw new Error('automatedSeason.json contains an invalid season state');
    }
    if (state.cycle !== null && state.cycle !== undefined &&
		(!Number.isInteger(state.cycle.fightCount) ||
			!Number.isInteger(state.cycle.completedFights) ||
			typeof state.cycle.date !== 'string')) {
        throw new Error('automatedSeason.json contains an invalid daily cycle');
    }
    state.cycle ??= null;
    state.lastRunDate ??= null;
    state.completedSurveys ??= [];
    return state;
}

function archiveFiles(archiveName, { overwrite = false } = {}) {
    const guildDirectory = getSeasonDirectory();
    const archiveDirectory = path.join(guildDirectory, 'archives', archiveName);
    fs.mkdirSync(path.dirname(archiveDirectory), { recursive: true });
    if (fs.existsSync(archiveDirectory) && !overwrite) {
        throw new Error(`Automated season archive already exists: ${archiveName}`);
    }
    fs.mkdirSync(archiveDirectory, { recursive: overwrite });

    for (const filename of [
        'fighters.json',
        'currentArena.json',
        'modifierSurvey.json',
        'modifierSurveyHistory.json',
        'surveyableModifierIds.json',
        'automatedSeason.json',
    ]) {
        const sourcePath = path.join(guildDirectory, filename);
        if (fs.existsSync(sourcePath)) {
            fs.copyFileSync(sourcePath, path.join(archiveDirectory, filename));
        }
    }
    return archiveDirectory;
}

function resetSeasonData() {
    const fighterHolder = barracks.GetFighterHolder();
    fighterHolder.allFighters = {};
    barracks.SaveFighters();
    arenaManager.ResetArena();

    const guildDirectory = getSeasonDirectory();
    fs.writeFileSync(
        path.join(guildDirectory, 'modifierSurveyHistory.json'),
        JSON.stringify({ surveys: [], consumedModifierIds: [] }, null, 4),
    );
    fs.writeFileSync(path.join(guildDirectory, 'surveyableModifierIds.json'), '[]');
    const activeSurveyPath = path.join(guildDirectory, 'modifierSurvey.json');
    if (fs.existsSync(activeSurveyPath)) {
        fs.unlinkSync(activeSurveyPath);
    }
}

function createSeasonState(seasonNumber, date) {
    return {
        version: 1,
        seasonNumber,
        seasonStartedAt: date,
        completedDays: 0,
        lastCycleDate: null,
        lastRunDate: null,
        rosterIds: [],
        completedSurveys: [],
        cycle: null,
    };
}

function ensureRoster(state) {
    modifierManager.LoadModifiers();
    barracks.LoadAllFighters();
    const fighterHolder = barracks.GetFighterHolder();

    for (let team = 1; team <= 2; team++) {
        for (let slot = 1; slot <= fightersPerTeam; slot++) {
            const name = `Season ${state.seasonNumber} Team ${team} Fighter ${slot}`;
            let fighter = Object.values(fighterHolder.allFighters)
                .find(candidate => candidate.name === name);
            if (!fighter) {
                fighter = barracks.CreateFighter(name, team === 1 ? '⚔️' : '🛡️', team, {
                    modifierMode: 'none',
                });
            }
            if (fighter.automatedSeasonNumber !== state.seasonNumber ||
				fighter.automatedTeam !== team || fighter.automatedSlot !== slot) {
                fighter.automatedSeasonNumber = state.seasonNumber;
                fighter.automatedTeam = team;
                fighter.automatedSlot = slot;
                barracks.SaveFighters();
            }
            if (!state.rosterIds.includes(String(fighter.id))) {
                state.rosterIds.push(String(fighter.id));
                saveSeasonState(state);
            }
        }
    }
}

function getFightCount(random) {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
        throw new RangeError('Random source must return a value in the range [0, 1)');
    }
    return fightsPerDay.minimum + Math.floor(value * (fightsPerDay.maximum - fightsPerDay.minimum + 1));
}

function createDailyCycle(state, date, random) {
    state.cycle = {
        date,
        fightCount: getFightCount(random),
        completedFights: 0,
        inProgressFight: null,
        surveyStatus: 'pending',
        surveyId: null,
    };
    saveSeasonState(state);
}

async function runFight(clientGuildId, state) {
    const cycle = state.cycle;
    const fightNumber = cycle.completedFights + 1;
    let pendingFight = cycle.inProgressFight;
    if (!pendingFight) {
        pendingFight = {
            number: fightNumber,
            seed: `automated-season-${state.seasonNumber}-${cycle.date}-${fightNumber}`,
        };
        cycle.inProgressFight = pendingFight;
        saveSeasonState(state);
    }
    if (pendingFight.number !== fightNumber) {
        throw new Error('Automated season fight progress is inconsistent');
    }

    let arena = arenaManager.GetArena();
    if (arena.seed === pendingFight.seed && arena.state === 'finished') {
        cycle.completedFights = fightNumber;
        cycle.inProgressFight = null;
        saveSeasonState(state);
        return;
    }
    if (arena.state === 'battling' && arena.seed !== pendingFight.seed) {
        throw new Error('A different combat is already in progress; automated season will not replace it');
    }

    const result = await localGameAdapter.RunCombat(
        clientGuildId,
        arena.state === 'battling' ? undefined : pendingFight.seed,
        {
            resumePaused: arena.state === 'battling',
            turnDelaySeconds: 0,
            actionDelaySeconds: 0,
            maxFightersPerUser: fightersPerTeam,
            fighterIds: state.rosterIds,
        },
    );
    arena = arenaManager.GetArena();
    if (result.state !== 'finished' || arena.paused || arena.seed !== pendingFight.seed) {
        throw new Error(`Automated season fight ${fightNumber} did not finish successfully`);
    }

    cycle.completedFights = fightNumber;
    cycle.inProgressFight = null;
    saveSeasonState(state);
}

function markSurveyComplete(state, survey) {
    const cycle = state.cycle;
    if (!state.completedSurveys.some(completedSurvey => completedSurvey.id === survey.id)) {
        state.completedSurveys.push({
            date: cycle.date,
            id: survey.id,
            modifierIds: [...survey.modifierIds],
            autoAssignments: { ...(survey.autoAssignments ?? {}) },
        });
    }
    cycle.surveyStatus = 'completed';
    cycle.surveyId = survey.id;
    saveSeasonState(state);
}

async function runDailySurvey(state, random) {
    const cycle = state.cycle;
    const surveyId = `automated-season-${state.seasonNumber}-${cycle.date}`;
    let survey = surveyManager.GetCurrentSurvey();

    if (survey?.id === surveyId && survey.status === 'closed') {
        markSurveyComplete(state, survey);
        return;
    }
    if (survey?.status === 'open' && survey.id !== surveyId) {
        throw new Error('Another modifier survey is open; automated season will not replace it');
    }

    if (survey?.id !== surveyId) {
        cycle.surveyStatus = 'creating';
        cycle.surveyId = surveyId;
        saveSeasonState(state);
        modifierManager.LoadModifiers();
        const modifierIds = modifierManager
            .SelectRandomModifiersForSurvey(surveyModifierCount, random)
            .map(modifier => modifier.id);
        survey = surveyManager.CreateSurvey(modifierIds, surveyId);
    }

    cycle.surveyStatus = 'closing';
    cycle.surveyId = surveyId;
    saveSeasonState(state);
    modifierManager.LoadModifiers();
    await surveyManager.CloseSurvey(barracks, modifierManager, undefined, {
        random,
        recordHistory: false,
        fighterIds: state.rosterIds,
    });

    survey = surveyManager.GetCurrentSurvey();
    if (!survey || survey.id !== surveyId || survey.status !== 'closed') {
        throw new Error('Automated season survey did not close successfully');
    }
    markSurveyComplete(state, survey);
}

function rollOverSeason(state, date) {
    const archiveName = `season-${String(state.seasonNumber).padStart(4, '0')}-${state.seasonStartedAt}`;
    state.rollover ??= { archiveName, status: 'archiving' };
    if (state.rollover.archiveName !== archiveName) {
        throw new Error('Automated season rollover archive does not match the current season');
    }
    if (state.rollover.status === 'archiving') {
        archiveFiles(archiveName, { overwrite: true });
        state.rollover.status = 'archived';
        saveSeasonState(state);
    }
    else if (state.rollover.status !== 'archived') {
        throw new Error('Automated season rollover has an invalid status');
    }
    else if (!fs.existsSync(path.join(getSeasonDirectory(), 'archives', archiveName))) {
        throw new Error(`Automated season archive is missing: ${archiveName}`);
    }
    resetSeasonData();
    const nextState = createSeasonState(state.seasonNumber + 1, date);
    nextState.lastRunDate = state.lastRunDate ?? date;
    saveSeasonState(nextState);
    ensureRoster(nextState);
    return nextState;
}

async function notifyFailure(client, guildId, settings, error) {
    const channelId = settings.automatedSeasonErrorChannelId;
    try {
        if (typeof channelId !== 'string' || channelId.length === 0) {
            throw new Error('automatedSeasonErrorChannelId must be configured');
        }
        let channel = client.channels.cache.get(channelId);
        if (!channel) {
            channel = await client.channels.fetch(channelId);
        }
        if (!channel || typeof channel.send !== 'function') {
            throw new Error(`Automated season error channel '${channelId}' is unavailable`);
        }
        const details = String(error?.stack ?? error).slice(0, 1500);
        await channel.send({
            content: `Automated season failed for guild ${guildId}:\n\`\`\`\n${details}\n\`\`\``,
            allowedMentions: { parse: [] },
        });
    }
    catch (deliveryError) {
        console.error(`Automated season error for guild ${guildId}:`, error);
        console.error(`Failed to deliver automated season error for guild ${guildId}:`, deliveryError);
    }
}

async function runDailyCycle(_client, guildId, random) {
    const today = getLocalDate();
    let state = loadSeasonState();
    barracks.LoadAllFighters();
    if (!state) {
        archiveFiles(`preseason-${today}-${Date.now()}`);
        resetSeasonData();
        state = createSeasonState(1, today);
        saveSeasonState(state);
    }
    if (state.completedDays >= daysPerSeason) {
        state = rollOverSeason(state, today);
    }
    ensureRoster(state);

    if (state.cycle === null) {
        if (state.lastRunDate === today) {
            return { status: 'already-completed', date: today };
        }
        createDailyCycle(state, today, random);
    }

    while (state.cycle.completedFights < state.cycle.fightCount) {
        await runFight(guildId, state);
    }

    if (state.cycle.surveyStatus !== 'completed') {
        await runDailySurvey(state, random);
    }

    state.completedDays++;
    state.lastCycleDate = state.cycle.date;
    state.lastRunDate = today;
    const completedCycle = { ...state.cycle, seasonNumber: state.seasonNumber };
    state.cycle = null;
    saveSeasonState(state);
    if (state.completedDays === daysPerSeason) {
        state = rollOverSeason(state, today);
    }

    return {
        status: 'completed',
        date: completedCycle.date,
        fights: completedCycle.completedFights,
        seasonNumber: state.seasonNumber,
    };
}

module.exports = {
    RunDailyCycle(client, guildId, { random = Math.random } = {}) {
        if (typeof random !== 'function') {
            throw new TypeError('random must be a function');
        }
        if (activeRuns.has(guildId)) {
            throw new Error(`Automated season is already running for guild ${guildId}`);
        }
        const hostSettings = guildData.run(guildId, () => guildData.getSettings());
        activeRuns.add(guildId);
        let run;
        try {
            run = guildData.runAutomatedSeason(guildId, () => runDailyCycle(client, guildId, random));
        }
        catch (error) {
            activeRuns.delete(guildId);
            return notifyFailure(client, guildId, hostSettings, error).then(() => {
                throw error;
            });
        }
        return Promise.resolve(run)
            .catch(async error => {
                await notifyFailure(client, guildId, hostSettings, error);
                throw error;
            })
            .finally(() => activeRuns.delete(guildId));
    },
};
