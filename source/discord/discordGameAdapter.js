const { MessageFlags } = require('discord.js');
const arenaManager = require('../combat/arenaManager.js');
const gameEngine = require('../combat/gameEngine.js');
const guildData = require('../persistence/guildData.js');
const { GetLocalizedLogMessage } = require('../combat/logTexts.js');
const { GetKingdominionRoleMention } = require('./kingdominionRole.js');

function createOutput(channels, locale) {
    const isSingleChannel = typeof channels?.send === 'function';
    const fallbackChannel = isSingleChannel ? channels : channels?.detail;
    let logBuffers;

    function getRoleMention(targetChannel, mentionKingdominion) {
        return mentionKingdominion
            ? GetKingdominionRoleMention(targetChannel.guild)
            : undefined;
    }

    async function sendLogMessage(targetChannel, lines, {
        mentionKingdominion = false,
        ephemeral = false,
    } = {}) {
        const roleMention = getRoleMention(targetChannel, mentionKingdominion);
        await targetChannel.send({
            content: `${roleMention ? `${roleMention.mention}\n` : ''}${lines.join('\n')}`,
            ...(roleMention ? { allowedMentions: roleMention.allowedMentions } : {}),
            ...(ephemeral ? { flags: MessageFlags.Ephemeral } : {}),
        });
    }

    async function flushLogBuffers() {
        if (!logBuffers) {
            return;
        }

        const buffersToFlush = logBuffers;
        logBuffers = undefined;
        for (const [targetChannel, buffer] of buffersToFlush) {
            await sendLogMessage(targetChannel, buffer.lines, buffer);
        }
    }

    return {
        startLog() {
            if (logBuffers) {
                throw new Error('A combat log buffer is already open');
            }
            logBuffers = new Map();
        },
        async closeLog() {
            if (!logBuffers) {
                throw new Error('No combat log buffer is open');
            }
            await flushLogBuffers();
        },
        async log(message, {
            useConsole = false,
            sendToChannel = true,
            ephemeral = false,
            channelLevel = 'detail',
            mentionKingdominion = false,
        } = {}) {
            if (!['detail', 'important', 'summary'].includes(channelLevel)) {
                throw new RangeError(`Unsupported combat log channel: ${channelLevel}`);
            }

            const localizedMessage = GetLocalizedLogMessage(message, locale);

            const timestampedMessage = `[${new Date().toLocaleString('fr-FR')}]: ${localizedMessage}`;
            arenaManager.AppendLogEntry(timestampedMessage);
            if (useConsole) {
                console.log(timestampedMessage);
            }
            const targetChannel = isSingleChannel
                ? channels
                : channels?.[channelLevel] ?? fallbackChannel;
            if (sendToChannel && targetChannel) {
                if (logBuffers) {
                    let buffer = logBuffers.get(targetChannel);
                    if (!buffer) {
                        buffer = { lines: [], mentionKingdominion: false, ephemeral: false };
                        logBuffers.set(targetChannel, buffer);
                    }
                    buffer.lines.push(localizedMessage);
                    buffer.mentionKingdominion ||= mentionKingdominion;
                    buffer.ephemeral ||= ephemeral;
                }
                else {
                    await sendLogMessage(targetChannel, [localizedMessage], {
                        mentionKingdominion,
                        ephemeral,
                    });
                }
            }
        },
        async sendError(message) {
            await flushLogBuffers();
            if (!fallbackChannel) {
                throw new Error('No combat log channel is available for error reporting');
            }
            return fallbackChannel.send(message);
        },
    };
}

function getCombatChannels(channel, settings) {
    if (channel && !channel.send && channel.detail) {
        return channel;
    }

    const client = channel?.client;
    const getChannel = (channelId, fallback, settingName) => {
        if (!channelId) {
            return fallback;
        }
        const resolved = client?.channels?.cache?.get(channelId);
        if (resolved) {
            return resolved;
        }
        if (!client) {
            return fallback;
        }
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

    RunCombat(channel, seed, options, { forceSingleChannel = false } = {}) {
        const settings = guildData.getSettings();
        const channels = forceSingleChannel ? channel : getCombatChannels(channel, settings);
        return gameEngine.RunCombat(createOutput(channels, settings.locale), seed, options);
    },
};
