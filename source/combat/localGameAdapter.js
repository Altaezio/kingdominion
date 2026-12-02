const guildData = require('../persistence/guildData.js');
const arenaManager = require('./arenaManager.js');
const gameEngine = require('./gameEngine.js');
const { GetLocalizedLogMessage } = require('./logTexts.js');

function createConsoleOutput(locale) {
    return {
        async log(message) {
            const localizedMessage = GetLocalizedLogMessage(message, locale);
            const timestampedMessage = `[${new Date().toLocaleString('fr-FR')}]: ${localizedMessage}`;
            arenaManager.AppendLogEntry(timestampedMessage);
            console.log(timestampedMessage);
        },
        sendError(message) {
            console.error(message);
        },
    };
}

module.exports = {
    RunCombat(guildId, seed, { resumePaused = false, ...runOptions } = {}) {
        if (typeof resumePaused !== 'boolean') {
            throw new TypeError('resumePaused must be a boolean');
        }
        if (resumePaused && seed !== undefined) {
            throw new Error('A seed cannot be supplied when resuming a combat');
        }

        return guildData.run(guildId, async () => {
            if (resumePaused) {
                const arena = arenaManager.GetArena();
                if (arena.state !== 'battling') {
                    throw new Error('Cannot resume local combat: the current arena is not battling');
                }
                if (arena.paused) {
                    arena.paused = false;
                    arenaManager.SaveArena('currentArena');
                }
            }

            await gameEngine.RunCombat(
                createConsoleOutput(guildData.getSettings().locale),
                seed,
                {
                    turnDelaySeconds: 0,
                    actionDelaySeconds: 0,
                    ...runOptions,
                },
            );

            const arena = arenaManager.GetArena();
            return {
                state: arena.state,
                paused: arena.paused,
                seed: arena.seed,
                turnNumber: arena.turn.number,
            };
        });
    },
};
