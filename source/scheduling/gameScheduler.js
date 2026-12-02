const schedule = require('node-schedule');
const guildData = require('../persistence/guildData.js');
const discordGameAdapter = require('../discord/discordGameAdapter.js');
const automatedSeason = require('../combat/automatedSeason.js');

async function startModifierSurvey(client, surveyChannelId) {
    const surveyManager = require('../modifiers/modifierSurvey.js');
    const modifierManager = require('../modifiers/modifierManager.js');
    const channel = client.channels.cache.get(surveyChannelId);
    if (!channel) {
        return;
    }

    modifierManager.LoadModifiers();
    try {
        await surveyManager.StartSurvey(channel, modifierManager);
    }
    catch (error) {
        console.error(error.message);
    }
}

async function closeModifierSurvey(client) {
    const surveyManager = require('../modifiers/modifierSurvey.js');
    const barracks = require('../fighters/barracks.js');
    const modifierManager = require('../modifiers/modifierManager.js');
    const { surveyChannelId } = guildData.getSettings();
    const survey = surveyManager.GetCurrentSurvey();
    if (!survey || survey.status !== 'open') {
        return;
    }

    barracks.LoadAllFighters();
    modifierManager.LoadModifiers();
    const channel = client.channels.cache.get(survey.channelId) ?? client.channels.cache.get(surveyChannelId);
    const result = await surveyManager.CloseSurvey(barracks, modifierManager, channel);
    if (!result) {
        return;
    }

    console.log(`Modifier survey closed: ${result.appliedModifiers.length} modifiers applied`);
}

module.exports = {
    ScheduleGuildGame(client, guildId, settings, defaultChannelId) {
        const runningGameJobName = `runningGame:${guildId}`;
        if (schedule.scheduledJobs[runningGameJobName]) {
            return false;
        }

        const getCombatChannel = (settingName) => {
            const channelId = settings[settingName] ?? defaultChannelId;
            const channel = client.channels.cache.get(channelId);
            if (!channel) {
                throw new Error(`Combat log channel '${channelId}' (${settingName}) is unavailable`);
            }
            return channel;
        };
        const combatChannels = {
            detail: getCombatChannel('detailedLogsChannelId'),
            important: getCombatChannel('importantLogsChannelId'),
            summary: getCombatChannel('reportChannelId'),
        };
        const surveyChannelId = settings.surveyChannelId ?? defaultChannelId;

        schedule.scheduleJob(runningGameJobName, '0 9 * * 1-5', async () => {
            await guildData.run(guildId, () => discordGameAdapter.RunCombat(combatChannels, undefined, {
                turnDelaySeconds: 30 * 60,
                actionDelaySeconds: 30,
            }));
        });

        schedule.scheduleJob(`startModifierSurvey:${guildId}`, '0 10 * * 6', async () => {
            await guildData.run(guildId, () => startModifierSurvey(client, surveyChannelId));
        });

        schedule.scheduleJob(`closeModifierSurvey:${guildId}`, '0 20 * * 0', async () => {
            await guildData.run(guildId, () => closeModifierSurvey(client));
        });
        return true;
    },

    ScheduleAutomatedSeason(client, guildId, settings) {
        if (settings.automatedSeasonEnabled !== true) {
            return false;
        }
        if (typeof settings.automatedSeasonErrorChannelId !== 'string' ||
			settings.automatedSeasonErrorChannelId.length === 0) {
            throw new Error('automatedSeasonErrorChannelId must be configured for automated seasons');
        }

        const jobName = `automatedSeason:${guildId}`;
        if (schedule.scheduledJobs[jobName]) {
            return false;
        }

        schedule.scheduleJob(jobName, '0 9 * * *', async () => {
            try {
                await automatedSeason.RunDailyCycle(client, guildId);
            }
            catch (error) {
                console.error(`Automated season failed for guild ${guildId}:`, error);
            }
        });
        return true;
    },
};
