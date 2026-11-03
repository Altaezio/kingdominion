const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const barracks = require('../source/fighters/barracks.js');
const guildData = require('../source/persistence/guildData.js');

test('recording kills increments and persists the fighter kill total', t => {
    const guildId = `904${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    guildData.run(guildId, () => {
        barracks.LoadAllFighters();
        const fighterHolder = barracks.GetFighterHolder();
        fighterHolder.allFighters = {
            1: { id: 1, name: 'Killer', kills: 2 },
            2: { id: 2, name: 'Legacy killer' },
        };
        barracks.SaveFighters();

        barracks.RecordKill(1);
        barracks.RecordKill(2);

        const savedFighters = JSON.parse(fs.readFileSync(
            path.join(guildDirectory, 'fighters.json'),
            'utf8',
        )).allFighters;
        assert.equal(savedFighters[1].kills, 3);
        assert.equal(savedFighters[2].kills, 1);
        assert.throws(() => barracks.RecordKill(99), /unknown fighter 99/);
    });
});
