const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const crypto = require('node:crypto');
const discordGameAdapter = require('../../source/discord/discordGameAdapter.js');

function seededRandom(seed) {
    const hash = crypto.createHash('sha256').update(String(seed)).digest();
    let state = hash.readUInt32LE(0) || 1;
    return () => {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        return state / 0x100000000;
    };
}

function resolveConfiguration(interaction) {
    const getInteger = name => typeof interaction.options?.getInteger === 'function'
        ? interaction.options.getInteger(name)
        : null;
    const getBoolean = name => typeof interaction.options?.getBoolean === 'function'
        ? interaction.options.getBoolean(name)
        : null;
    const getString = name => typeof interaction.options?.getString === 'function'
        ? interaction.options.getString(name)
        : null;

    const fighterCount = getInteger('fighter-count') ?? 5;
    const randomCount = getBoolean('random') ?? false;
    const maximum = getInteger('maximum') ?? 0;
    const teams = getBoolean('teams') ?? false;
    const teamCount = getInteger('team-count') ?? 2;

    if (!Number.isInteger(fighterCount) || fighterCount < 1) {
        throw new Error('The fighter count must be at least 1.');
    }
    if (!Number.isInteger(teamCount) || teamCount < 2) {
        throw new Error('The team count must be at least 2.');
    }

    let count = fighterCount;
    if (randomCount) {
        if (maximum <= fighterCount) {
            throw new Error('Random fighter count requires a maximum greater than the minimum.');
        }

        const candidates = [];
        for (let candidate = fighterCount; candidate <= maximum; candidate++) {
            if (!teams || candidate % teamCount === 0) {
                candidates.push(candidate);
            }
        }
        if (candidates.length === 0) {
            throw new Error('No fighter count in the range is divisible by the number of teams.');
        }

        const seed = getString('seed') ?? `test-combat-${Date.now()}`;
        const random = seededRandom(seed);
        count = candidates[Math.floor(random() * candidates.length)];
    }

    if (teams && count % teamCount !== 0) {
        throw new Error(`The fighter count (${count}) is not divisible by the team count (${teamCount}).`);
    }

    return { fighterCount: count, teams, teamCount };
}

module.exports = {
    resolveConfiguration,
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('test-combat')
        .setDescription('Commence les jeux !')
        .addIntegerOption(option =>
            option.setName('fighter-count')
                .setDescription('Nombre de combattants à créer')
                .setMinValue(1)
                .setMaxValue(100),
        )
        .addBooleanOption(option =>
            option.setName('random')
                .setDescription('Choisir aléatoirement le nombre de combattants'),
        )
        .addIntegerOption(option =>
            option.setName('maximum')
                .setDescription('Nombre maximum de combattants')
                .setMinValue(0)
                .setMaxValue(100),
        )
        .addBooleanOption(option =>
            option.setName('teams')
                .setDescription('Créer les combattants en équipes'),
        )
        .addIntegerOption(option =>
            option.setName('team-count')
                .setDescription('Nombre d’équipes')
                .setMinValue(2)
                .setMaxValue(100),
        )
        .addStringOption(option =>
            option.setName('seed')
                .setDescription('Seed du combat pour le rendre reproductible')
                .setMinLength(1)
                .setMaxLength(100),
        ),
    async execute(interaction) {
        const { Text } = require('../../source/discord/commandLocalizations.js');
        const guildData = require('../../source/persistence/guildData.js');
        const barracks = require('../../source/fighters/barracks.js');

        let configuration;
        try {
            configuration = resolveConfiguration(interaction);
        }
        catch (error) {
            await interaction.reply({
                content: Text(interaction, 'test-combat', 'invalidConfiguration', { error: error.message }),
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        const { testChannelId } = guildData.getSettings();
        await interaction.reply({ content: Text(interaction, 'test-combat', 'starting'), flags: MessageFlags.Ephemeral });

        barracks.LoadAllFighters();
        const fighterIds = [];
        for (let index = 1; index <= configuration.fighterCount; index++) {
            const teamId = configuration.teams
                ? ((index - 1) % configuration.teamCount) + 1
                : index;
            const fighter = barracks.CreateFighter(
                `Test Combat Fighter ${index}`,
                '⚔️',
                teamId,
                { modifierMode: 'random' },
            );
            fighterIds.push(String(fighter.id));
        }

        const channel = interaction.client.channels.cache.get(testChannelId ?? interaction.channelId);
        const seed = interaction.options.getString('seed');
        await discordGameAdapter.RunCombat(channel, seed, {
            persistFighterStats: false,
            turnDelaySeconds: 0,
            actionDelaySeconds: 0,
            debug: true,
            fighterIds,
            maxFightersPerUser: 100,
        }, { forceSingleChannel: true });
    },
};