const texts = {
    paused: { fr: 'Combat déjà en pause. /pause pour le relancer ou /stop pour l\'arrêter', en: 'Combat is already paused. Use /pause to resume it or /stop to stop it' },
    notEnoughFighters: { fr: 'Pas assez de combattants pour commencer ({count})', en: 'Not enough fighters to start ({count})' },
    combatStart: { fr: 'Que les jeux commencent ! Seed : {seed}', en: 'Let the games begin! Seed: {seed}' },
    departure: { fr: 'Départ :\n{map}', en: 'Start:\n{map}' },
    fightersAlive: { fr: 'Combattants vivants : {fighters}', en: 'Fighters alive: {fighters}' },
    combatBeginning: { fr: '# --- **Début du combat** ---', en: '# --- **Combat begins** ---' },
    turn: { fr: '## --- Tour **{number}** ---', en: '## --- **Turn {number}** ---' },
    turnOrder: { fr: 'Ordre d\'actions : {order}', en: 'Action order: {order}' },
    beginningOfTurn: { fr: 'Début du tour', en: 'Beginning of turn' },
    action: { fr: '> Action de {fighter}', en: '> {fighter}\'s action' },
    afterAction: { fr: 'Après action de {fighter} :\n{map}', en: 'After {fighter}\'s action:\n{map}' },
    winner: { fr: '👑 Bravo à {fighter} pour sa victoire ! 👑', en: '👑 Congratulations to {fighter} for winning! 👑' },
    teamWinner: { fr: '👑 Bravo à l\'équipe de {fighter} pour sa victoire ! 👑', en: '👑 Congratulations to {fighter}\'s team for winning! 👑' },
    draw: { fr: 'Bravo à personne pour cette égalité', en: 'Congratulations to nobody for this draw' },
    reportHeader: { fr: '## Rapport du combat', en: '## Combat report' },
    reportDeath: { fr: '- {fighter} est mort au tour {turn}, tué par {killer}.', en: '- {fighter} died on turn {turn}, killed by {killer}.' },
    reportUnknownKiller: { fr: 'une cause inconnue', en: 'an unknown cause' },
    reportNoDeaths: { fr: 'Aucun combattant n\'est mort.', en: 'No fighters died.' },
    reportWinner: { fr: 'Vainqueur(s) : {fighters}', en: 'Winner(s): {fighters}' },
    reportDraw: { fr: 'Le combat s\'est terminé par une égalité.', en: 'The combat ended in a draw.' },
    reportTurns: { fr: 'Nombre de tours : {turns}', en: 'Turns played: {turns}' },
};

function GetLogText(key, values = {}) {
    const text = texts[key];
    if (!text) {
        throw new Error(`Missing log localization: ${key}`);
    }

    return Object.fromEntries(Object.entries(text).map(([locale, template]) => [
        locale,
        template.replace(/\{(\w+)\}/g, (placeholder, valueKey) => values[valueKey] ?? placeholder),
    ]));
}

function GetLogDescriptor(key, values = {}) {
    return { key, values };
}

function GetLocalizedLogMessage(message, locale) {
    const language = locale?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
    if (typeof message === 'string') {
        return message;
    }
    if (message?.key) {
        return GetLogText(message.key, message.values)[language];
    }
    if (message && typeof message === 'object') {
        return message[language];
    }
    throw new TypeError('Game log message must be a string, localization object, or log descriptor');
}

function GetCombatReport({ deaths, winners, turns }) {
    const localized = GetLogText('reportHeader');
    for (const locale of Object.keys(localized)) {
        const lines = [localized[locale]];
        if (deaths.length === 0) {
            lines.push(GetLogText('reportNoDeaths')[locale]);
        }
        else {
            for (const death of deaths) {
                lines.push(GetLogText('reportDeath', {
                    fighter: death.fighter,
                    turn: death.turn,
                    killer: death.killer ?? GetLogText('reportUnknownKiller')[locale],
                })[locale]);
            }
        }

        if (winners.length > 0) {
            lines.push(GetLogText('reportWinner', { fighters: winners.join(', ') })[locale]);
        }
        else {
            lines.push(GetLogText('reportDraw')[locale]);
        }
        lines.push(GetLogText('reportTurns', { turns })[locale]);
        localized[locale] = lines.join('\n');
    }
    return localized;
}

module.exports = { GetLogText, GetLogDescriptor, GetLocalizedLogMessage, GetCombatReport };