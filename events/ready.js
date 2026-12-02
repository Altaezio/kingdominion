const { Events } = require('discord.js');
const gameScheduler = require('../source/scheduling/gameScheduler.js');
const guildData = require('../source/persistence/guildData.js');

module.exports = {
    name: Events.ClientReady,
    once: true,
    execute(client) {
        const currentTime = new Date();
        console.log(`[${currentTime.toLocaleString('fr-FR')}] Ready! logged in as ${client.user.tag}`);
        for (const guild of client.guilds.cache.values()) {
            try {
                guildData.run(guild.id, () => {
                    const settings = guildData.getSettings();
                    if (settings.automatedSeasonEnabled === true) {
                        gameScheduler.ScheduleAutomatedSeason(client, guild.id, settings);
                    }
                });
                console.log(`[${currentTime.toLocaleString('fr-FR')}] Scheduled automated seasons in ${guild.name}`);
            }
            catch (error) {
                console.error(`Unable to schedule automated season for guild ${guild.id}:`, error);
            }
        }
    },
};