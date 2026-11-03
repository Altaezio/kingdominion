const { MessageFlags } = require('discord.js');
const arenaManager = require('../combat/arenaManager.js');
const gameEngine = require('../combat/gameEngine.js');
const guildData = require('../persistence/guildData.js');
const { GetLogText } = require('../combat/logTexts.js');

function createOutput(channels, locale) {
	const isSingleChannel = typeof channels?.send === 'function';
	const fallbackChannel = isSingleChannel ? channels : channels?.detail;

	return {
		async log(message, {
			useConsole = false,
			sendToChannel = true,
			ephemeral = false,
			channelLevel = 'detail',
		} = {}) {
			if (!['detail', 'important', 'summary'].includes(channelLevel))
				throw new RangeError(`Unsupported combat log channel: ${channelLevel}`);

			let localizedMessage;
			if (typeof message === 'string') {
				localizedMessage = message;
			}
			else if (message?.key) {
				localizedMessage = GetLogText(message.key, message.values)[locale?.toLowerCase().startsWith('fr') ? 'fr' : 'en'];
			}
			else if (message && typeof message === 'object') {
				localizedMessage = message[locale?.toLowerCase().startsWith('fr') ? 'fr' : 'en'];
			}
			else {
				throw new TypeError('Game log message must be a string, localization object, or log descriptor');
			}

			const timestampedMessage = `[${new Date().toLocaleString('fr-FR')}]: ${localizedMessage}`;
			arenaManager.AppendLogEntry(timestampedMessage);
			if (useConsole)
				console.log(timestampedMessage);
			const targetChannel = isSingleChannel
				? channels
				: channels?.[channelLevel] ?? fallbackChannel;
			if (sendToChannel && targetChannel) {
				await targetChannel.send({
					content: localizedMessage,
					...(ephemeral ? { flags: MessageFlags.Ephemeral } : {}),
				});
			}
		},
		sendError(message) {
			if (!fallbackChannel)
				throw new Error('No combat log channel is available for error reporting');
			return fallbackChannel.send(message);
		},
	};
}

function getCombatChannels(channel, settings) {
	if (channel && !channel.send && channel.detail)
		return channel;

	const client = channel?.client;
	const getChannel = (channelId, fallback, settingName) => {
		if (!channelId)
			return fallback;
		const resolved = client?.channels?.cache?.get(channelId);
		if (resolved)
			return resolved;
		if (!client)
			return fallback;
		throw new Error(`Configured ${settingName} channel '${channelId}' is unavailable`);
	};

	return {
		detail: getChannel(settings.detailedLogsChannelId, channel, 'detailedLogsChannelId'),
		important: getChannel(settings.importantLogsChannelId, channel, 'importantLogsChannelId'),
		summary: getChannel(settings.reportChannelId, channel, 'reportChannelId'),
	};
}

module.exports = {
	CreateOutput: createOutput,

	RunCombat(channel, seed, options) {
		const settings = guildData.getSettings();
		return gameEngine.RunCombat(createOutput(getCombatChannels(channel, settings), settings.locale), seed, options);
	},
};
