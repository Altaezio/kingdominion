const assert = require('node:assert/strict');
const test = require('node:test');
const arenaManager = require('../source/combat/arenaManager.js');
const barracks = require('../source/fighters/barracks.js');
const guildData = require('../source/persistence/guildData.js');

test('map visualization draws north at the top and only renders in-bounds tiles', () => {
    const originalGetArena = arenaManager.GetArena;
    const originalGetFighterById = barracks.GetFighterById;
    const originalGetSettings = guildData.getSettings;
    const arena = {
        width: 3,
        height: 3,
        map: {
            '0;0': [1],
            '2;1': [2],
            '1;2': [3],
        },
        fighterData: {
            1: { isOutOfCombat: false },
            2: { isOutOfCombat: false },
            3: { isOutOfCombat: false },
        },
    };

    arenaManager.GetArena = () => arena;
    barracks.GetFighterById = fighterId => ({ icon: { 1: 'S', 2: 'N', 3: 'X' }[fighterId] });
    guildData.getSettings = () => ({ emptyTile: '.' });

    try {
        assert.equal(arenaManager.GetMapVisualisation(), '.X.\n..N\nS..\n');
    }
    finally {
        arenaManager.GetArena = originalGetArena;
        barracks.GetFighterById = originalGetFighterById;
        guildData.getSettings = originalGetSettings;
    }
});
