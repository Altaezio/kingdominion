const { SlashCommandBuilder, MessageFlags } = require('discord.js');

module.exports = {
    category: 'kingdominion',
    data: new SlashCommandBuilder()
        .setName('fighter-info')
        .setDescription('Donne les info sur ton combattant')
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Le nom de ton combattant')
                .setMinLength(3)
                .setAutocomplete(true)
                .setRequired(true),
        )
        .addBooleanOption(option =>
            option.setName('in-combat')
                .setDescription('Afficher les modificateurs du combat en cours (par défaut si un combat est en cours)'),
        ),
    async execute(interaction) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const barracks = require('../../source/fighters/barracks.js');
        const arenaManager = require('../../source/combat/arenaManager.js');
        const userHandler = require('../../source/fighters/userHandler.js');
        const modifierManager = require('../../source/modifiers/modifierManager.js');
        const modifierLocalizations = require('../../source/modifiers/modifierLocalizations.js');
        const { Text } = require('../../source/discord/commandLocalizations.js');

        const fighterName = interaction.options.getString('name');
        const fighter = barracks.GetFighterByName(fighterName);
        if (!fighter) {
            await interaction.editReply({ content: Text(interaction, 'fighter-info', 'fighterNotFound', { fighterName }) });
            return;
        }

        const arena = arenaManager.GetArena();
        const combatInfo = interaction.options.getBoolean('in-combat') ?? arena?.state === 'battling';
        if (combatInfo && !arena) {
            console.error('No arena loaded');
            await interaction.editReply({ content: Text(interaction, 'fighter-info', 'noArena') });
            return;
        }

        let fighterData;
        if (combatInfo && !Object.prototype.hasOwnProperty.call(arena.fighterData, fighter.id)) {
            console.error(`Arena doesn't have data for ${fighterName}`);
            await interaction.editReply({ content: Text(interaction, 'fighter-info', 'fighterNotInArena', { fighterName }) });
            return;
        }
        if (combatInfo) {
            fighterData = arena.fighterData[fighter.id];
        }

        const user = userHandler.GetLocalUserByLocalId(fighter.userLocalId);
        if (!user) {
            await interaction.editReply({ content: Text(interaction, 'fighter-info', 'userNotFound', { userId: fighter.userLocalId }) });
            return;
        }

        const modifiers = modifierManager.GetModifiers();
        if (!modifiers) {
            await interaction.editReply({ content: Text(interaction, 'fighter-info', 'noModifier') });
            return;
        }


        let modifiersText;
        let modifierIds;
        if (combatInfo && fighterData) {
            modifiersText = Text(interaction, 'fighter-info', 'currentCount', { count: fighterData.modifierIds.length });
            modifierIds = fighterData.modifierIds;
        }
        else {
            modifiersText = Text(interaction, 'fighter-info', 'baseCount', { count: fighter.baseModifierIds.length });
            modifierIds = fighter.baseModifierIds;
        }

        modifierIds.forEach(modId => {
            const mod = modifiers[modId];
            modifiersText = modifiersText.concat(`\n - **${modifierLocalizations.GetName(mod.id, interaction.locale)}** (*${mod.type}*), ${modifierLocalizations.GetDescription(mod.id, interaction.locale)}.`);
            if ((combatInfo && fighterData && Object.hasOwn(fighterData.modifierData, mod.id) ||
                !combatInfo && Object.hasOwn(fighter.baseModifierData, mod.id))) {

                let dataKeys;
                if (combatInfo && fighterData) {
                    dataKeys = Object.keys(fighterData.modifierData[mod.id]);
                }
                else {
                    dataKeys = Object.keys(fighter.baseModifierData[mod.id]);
                }
                if (dataKeys.length > 0) {
                    modifiersText = modifiersText.concat(' __Data__');
                    dataKeys.forEach(key => {
                        if (combatInfo && fighterData) {
                            modifiersText = modifiersText.concat(` ${key}: **${fighterData.modifierData[mod.id][key]}**.`);
                        }
                        else {
                            modifiersText = modifiersText.concat(` ${key}: **${fighter.baseModifierData[mod.id][key]}**.`);
                        }
                    });
                }
            }
        });
        let msg = `${fighter.icon}\n${Text(interaction, 'fighter-info', 'name')} : **${fighter.name}**\n${Text(interaction, 'fighter-info', 'player')} : **${user.name}**\n${Text(interaction, 'fighter-info', 'wins')} : **${fighter.wins ?? 0}**\n${Text(interaction, 'fighter-info', 'losses')} : **${fighter.losses ?? 0}**\n${Text(interaction, 'fighter-info', 'kills')} : **${fighter.kills ?? 0}**\n${modifiersText}`;
        if (combatInfo && fighterData && fighterData.isOutOfCombat) {
            msg = `${Text(interaction, 'fighter-info', 'outOfCombat')}\n${msg}`;
        }
        await interaction.editReply({ content: msg });
    },
    async autocomplete(interaction) {
        const barracks = require('../../source/fighters/barracks.js');
        const userHandler = require('../../source/fighters/userHandler.js');
        const focusedValue = interaction.options.getFocused().toLocaleLowerCase();
        const user = userHandler.GetLocalUserByDiscordId(interaction.user.id);
        const choices = barracks.GetFightersForAutocomplete(user?.id, focusedValue)
            .slice(0, 25)
            .map(fighter => ({
                name: `${fighter.icon} ${fighter.name}`,
                value: fighter.name,
            }));
        await interaction.respond(choices);
    },
};
