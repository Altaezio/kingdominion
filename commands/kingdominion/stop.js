const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const schedule = require('node-schedule');
const guildData = require('../../source/persistence/guildData.js');

module.exports = {
    category: 'kingdominion',
    data: new SlashCommandBuilder()
        .setName('stop')
        .setDescription('Arrête complêtement le combat en cours')
        .addBooleanOption(option =>
            option.setName('stop-all')
                .setDescription('Option pour arrêter le jeu entier (default False)')
        ),
    async execute(interaction) {
        await interaction.deferReply();
        const { Text } = require('../../source/discord/commandLocalizations.js');

        const stopAll = interaction.options.getBoolean('stop-all') ?? false;

        const arenaManager = require('../../source/combat/arenaManager.js');
        const arena = arenaManager.GetArena();

        if (!stopAll) {
            const currentTime = new Date();
            console.log('[' + currentTime.toLocaleString('fr-FR') + `]: Stopping the current fight`);

            arenaManager.SetState('finished');
            arenaManager.SaveArena(`${currentTime.toLocaleDateString('fr-FR').replaceAll('/', '-')}_currentArena`);
            arenaManager.ResetArena();
            await interaction.editReply({ content: Text(interaction, 'stop', 'stopped') });
        }
        else {
            const currentTime = new Date();
            console.log('[' + currentTime.toLocaleString('fr-FR') + `]: Stopping the entire game`);

            const canceled = schedule.cancelJob(`runningGame:${guildData.getGuildId()}`);
            if (!canceled) {
                console.error('[' + currentTime.toLocaleString('fr-FR') + `]: Game not stopped`);
                await interaction.editReply({ content: Text(interaction, 'stop', 'failed') });
            }
            else {
                await interaction.editReply({ content: Text(interaction, 'stop', 'gameStopped') });
            }
            arenaManager.SaveArena('currentArena');
        }
    },
};