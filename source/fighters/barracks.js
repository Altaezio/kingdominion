const fs = require('node:fs');
const guildData = require('../persistence/guildData.js');
const modifierPool = require('../modifiers/modifierPool.js');
const loadedFighterHolders = new Map();

function getLoadedFighterHolder() {
    return loadedFighterHolders.get(guildData.getDataContextKey());
}

module.exports = {
    CreateFighter(name, icon, userLocalId, { modifierMode = 'random', modifierChoices = [] } = {}) {
        const fighterHolder = this.GetFighterHolder();
        const newFighter = {
            id: fighterHolder.nextId,
            type: 'fighter',
            name: name,
            icon: icon,
            userLocalId: userLocalId,
            baseModifierIds: modifierPool.GetNewFighterModifierIds(
                Object.keys(require('../modifiers/modifierManager.js').GetModifiers()),
                { mode: modifierMode, choices: modifierChoices },
            ),
            baseModifierData: {},
            currentTeamId: 0,
            wins: 0,
            losses: 0,
            kills: 0,
        };
        fighterHolder.allFighters[newFighter.id] = newFighter;
        fighterHolder.nextId++;

        const modifierManager = require('../modifiers/modifierManager.js');
        const modifiers = modifierManager.GetModifiers();
        newFighter.baseModifierIds.forEach(modId => {
            const mod = modifiers[modId];
            if (Object.prototype.hasOwnProperty.call(mod, 'defaultData')) {
                newFighter.baseModifierData[modId] = structuredClone(mod.defaultData);
            }
        });

        const data = JSON.stringify(fighterHolder, null, 4);
        fs.writeFileSync(guildData.getFilePath('fighters.json'), data);
        {
            const currentTime = new Date();
            console.log(`[${ currentTime.toLocaleString('fr-FR') }]: New fighter created, name: ${name}, userLocalId: ${userLocalId}`);
        }
        return newFighter;
    },

    NameIsTaken(name, exceptFighterId) {
        const fighterHolder = this.GetFighterHolder();
        const fightersIds = Object.keys(fighterHolder.allFighters);
        const fighterId = fightersIds.find(id =>
            id !== String(exceptFighterId) && fighterHolder.allFighters[id].name === name,
        );
        return fighterId !== undefined;
    },

    GetFightersForUser(userLocalId) {
        const fighterHolder = this.GetFighterHolder();
        return Object.values(fighterHolder.allFighters)
            .filter(fighter => fighter.userLocalId === userLocalId && !fighter.isRetired);
    },

    GetFightersForAutocomplete(userLocalId, focusedValue) {
        const normalizedValue = focusedValue.toLocaleLowerCase();
        return Object.values(this.GetFighterHolder().allFighters)
            .filter(fighter => fighter.name.toLocaleLowerCase().includes(normalizedValue))
            .sort((first, second) => {
                const firstBelongsToUser = userLocalId !== undefined && first.userLocalId === userLocalId;
                const secondBelongsToUser = userLocalId !== undefined && second.userLocalId === userLocalId;
                return Number(secondBelongsToUser) - Number(firstBelongsToUser);
            });
    },

    RetireFighter(fighterId) {
        const fighter = this.GetFighterById(fighterId);
        if (!fighter || fighter.isRetired) {
            return false;
        }

        fighter.isRetired = true;
        fighter.retiredAt = new Date().toISOString();
        this.SaveFighters();
        return true;
    },

    RenameFighter(fighterId, name, icon) {
        const fighter = this.GetFighterById(fighterId);
        if (!fighter || fighter.isRetired || this.NameIsTaken(name, fighterId)) {
            return false;
        }
        if (fighter.name === name && fighter.icon === icon) {
            return false;
        }

        fighter.identityHistory ??= [];
        fighter.identityHistory.push({
            name: fighter.name,
            icon: fighter.icon,
            changedAt: new Date().toISOString(),
        });
        fighter.name = name;
        fighter.icon = icon;
        this.SaveFighters();
        return true;
    },

    LoadAllFighters() {
        const fighterHolder = JSON.parse(fs.readFileSync(guildData.getFilePath('fighters.json'), 'utf8'));
        loadedFighterHolders.set(guildData.getDataContextKey(), fighterHolder);
        {
            const currentTime = new Date();
            console.log(`[${ currentTime.toLocaleString('fr-FR') }]: ${Object.keys(fighterHolder.allFighters).length} fighters loaded for guild ${guildData.getGuildId()}`);
        }
    },

    SaveFighters() {
        const fighterHolder = this.GetFighterHolder();
        const data = JSON.stringify(fighterHolder, null, 4);
        fs.writeFileSync(guildData.getFilePath('fighters.json'), data);
        {
            const currentTime = new Date();
            console.log(`[${ currentTime.toLocaleString('fr-FR') }]: Fighters saved`);
        }
    },

    AddModifierToFighter(fighterId, modifierId) {
        const fighter = this.GetFighterById(fighterId);
        if (fighter.baseModifierIds.includes(modifierId)) {
            return false;
        }

        const modifierManager = require('../modifiers/modifierManager.js');
        const modifier = modifierManager.GetModifier(modifierId);
        if (!modifier) {
            return false;
        }

        fighter.baseModifierIds.push(modifierId);
        if (modifier.defaultData) {
            fighter.baseModifierData[modifierId] = structuredClone(modifier.defaultData);
        }
        return true;
    },

    RecordMatchResult(participantIds, winningTeamId) {
        const fighterHolder = this.GetFighterHolder();
        participantIds.forEach(fighterId => {
            const fighter = fighterHolder.allFighters[fighterId];
            if (!fighter) {
                return;
            }

            if (fighter.currentTeamId === winningTeamId) {
                fighter.wins++;
            }
            else {
                fighter.losses++;
            }
        });
        this.SaveFighters();
    },

    RecordKill(fighterId) {
        const fighter = this.GetFighterHolder().allFighters[fighterId];
        if (!fighter) {
            throw new Error(`Cannot record a kill for unknown fighter ${fighterId}`);
        }

        fighter.kills = (fighter.kills ?? 0) + 1;
        this.SaveFighters();
    },

    GetFighterHolder() {
        const fighterHolder = getLoadedFighterHolder();
        if (fighterHolder === undefined) {
            this.LoadAllFighters();
            return getLoadedFighterHolder();
        }
        return fighterHolder;
    },

    GetFighterById(id) {
        const fighterHolder = this.GetFighterHolder();
        console.assert(Object.prototype.hasOwnProperty.call(fighterHolder.allFighters, id), `Fighter with id ${id} not loaded`);
        return fighterHolder.allFighters[id];
    },

    GetFighterByName(name) {
        const fighterHolder = this.GetFighterHolder();
        const fightersIds = Object.keys(fighterHolder.allFighters);
        const fighterId = fightersIds.find(id => fighterHolder.allFighters[id].name === name);
        const fighter = fighterHolder.allFighters[fighterId];
        console.assert(fighter !== undefined, `Fighter ${name} not loaded`);
        return fighter;
    },

    GetFighterFullNameById(id) {
        return this.GetFighterFullName(this.GetFighterById(id));
    },

    GetFighterFullName(fighter) {
        if (fighter !== undefined) {
            return `${fighter.icon} ${fighter.name}`;
        }
    },
};
