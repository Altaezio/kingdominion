const guildData = require('../persistence/guildData.js');
const { sleep, ShuffleInPlace } = require('../../utils.js');
const { GetCombatReport, GetLogDescriptor } = require('./logTexts.js');

function logText(key, values = {}) {
    return GetLogDescriptor(key, values);
}

function normalizeRunOptions(options = {}) {
    const runOptions = {
        persistFighterStats: options.persistFighterStats ?? true,
        turnDelaySeconds: options.turnDelaySeconds ?? 30,
        actionDelaySeconds: options.actionDelaySeconds ?? 30,
        debug: options.debug ?? false,
    };
    if (options.maxFightersPerUser !== undefined) {
        if (!Number.isInteger(options.maxFightersPerUser) || options.maxFightersPerUser < 1) {
            throw new RangeError('maxFightersPerUser must be a positive integer');
        }
        runOptions.maxFightersPerUser = options.maxFightersPerUser;
    }
    if (options.fighterIds !== undefined) {
        if (!Array.isArray(options.fighterIds) || options.fighterIds.length === 0 ||
            options.fighterIds.some(fighterId => typeof fighterId !== 'string' || fighterId.length === 0)) {
            throw new TypeError('fighterIds must be a non-empty array of fighter IDs');
        }
        if (new Set(options.fighterIds).size !== options.fighterIds.length) {
            throw new Error('fighterIds must not contain duplicates');
        }
        runOptions.fighterIds = [...options.fighterIds];
    }

    if (typeof runOptions.persistFighterStats !== 'boolean') {
        throw new TypeError('persistFighterStats must be a boolean');
    }
    if (typeof runOptions.debug !== 'boolean') {
        throw new TypeError('debug must be a boolean');
    }
    for (const [name, delay] of Object.entries({
        turnDelaySeconds: runOptions.turnDelaySeconds,
        actionDelaySeconds: runOptions.actionDelaySeconds,
    })) {
        if (!Number.isFinite(delay) || delay < 0) {
            throw new RangeError(`${name} must be a non-negative number`);
        }
    }

    return runOptions;
}

module.exports = {
    async RunCombat(output, seed, options = {}) {
        let runOptions = normalizeRunOptions(options);

        const barrack = require('../fighters/barracks.js');
        const arenaManager = require('./arenaManager.js');
        const modifierManager = require('../modifiers/modifierManager.js');
        const configuredFighterLimit = guildData.getSettings().maxFightersPerUser;

        console.log(`[${new Date().toLocaleString('fr-FR')}]: Load data`);

        barrack.LoadAllFighters();
        arenaManager.LoadArena('currentArena');
        modifierManager.LoadModifiers();

        let arena = arenaManager.GetArena();
        if (arena.paused) {
            await output.log(logText('paused'), { useConsole: true, ephemeral: true });
            return;
        }

        if (arena.state === 'finished') {
            arenaManager.SetState('initialisation');
            arena = arenaManager.GetArena();
        }
        else if (arena.state === 'battling') {
            runOptions = normalizeRunOptions(arena.runOptions ?? runOptions);
            arena.runOptions = runOptions;
        }
        const maxFightersPerUser = runOptions.maxFightersPerUser ?? configuredFighterLimit;

        const fighterHolder = barrack.GetFighterHolder();
        let fightersIds;
        if (arena.state === 'initialisation') {
            const selectedFighterIds = runOptions.fighterIds ?? Object.keys(fighterHolder.allFighters);
            if (runOptions.fighterIds !== undefined) {
                for (const fighterId of selectedFighterIds) {
                    if (!Object.hasOwn(fighterHolder.allFighters, fighterId)) {
                        throw new Error(`Selected fighter ${fighterId} does not exist`);
                    }
                    if (fighterHolder.allFighters[fighterId].isRetired) {
                        throw new Error(`Selected fighter ${fighterId} is retired`);
                    }
                }
            }
            const fightersPerUser = {};
            fightersIds = selectedFighterIds.filter(fighterId => {
                const fighter = fighterHolder.allFighters[fighterId];
                if (fighter.isRetired) {
                    return false;
                }
                if (fighter.userLocalId === 0) {
                    return true;
                }

                fightersPerUser[fighter.userLocalId] ??= 0;
                if (fightersPerUser[fighter.userLocalId] >= maxFightersPerUser) {
                    return false;
                }

                fightersPerUser[fighter.userLocalId]++;
                return true;
            });
        }
        else {
            fightersIds = Object.keys(arena.fighterData);
        }

        if (arenaManager.GetState() === 'initialisation') {
            try {
                // reset map
                arenaManager.ResetArena();

                const nFighters = fightersIds.length;
                if (nFighters < 2) {
                    await output.log(logText('notEnoughFighters', { count: nFighters }), { useConsole: true, ephemeral: true });
                    return;
                }

                arena = arenaManager.GetArena();
                arena.runOptions = runOptions;
                const combatSeed = arenaManager.SetSeed(seed);
                arenaManager.SaveArena('currentArena');
                await output.log(logText('combatStart', { seed: combatSeed }), { useConsole: true });

                // give fighters positions
                const spawnPoints = arenaManager.GetSpawnPoints(nFighters);
                for (let i = 0; i < nFighters; i++) {
                    const fighterId = fightersIds[i];
                    const fighter = fighterHolder.allFighters[fighterId];
                    fighter.currentTeamId = fighter.userLocalId;
                    arenaManager.AddFighter(fighter, spawnPoints[i]);
                }
                await output.log(logText('departure', { map: arenaManager.GetMapVisualisation() }));
                arenaManager.SetState('battling');

            }
            catch (error) {
                console.error('Error : ', error);
                await output.sendError(`Error while initialising game :\n\`\`\`${error}\`\`\``);
                return;
            }
        }

        arena = arenaManager.GetArena();
        let failSafe = 1000;
        while (arena.state !== 'finished' && failSafe > 0) {
            if (arena.paused) {
                return;
            }
            try {

                const fighterPositions = {};
                fightersIds.forEach((id) => {
                    const position = arenaManager.GetObjectPosition(id);
                    fighterPositions[id] = position;
                });
                const fightersOnMapIds = Object.keys(fighterPositions);
                if (runOptions.debug) {
                    console.debug('fighters on map', fightersOnMapIds);
                }

                if (arena.state === 'battling') {
                    arena.turn['fightersOnMapIds'] = fightersOnMapIds;
                    await this.NewTurn(arena.turn, output, {
                        actionDelaySeconds: runOptions.actionDelaySeconds,
                        debug: runOptions.debug,
                    });
                    arena = arenaManager.GetArena();
                }

                if (arena.state === 'battling') { // can be stopped during turn
                    // Victory test
                    const fightersPerTeam = {};
                    let fighterAlive = undefined;
                    for (let i = 0; i < fightersIds.length; i++) {
                        const fighter = fighterHolder.allFighters[fightersIds[i]];
                        if (arena.fighterData[fighter.id].isOutOfCombat) {
                            fightersIds.splice(i, 1);
                            i--;
                        }
                        else {
                            fighterAlive = fighter;
                            if (!Object.prototype.hasOwnProperty.call(fightersPerTeam, fighter.currentTeamId)) {
                                fightersPerTeam[fighter.currentTeamId] = 0;
                            }
                            fightersPerTeam[fighter.currentTeamId]++;
                        }
                    }
                    await output.log(logText('fightersAlive', { fighters: fightersIds }), { useConsole: true, sendToChannel: false });
                    const nTeams = Object.keys(fightersPerTeam).length;
                    if (nTeams < 2) {
                        let msg;
                        if (nTeams === 1) {
                            const winningTeamId = Object.keys(fightersPerTeam)[0];
                            if (runOptions.persistFighterStats) {
                                barrack.RecordMatchResult(Object.keys(arena.fighterData), Number(winningTeamId));
                            }
                            const winningFighters = Object.values(fighterHolder.allFighters)
                                .filter(fighter =>
                                    arena.fighterData[fighter.id] &&
                                    !arena.fighterData[fighter.id].isOutOfCombat &&
                                    fighter.currentTeamId === Number(winningTeamId),
                                );
                            // WINNER
                            if (winningFighters.length === 1) {
                                msg = logText('winner', { fighter: barrack.GetFighterFullName(fighterAlive) });
                            }
                            else {
                                msg = logText('teamWinner', { fighter: barrack.GetFighterFullName(fighterAlive) });
                            }
                        }
                        else if (nTeams === 0) {
                            // EQUALITY
                            msg = logText('draw');
                        }
                        await output.log(msg, { useConsole: true });
                        arenaManager.SetState('finished');
                        arenaManager.SaveArena(`${new Date().toLocaleDateString('fr-FR').replaceAll('/', '-')}_currentArena`);
                        arenaManager.SaveArena('currentArena');
                        const getName = fighterId => {
                            const fighter = fighterHolder.allFighters[fighterId];
                            return fighter ? barrack.GetFighterFullName(fighter) : undefined;
                        };
                        const deaths = (arena.summaryLog ?? []).map(death => ({
                            fighter: getName(death.fighterId) ?? String(death.fighterId),
                            killer: death.killerId === undefined || death.killerId === death.fighterId
                                ? undefined
                                : getName(death.killerId) ?? String(death.killerId),
                            turn: death.turn,
                        }));
                        const winners = nTeams === 1
                            ? Object.values(fighterHolder.allFighters)
                                .filter(fighter =>
                                    arena.fighterData[fighter.id] &&
                                    !arena.fighterData[fighter.id].isOutOfCombat &&
                                    fighter.currentTeamId === Number(Object.keys(fightersPerTeam)[0]),
                                )
                                .map(fighter => barrack.GetFighterFullName(fighter))
                            : [];
                        await output.log(GetCombatReport({
                            deaths,
                            winners,
                            turns: Math.max(0, arena.turn.number - 1),
                        }), { channelLevel: 'summary', mentionKingdominion: true });
                        arenaManager.SaveArena('currentArena');
                        return;
                    }
                }

                if (runOptions.persistFighterStats) {
                    barrack.SaveFighters();
                }
                arenaManager.SaveArena('currentArena');
            }
            catch (error) {
                console.log('Error : ', error);
                if (arena.state === 'finished') {
                    await output.sendError(`Combat finished, but the final report could not be sent:\n\`\`\`${error}\`\`\``);
                    return;
                }
                await output.sendError(`Error while running game :\n\`\`\`${error}\`\`\`\nPile d'évènement vidée, combat mis en pause. \`/stop\` pour arrêter ce combat`);
                arena.paused = true;
                try {
                    arenaManager.SaveArena('currentArena');
                }
                catch (error2) {
                    await output.sendError(`Error while saving after crash : \n\`\`\`${error2}\`\`\`\\nProgress lost`);
                }
                return;
            }
            failSafe--;
            await sleep(runOptions.turnDelaySeconds);
            arenaManager.LoadArena('currentArena');
        }
        if (failSafe == 0) {
            arena.paused = true;
            console.error(`[${new Date().toLocaleString('fr-FR')}]: Too many turn loop (increase fail safe if trigger in normal conditions)`);
            arenaManager.SaveArena('currentArena');
            await output.sendError('Combat mis en pause: trop de boucles. `/stop` pour arrêter ce combat');
        }
    },

    async NewTurn(turnObject, output, { actionDelaySeconds = 30, debug = false } = {}) {
        const barrack = require('../fighters/barracks.js');
        const arenaManager = require('./arenaManager.js');
        const modifierManager = require('../modifiers/modifierManager.js');

        const fighterHolder = barrack.GetFighterHolder();

        if (!Object.prototype.hasOwnProperty.call(turnObject, 'turnOrder') || turnObject.turnOrder.length == 0) {
            // Sort in order of actions
            console.assert(Object.prototype.hasOwnProperty.call(turnObject, 'fightersOnMapIds'), 'turn object is missing fightersOnMapIds');
            const fightersInOrder = [...turnObject.fightersOnMapIds]; // copy
            ShuffleInPlace(fightersInOrder, () => arenaManager.Random());
            turnObject['turnOrder'] = fightersInOrder;
        }
        let fighterOrderTxt = '';
        for (let i = 0; i < turnObject.turnOrder.length; i++) {
            const fighterId = turnObject.turnOrder[i];
            fighterOrderTxt += ` ${barrack.GetFighterFullNameById(fighterId)}`;
            if (i < turnObject.turnOrder.length - 1) {
                fighterOrderTxt += ' > ';
            }
        }

        const eventStack = [];

        // Tell beginning of combat or turn
        if (turnObject.number === 0) {
            await output.log(logText('combatBeginning'), { useConsole: true, channelLevel: 'detail' });
            const beginningOfCombatEvent = {
                id: 'beginningOfCombat',
            };
            eventStack.push(beginningOfCombatEvent);
            await this.ResolveEventStack(eventStack, turnObject.turnOrder, 0, output);
            turnObject.number++;
        }

        await output.log(logText('turn', { number: turnObject.number }), { useConsole: true, channelLevel: 'detail' });

        await output.log(logText('turnOrder', { order: fighterOrderTxt }), { useConsole: true, channelLevel: 'detail' });

        await output.log(logText('beginningOfTurn'), { useConsole: true, sendToChannel: false, channelLevel: 'detail' });
        const beginningOfTurnEvent = {
            id: 'beginningOfTurn',
        };
        eventStack.push(beginningOfTurnEvent);
        await this.ResolveEventStack(eventStack, turnObject.turnOrder, 0, output);

        const arena = arenaManager.GetArena();

        // Find and execute fighters actions
        for (let turnTakerInd = turnObject.currentTurnTakerInd; turnTakerInd < turnObject.turnOrder.length; turnTakerInd++) {
            if (arena.state !== 'battling' || arena.paused) {
                return;
            }

            const fighterId = turnObject.turnOrder[turnTakerInd];
            const fighter = fighterHolder.allFighters[fighterId];

            if (arena.fighterData[fighter.id].isOutOfCombat) {
                continue;
            }

            const shouldBufferLogs = typeof output.startLog === 'function' &&
                typeof output.closeLog === 'function';
            if (shouldBufferLogs) {
                output.startLog();
            }

            turnObject.currentTurnTakerInd = turnTakerInd;
            eventStack.push({
                id: 'beginningOfYourTurn',
                executor: fighterId,
            });
            await this.ResolveEventStack(eventStack, turnObject.turnOrder, turnTakerInd, output);

            await output.log(logText('action', { fighter: barrack.GetFighterFullName(fighter) }), { useConsole: true, channelLevel: 'detail' });

            // Gather what info they want
            console.log('Gather wanted info');
            const info = {};
            arena.fighterData[fighterId].modifierIds.forEach(modId => {
                modifierManager.GetModifier(modId).GatherWantedInfo(info);
            });
            if (debug) {
                console.debug('Wanted info:', info);
            }

            // Gather the info wanted
            console.log('Gather actual info');
            arena.fighterData[fighterId].modifierIds.forEach(modId => {
                modifierManager.GetModifier(modId).GatherInfo(barrack, fighterId, arenaManager, info);
            });
            if (debug) {
                console.debug('Gathered info:', info);
            }

            // Get the commands and instructions
            console.log('Get the commands and instructions');
            const commands = [];
            const instructions = [];
            arena.fighterData[fighterId].modifierIds.forEach(modId => {
                const mod = modifierManager.GetModifier(modId);
                if (mod.type === 'action') {
                    const command = mod.GetCommand(barrack, fighterId, arenaManager, info);
                    if (command) {
                        console.assert(Object.prototype.hasOwnProperty.call(command, 'type'), 'Command does not have a type');
                        if (command.type === 'actionCommand') {
                            commands.push(command);
                        }
                        else {
                            console.assert(command.type === 'instruction', `Command type '${command.type}' is not supported`);
                            instructions.push(command);
                        }
                    }
                }
            });
            if (debug) {
                console.debug('Commands after adding actions :', commands);
                console.debug('Instructions :', instructions);
            }

            // Get the move commands based on the instructions
            console.log('Get move commands');
            if (commands.length === 0) {
                instructions.forEach(instruction => {
                    const totalWeightToShare = instruction.weight;
                    const firstNewInstructionInd = commands.length;
                    arena.fighterData[fighterId].modifierIds.forEach(modId => {
                        if (modifierManager.GetModifier(modId).type === 'move') {
                            const moveCommands = modifierManager.GetModifier(modId).GetCommand(barrack, fighterId, arenaManager, info, instruction);
                            if (moveCommands === undefined) {
                                return;
                            }
                            if (Array.isArray(moveCommands)) {
                                commands.push(...moveCommands);
                            }
                            else {
                                commands.push(moveCommands);
                            }
                        }
                    });
                    const commandsAdded = commands.length - firstNewInstructionInd;
                    if (commandsAdded > 0) {
                        const newCommandWeight = totalWeightToShare / commandsAdded;
                        for (let newInstructionInd = firstNewInstructionInd; newInstructionInd < commands.length; newInstructionInd++) {
                            commands[newInstructionInd].weight = newCommandWeight;
                        }
                    }

                });
            }
            if (debug) {
                console.debug('Commands after adding moves :', commands);
            }

            if (commands.length > 0) {
                console.log('Select one command');
                let totalWeight = 0;
                commands.forEach(command => {
                    totalWeight += command.weight;
                });
                const pickedWeight = arenaManager.Random() * totalWeight;
                totalWeight = 0;
                const commandInd = commands.findIndex(command => {
                    totalWeight += command.weight;
                    return totalWeight >= pickedWeight;
                });
                if (commandInd < 0) {
                    throw new Error(`A command could not be selected for fighter ${fighterId}`);
                }

                const pickedCommand = commands[commandInd];
                if (debug) {
                    console.debug('Picked command :', pickedCommand);
                }

                if (Object.hasOwn(pickedCommand, 'resultingEvent')) {
                    eventStack.push(pickedCommand.resultingEvent);
                }
            }

            // Process all events
            await this.ResolveEventStack(eventStack, turnObject.turnOrder, turnTakerInd, output);

            // End state visualisation
            await output.log(logText('afterAction', { fighter: barrack.GetFighterFullName(fighter), map: arenaManager.GetMapVisualisation() }), { channelLevel: 'detail' });
            if (shouldBufferLogs) {
                await output.closeLog();
            }
            await sleep(actionDelaySeconds);
        }
        turnObject.number++;
        turnObject.turnOrder = [];
        turnObject.currentTurnTakerInd = 0;
        arena.turn = turnObject;
    },

    async ResolveEventStack(eventStack, fightersInOrder, turnTakerInd, output) {

        const barrack = require('../fighters/barracks.js');
        const arenaManager = require('./arenaManager.js');
        const modifierManager = require('../modifiers/modifierManager.js');
        const eventTextConstructor = require('./eventTextConstructor.js');
        const eventUtils = require('./eventUtils.js');
        const { locale } = guildData.getSettings();

        const fighterHolder = barrack.GetFighterHolder();
        const arena = arenaManager.GetArena();

        console.log('Process', eventStack.length, 'events');
        let failSafe = 1000;
        while (eventStack.length > 0 && failSafe > 0) {
            failSafe--;
            const event = eventUtils.ValidateEvent(eventStack.pop());

            if (!Object.prototype.hasOwnProperty.call(event, 'timing')) {
                event.timing = 'before';
            }
            if (!Array.isArray(event.consequences)) {
                event.consequences = [];
            }

            // console.log('Process event', event.id);

            const fighterIdsToProcess = [...new Set([
                ...(event.executor === undefined ? [] : [event.executor]),
                ...event.targets,
            ])];

            // Process the executor first, then the affected fighters.
            fighterIdsToProcess.forEach(fighterId => {
                arena.fighterData[fighterId].modifierIds.forEach(modId => {
                    const mod = modifierManager.GetModifier(modId);
                    mod.ProcessEvent(barrack, fighterId, arenaManager, event);
                });
            });

            // then all the others
            for (let i = 0; i < fightersInOrder.length; i++) {
                const otherFighterId = fightersInOrder[(turnTakerInd + i) % fightersInOrder.length];
                if (!fighterIdsToProcess.includes(otherFighterId)) {
                    arena.fighterData[otherFighterId].modifierIds.forEach(modId => {
                        const mod = modifierManager.GetModifier(modId);
                        mod.ProcessEvent(barrack, otherFighterId, arenaManager, event);
                    });
                }

            }

            if (event.timing === 'during') {
                const isDeath = event.id === 'outOfCombat';
                if (isDeath) {
                    event.targets.forEach(fighterId => {
                        const deathRecorded = arenaManager.RecordDeath(fighterId, event.author, arena.turn.number);
                        const killerId = event.author;
                        if (deathRecorded &&
                            arena.runOptions?.persistFighterStats !== false &&
                            killerId !== undefined &&
                            String(killerId) !== String(fighterId) &&
                            fighterHolder.allFighters[killerId]) {
                            barrack.RecordKill(killerId);
                        }
                    });
                }

                const isImportantEvent = isDeath ||
                    (event.id === 'sendDamage' && event.isMissed !== true);
                const detailedText = eventTextConstructor.GetEventText(event, locale, 'detailed');
                if (detailedText) {
                    await output.log(detailedText, { useConsole: true, channelLevel: 'detail' });
                }

                if (isImportantEvent) {
                    const importantText = eventTextConstructor.GetEventText(event, locale, 'short');
                    if (importantText) {
                        await output.log(importantText, { useConsole: true, channelLevel: 'important' });
                    }
                }
            }

            let consequences = [];
            if (Object.prototype.hasOwnProperty.call(event, 'consequences') && event.consequences.length > 0) {
                consequences = structuredClone(event.consequences);
            }

            arenaManager.RecordEvent(event, arena.turn.number);

            if (event.timing === 'before') {
                event.timing = 'during';
                event.consequences = [];
                eventStack.push(event);
            }

            consequences.forEach(consequence => {
                eventStack.push(consequence);
            });
        }
        console.assert(failSafe > 0, 'Infinite loop or too many events');
        console.assert(eventStack.length === 0, 'Not all events were processed');
    },
};
