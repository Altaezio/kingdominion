module.exports = {
    id: 'vision',
    type: 'passive',
    tags: ['vision'],

    GatherWantedInfo(_info) {
        /* empty */
    },

    GatherInfo(barrack, fighterId, arenaManager, info) {
        if (!Object.prototype.hasOwnProperty.call(info, 'visibleEnemies')) {
            return;
        }

        const arena = arenaManager.GetArena();
        const fighter = barrack.GetFighterById(fighterId);
        Object.entries(arena.map).forEach(([positionKey, objectIds]) => {
            const [x, y] = positionKey.split(';').map(Number);
            objectIds.forEach(objectId => {
                const enemy = barrack.GetFighterById(objectId);
                if (enemy.currentTeamId === fighter.currentTeamId ||
                    arena.fighterData[enemy.id]?.isOutOfCombat
                ) {
                    return;
                }

                info.visibleEnemies.push({
                    id: enemy.id,
                    position: { x, y },
                });
            });
        });
    },

    ProcessEvent(_barrack, _fighterId, _arenaManager, _event) {
        /* empty */
    },
};