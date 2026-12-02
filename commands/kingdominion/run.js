const { SlashCommandBuilder } = require('discord.js');
const guildData = require('../../source/persistence/guildData.js');
const gameScheduler = require('../../source/scheduling/gameScheduler.js');
const { Text } = require('../../source/discord/commandLocalizations.js');

module.exports = {
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('run')
        .setDescription('Commence les jeux !'),
    async execute(interaction) {
        const scheduled = gameScheduler.ScheduleGuildGame(
            interaction.client,
            guildData.getGuildId(),
            guildData.getSettings(),
            interaction.channelId,
        );
        await interaction.reply({
            content: Text(interaction, 'run', scheduled ? 'scheduling' : 'alreadyScheduled'),
        });
    },
};
