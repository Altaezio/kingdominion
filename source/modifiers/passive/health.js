const MAX_HEALTH = 10;

module.exports = {
    id: 'health',
    type: 'passive',
    tags: ['health'],
    defaultData: {
        currentHealth: 10,
    },


    GatherWantedInfo(_info) {
        /* empty */
    },

    GatherInfo(_barrack, fighterId, arenaManager, info) {
        const fighterData = arenaManager.GetArena().fighterData[fighterId];
        if (Object.prototype.hasOwnProperty.call(info, 'currentHealth')) {
            console.assert(Object.prototype.hasOwnProperty.call(fighterData.modifierData, this.id), `Fighter ${fighterId} does not have health`);
            console.assert(Object.prototype.hasOwnProperty.call(fighterData.modifierData[this.id], 'currentHealth'), `Fighter ${fighterId} does not have health currentHealth`);
            info.currentHealth = fighterData.modifierData[this.id].currentHealth;
        }
        if (Object.prototype.hasOwnProperty.call(info, 'maxHealth')) {
            info.maxHealth = MAX_HEALTH;
        }
    },

    ProcessEvent(_barrack, fighterId, arenaManager, event) {
        if (event.id === 'receiveDamage' &&
            event.targets.includes(fighterId) &&
            event.timing === 'during'
        ) {
            console.assert(Object.prototype.hasOwnProperty.call(event, 'amount'));
            let doTakeDamage = event.amount > 0;
            if (doTakeDamage && Object.prototype.hasOwnProperty.call(event, 'isMissed')) {
                doTakeDamage = !event.isMissed;
            }

            if (doTakeDamage) {
                const arena = arenaManager.GetArena();
                console.assert(Object.prototype.hasOwnProperty.call(arena.fighterData, fighterId), `Fighter ${fighterId} does not have mod data`);
                const fighterData = arena.fighterData[fighterId];
                console.log(fighterData);
                console.assert(Object.prototype.hasOwnProperty.call(fighterData.modifierData, this.id), `Fighter ${fighterId} does not have health`);
                fighterData.modifierData[this.id].currentHealth -= event.amount;

                if (fighterData.modifierData[this.id].currentHealth <= 0) {
                    const lostEvent = {
                        id: 'outOfCombat',
                        modifierId: this.id,
                        executor: fighterId,
                        targets: [fighterId],
                        author: event.author,
                        reason: 'notEnoughHealth',
                    };
                    event.consequences.push(lostEvent);
                }

                const healthLoss = {
                    id: 'healthLoss',
                    modifierId: this.id,
                    executor: fighterId,
                    targets: [fighterId],
                    author: fighterId,
                    amount: event.amount,
                };
                event.consequences.push(healthLoss);
            }
        }
        else if (event.id === 'outOfCombat' &&
            event.timing === 'during' &&
            event.targets.includes(fighterId)
        ) {
            arenaManager.GetArena().fighterData[fighterId].isOutOfCombat = true;
        }
    },
};
