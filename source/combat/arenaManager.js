const fs = require('node:fs');
const crypto = require('node:crypto');
const guildData = require('../persistence/guildData.js');
const loadedArenas = new Map();

module.exports = {
    SetSeed(seed) {
        const arena = this.GetArena();
        const actualSeed = seed ?? crypto.randomBytes(16).toString('hex');
        const seedText = String(actualSeed);
        if (seedText.length === 0) {
            throw new Error('Combat seed cannot be empty');
        }

        const seedHash = crypto.createHash('sha256').update(seedText).digest();
        arena.seed = seedText;
        arena.randomState = seedHash.readUInt32LE(0) || 1;
        return seedText;
    },

    Random() {
        const arena = this.GetArena();
        if (!Number.isInteger(arena.randomState)) {
            this.SetSeed(crypto.randomBytes(16).toString('hex'));
        }

        let state = arena.randomState >>> 0;
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        arena.randomState = state >>> 0;
        return arena.randomState / 0x100000000;
    },

    ArenaIsValid(arena) {
        if (!arena ||
            !Object.prototype.hasOwnProperty.call(arena, 'state') ||
            !Object.prototype.hasOwnProperty.call(arena, 'width') ||
            !Object.prototype.hasOwnProperty.call(arena, 'height') ||
            !Object.prototype.hasOwnProperty.call(arena, 'state') ||
            !Object.prototype.hasOwnProperty.call(arena, 'paused') ||
            !Object.prototype.hasOwnProperty.call(arena, 'width') ||
            !Object.prototype.hasOwnProperty.call(arena, 'height') ||
            !Object.prototype.hasOwnProperty.call(arena, 'map') ||
            !Object.prototype.hasOwnProperty.call(arena, 'fighterData') ||
            !Object.prototype.hasOwnProperty.call(arena, 'log') ||
            !Object.prototype.hasOwnProperty.call(arena, 'turn') ||
            !arena.turn ||
            !Object.prototype.hasOwnProperty.call(arena.turn, 'number') ||
            !Object.prototype.hasOwnProperty.call(arena.turn, 'turnOrder') ||
            !Object.prototype.hasOwnProperty.call(arena.turn, 'currentTurnTakerInd')) {

            return false;
        }
        return true;
    },

    LoadArena(arenaName) {
        try {
            loadedArenas.set(guildData.getDataContextKey(), JSON.parse(fs.readFileSync(guildData.getFilePath(`${arenaName}.json`), 'utf8')));
        }
        catch (error) {
            const currentTime = new Date();
            console.log(`[${ currentTime.toLocaleString('fr-FR') }]: Error loading ${arenaName}: \n${error}`);
        }
        if (!this.ArenaIsValid(loadedArenas.get(guildData.getDataContextKey()))) {
            const currentTime = new Date();
            console.log(`[${ currentTime.toLocaleString('fr-FR') }]: Invalid properties. Reseting arena`);
            this.ResetArena();
        }
        {
            const currentTime = new Date();
            console.log(`[${ currentTime.toLocaleString('fr-FR') }]: Arena loaded`);
        }
    },

    GetArena(arenaName = 'currentArena') {
        if (loadedArenas.get(guildData.getDataContextKey()) === undefined) {
            this.LoadArena(arenaName);
        }
        return loadedArenas.get(guildData.getDataContextKey());
    },

    SaveArena(arenaName) {
        const arena = loadedArenas.get(guildData.getDataContextKey());
        if (arena === undefined) {
            return;
        }
        const currentTime = new Date();
        arena['date'] = currentTime.toLocaleString('fr-FR');
        const data = JSON.stringify(arena, null, 4);
        fs.writeFileSync(guildData.getFilePath(`${arenaName}.json`), data);
        console.log(`[${ currentTime.toLocaleString('fr-FR') }]: Arena '${arenaName}' saved`);
    },

    ResetArena() {
        loadedArenas.set(guildData.getDataContextKey(), {
            state: 'initialisation',
            turn: {
                number: 0,
                turnOrder: [],
                currentTurnTakerInd: 0,
            },
            paused: false,
            width: 5,
            height: 5,
            map: {},
            fighterData: {},
            log: [],
            eventHistory: [],
            summaryLog: [],
        });
        this.SaveArena('currentArena');
    },

    RecordEvent(event, turnNumber) {
        const arena = this.GetArena();
        if (!Object.prototype.hasOwnProperty.call(arena, 'eventHistory')) {
            arena.eventHistory = [];
        }
        arena.eventHistory.push({
            sequence: arena.eventHistory.length,
            timestamp: new Date().toISOString(),
            turn: turnNumber,
            event: structuredClone(event),
            stateAfter: {
                map: structuredClone(arena.map),
                fighterData: structuredClone(arena.fighterData),
            },
        });
    },

    GetState() {
        return this.GetArena().state;
    },

    SetState(newState) {
        const arena = this.GetArena();
        const oldState = arena.state;
        console.assert(newState === 'initialisation' ||
            newState === 'battling' ||
            newState === 'finished',
        `'${newState}' is not a proper state`);
        arena.state = newState;
        {
            const currentTime = new Date();
            console.log(`[${ currentTime.toLocaleString('fr-FR') }]: arena state from ${oldState} to ${arena.state}`);
        }
    },

    GetSpawnPositions(nToSpawn) {
        const spawns = [];
        for (let i = 0; i < nToSpawn; i++) {
            let position = this.GetRandomPos();
            while (spawns.indexOf(position) >= 0) {
                position = this.GetRandomPos();
            }
            spawns.push(position);
        }
        return spawns;
    },

    GetSpawnPoints(nToSpawn) {
        const arena = this.GetArena();
        const positions = [];
        for (let y = 0; y < arena.height; y++) {
            for (let x = 0; x < arena.width; x++) {
                positions.push({ x, y });
            }
        }

        const shuffle = (items) => {
            for (let index = items.length - 1; index > 0; index--) {
                const randomIndex = Math.floor(this.Random() * (index + 1));
                [items[index], items[randomIndex]] = [items[randomIndex], items[index]];
            }
            return items;
        };

        if (nToSpawn <= 0 || nToSpawn > positions.length) {
            return [];
        }

        shuffle(positions);

        const distanceSquared = (first, second) => {
            const xDistance = first.x - second.x;
            const yDistance = first.y - second.y;
            return xDistance * xDistance + yDistance * yDistance;
        };
        const nearestDistances = (points) => points.map((point, pointIndex) => {
            let nearest = Infinity;
            points.forEach((other, otherIndex) => {
                if (pointIndex !== otherIndex) {
                    nearest = Math.min(nearest, distanceSquared(point, other));
                }
            });
            return nearest;
        });
        const score = (points) => {
            const distances = nearestDistances(points);
            const minimum = Math.min(...distances);
            const maximum = Math.max(...distances);
            return { spread: maximum - minimum, minimum };
        };
        const isBetter = (candidate, best) => candidate.spread < best.spread ||
            (candidate.spread === best.spread && candidate.minimum > best.minimum);

        let bestPoints;
        let bestScore = { spread: Infinity, minimum: -Infinity };
        const combinationLimit = 250000;
        let combinations = 1;
        for (let index = 1; index <= nToSpawn; index++) {
            combinations = combinations * (positions.length - nToSpawn + index) / index;
        }

        if (combinations <= combinationLimit) {
            const selected = [];
            const search = (nextIndex) => {
                if (selected.length === nToSpawn) {
                    const candidateScore = score(selected);
                    if (isBetter(candidateScore, bestScore)) {
                        bestPoints = selected.map(point => ({ ...point }));
                        bestScore = candidateScore;
                    }
                    return;
                }

                const remaining = nToSpawn - selected.length;
                for (let index = nextIndex; index <= positions.length - remaining; index++) {
                    selected.push(positions[index]);
                    search(index + 1);
                    selected.pop();
                }
            };
            search(0);
        }
        else {
            bestPoints = [positions[0]];
            while (bestPoints.length < nToSpawn) {
                let farthestPosition;
                let farthestDistance = -1;
                positions.forEach(position => {
                    if (bestPoints.some(point => point.x === position.x && point.y === position.y)) {
                        return;
                    }
                    const nearest = Math.min(...bestPoints.map(point => distanceSquared(position, point)));
                    if (nearest > farthestDistance) {
                        farthestPosition = position;
                        farthestDistance = nearest;
                    }
                });
                bestPoints.push(farthestPosition);
            }
        }

        return shuffle(bestPoints);
    },

    GetObjectsAtPosition(position) {
        const arena = this.GetArena();
        const positionStr = `${position.x};${position.y}`;
        if (positionStr in arena.map) {
            return arena.map[positionStr];
        }
        else {
            return [];
        }
    },

    GetObjectsAtPositionXY(x, y) {
        return this.GetObjectsAtPosition({ 'x': x, 'y': y });
    },

    MoveObject(objectId, newPosition) { // TODO find where to check if can move !!!
        const arena = this.GetArena();
        if (!Number.isInteger(newPosition.x) || !Number.isInteger(newPosition.y) ||
            newPosition.x < 0 || newPosition.x >= arena.width ||
            newPosition.y < 0 || newPosition.y >= arena.height) {
            return false;
        }

        const oldPosition = this.GetObjectPosition(objectId);
        console.assert(oldPosition != undefined, `Object ${objectId} not found`);
        if (oldPosition === undefined) {
            return false;
        }

        const oldPositionStr = `${oldPosition.x};${oldPosition.y}`;
        const newPositionStr = `${newPosition.x};${newPosition.y}`;

        const oldInd = arena.map[oldPositionStr].indexOf(objectId);
        arena.map[oldPositionStr].splice(oldInd, 1);
        if (!Object.prototype.hasOwnProperty.call(arena.map, newPositionStr)) {
            arena.map[newPositionStr] = [];
        }
        arena.map[newPositionStr] = arena.map[newPositionStr].concat(objectId);
        arena.map[newPositionStr].sort((firstId, secondId) =>
            Number(arena.fighterData[firstId]?.isOutOfCombat === true) -
            Number(arena.fighterData[secondId]?.isOutOfCombat === true),
        );

        if (arena.map[oldPositionStr].length == 0) {
            delete arena.map[oldPositionStr];
        }
        return true;
    },

    MoveObjectXY(objectId, x, y) {
        return this.MoveObject(objectId, { 'x': x, 'y': y });
    },

    // 'objectIds' can be one id or an array of ids
    AddObjectsToPosition(objectIds, position) {
        const arena = this.GetArena();
        const positionStr = `${position.x};${position.y}`;
        if (!Object.prototype.hasOwnProperty.call(arena.map, positionStr)) {
            arena.map[positionStr] = [];
        }
        arena.map[positionStr] = arena.map[positionStr].concat(objectIds);
    },

    // 'objectIds' can be one id or an array of ids
    AddObjectsToPositionXY(objectIds, x, y) {
        this.AddObjectsToPosition(objectIds, { 'x': x, 'y': y });
    },

    GetObjectPosition(objectId) {
        const arena = this.GetArena();
        for (const key in arena.map) {
            for (const subKey in arena.map[key]) {
                if (arena.map[key][subKey] == objectId) {
                    const posArray = key.split(';');
                    return { 'x': Number(posArray[0]), 'y': Number(posArray[1]) };
                }
            }
        }

        {
            const currentTime = new Date();
            console.log(`[${ currentTime.toLocaleString('fr-FR') }]: object with id ${objectId} not found in map:\n${this.GetMapVisualisation()}`);
        }
        return undefined;
    },

    RemoveObject(objectId) {
        const arena = this.GetArena();
        for (const key in arena.map) {
            const index = arena.map[key].indexOf(objectId);
            if (index >= 0) {
                arena.map[key].splice(index, 1);
            }
        }
    },

    SortToLast(objectId) {
        const arena = this.GetArena();
        for (const key in arena.map) {
            const index = arena.map[key].indexOf(objectId);
            if (index >= 0) {
                const temp = arena.map[key][index];
                arena.map[key].splice(index, 1);
                arena.map[key].push(temp);
            }
        }
    },

    GetRandomPos() {
        const arena = this.GetArena();
        const position = {};
        position.x = Math.floor(this.Random() * arena.width);
        position.y = Math.floor(this.Random() * arena.height);
        return position;
    },

    GetMapVisualisation() {
        const barrack = require('../fighters/barracks.js');
        const arena = this.GetArena();
        let visu = '';
        for (let y = arena.height - 1; y >= 0; y--) {
            for (let x = 0; x < arena.width; x++) {
                const positionStr = `${x};${y}`;
                if (Object.prototype.hasOwnProperty.call(arena.map, positionStr)) {
                    const fighterId = arena.map[positionStr][0];
                    if (arena.fighterData[fighterId].isOutOfCombat) {
                        visu = visu.concat('☠️');
                    }
                    else {
                        const fighter = barrack.GetFighterById(fighterId);
                        visu = visu.concat(fighter.icon);
                    }
                }
                else {
                    visu = visu.concat(guildData.getSettings().emptyTile ?? '⬛');
                }
            }
            visu = visu.concat('\n');
        }
        return visu;
    },

    AddFighter(fighter, position) {
        const arena = this.GetArena();
        this.AddObjectsToPosition(fighter.id, position);
        arena.fighterData[fighter.id] = {
            isOutOfCombat: false,
            modifierIds: [...fighter.baseModifierIds],
            modifierData: structuredClone(fighter.baseModifierData),
        };
    },

    AppendLogEntry(entry) {
        const arena = this.GetArena();
        arena.log.push(entry);
    },

    AppendSummaryEntry(entry, turn) {
        const arena = this.GetArena();
        if (!Array.isArray(arena.summaryLog)) {
            arena.summaryLog = [];
        }
        arena.summaryLog.push({ ...entry, turn });
    },

    RecordDeath(fighterId, killerId, turn) {
        const arena = this.GetArena();
        if (!Array.isArray(arena.summaryLog)) {
            arena.summaryLog = [];
        }
        if (arena.summaryLog.some(entry => String(entry.fighterId) === String(fighterId))) {
            return false;
        }

        arena.summaryLog.push({ fighterId, killerId, turn });
        return true;
    },
};