const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const barracks = require('../source/fighters/barracks.js');
const guildData = require('../source/persistence/guildData.js');
const modifierManager = require('../source/modifiers/modifierManager.js');
const modifierPool = require('../source/modifiers/modifierPool.js');

async function withFighterHolder(t, allFighters, callback) {
    const guildId = `907${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    await guildData.run(guildId, async () => {
        barracks.LoadAllFighters();
        const holder = barracks.GetFighterHolder();
        holder.allFighters = allFighters;
        holder.nextId = Math.max(-1, ...Object.keys(allFighters).map(Number)) + 1;
        await callback(holder, guildDirectory);
    });
}

test('barracks name checks, owner rosters, autocomplete, and full-name lookups use fighter state', async t => {
    const fighters = {
        '0': { id: 0, name: 'Alice', icon: '🐉', userLocalId: 1 },
        '1': { id: 1, name: 'Ally', icon: '🦊', userLocalId: 2 },
        '2': { id: 2, name: 'Alice retired', icon: '🐻', userLocalId: 1, isRetired: true },
        '3': { id: 3, name: 'Bob', icon: '🐼', userLocalId: 1 },
    };

    await withFighterHolder(t, fighters, () => {
        assert.equal(barracks.NameIsTaken('Alice'), true);
        assert.equal(barracks.NameIsTaken('Alice', 0), false);
        assert.equal(barracks.NameIsTaken('Unknown'), false);
        assert.deepEqual(barracks.GetFightersForUser(1), [fighters['0'], fighters['3']]);
        assert.deepEqual(
            barracks.GetFightersForAutocomplete(1, 'AL').map(fighter => fighter.name),
            ['Alice', 'Alice retired', 'Ally'],
        );
        assert.deepEqual(
            barracks.GetFightersForAutocomplete(undefined, 'AL').map(fighter => fighter.name),
            ['Alice', 'Ally', 'Alice retired'],
        );
        assert.strictEqual(barracks.GetFighterById(0), fighters['0']);
        assert.strictEqual(barracks.GetFighterByName('Ally'), fighters['1']);
        assert.equal(barracks.GetFighterFullName(fighters['0']), '🐉 Alice');
        assert.equal(barracks.GetFighterFullNameById(0), '🐉 Alice');
        assert.equal(barracks.GetFighterFullName(undefined), undefined);
    });
});

test('barracks adds modifiers without sharing default data and persists match results', async t => {
    const originalGetModifier = modifierManager.GetModifier;
    const defaultData = { charges: 2 };
    modifierManager.GetModifier = id => {
        if (id === 'missing') {
            return undefined;
        }
        return id === 'shield' ? { id, defaultData } : { id };
    };
    t.after(() => {
        modifierManager.GetModifier = originalGetModifier;
    });

    await withFighterHolder(t, {
        '0': {
            id: 0,
            name: 'Winner',
            baseModifierIds: ['health'],
            baseModifierData: {},
            currentTeamId: 1,
            wins: 3,
            losses: 1,
        },
        '1': {
            id: 1,
            name: 'Loser',
            baseModifierIds: [],
            baseModifierData: {},
            currentTeamId: 2,
            wins: 0,
            losses: 0,
        },
    }, (holder, guildDirectory) => {
        const winner = holder.allFighters['0'];
        assert.equal(barracks.AddModifierToFighter(0, 'shield'), true);
        assert.deepEqual(winner.baseModifierIds, ['health', 'shield']);
        assert.deepEqual(winner.baseModifierData.shield, defaultData);
        assert.notStrictEqual(winner.baseModifierData.shield, defaultData);
        winner.baseModifierData.shield.charges = 1;
        assert.equal(defaultData.charges, 2);

        assert.equal(barracks.AddModifierToFighter(0, 'health'), false);
        assert.equal(barracks.AddModifierToFighter(0, 'missing'), false);
        assert.equal(barracks.AddModifierToFighter(0, 'stateless'), true);
        assert.deepEqual(winner.baseModifierIds, ['health', 'shield', 'stateless']);
        assert.equal(Object.hasOwn(winner.baseModifierData, 'stateless'), false);

        barracks.RecordMatchResult([0, 1, 99], 1);
        assert.equal(winner.wins, 4);
        assert.equal(winner.losses, 1);
        assert.equal(holder.allFighters['1'].wins, 0);
        assert.equal(holder.allFighters['1'].losses, 1);

        const savedFighters = JSON.parse(
            fs.readFileSync(path.join(guildDirectory, 'fighters.json'), 'utf8'),
        ).allFighters;
        assert.equal(savedFighters['0'].wins, 4);
        assert.equal(savedFighters['1'].losses, 1);
    });
});

test('CreateFighter initializes and persists fighter identity, stats, modifiers, and defaults', async t => {
    const originalGetNewFighterModifierIds = modifierPool.GetNewFighterModifierIds;
    const expectedModifierOptions = { mode: 'choose', choices: ['health'] };
    let receivedModifierOptions;
    modifierPool.GetNewFighterModifierIds = (modifierIds, options) => {
        assert.ok(modifierIds.includes('health'));
        receivedModifierOptions = options;
        return ['health'];
    };
    t.after(() => {
        modifierPool.GetNewFighterModifierIds = originalGetNewFighterModifierIds;
    });

    modifierManager.LoadModifiers();
    const healthDefaultData = modifierManager.GetModifier('health').defaultData;
    await withFighterHolder(t, {}, (holder, guildDirectory) => {
        const fighter = barracks.CreateFighter(
            'New fighter',
            '🐉',
            12,
            {
                modifierMode: expectedModifierOptions.mode,
                modifierChoices: expectedModifierOptions.choices,
            },
        );

        assert.equal(receivedModifierOptions.mode, 'choose');
        assert.strictEqual(receivedModifierOptions.choices, expectedModifierOptions.choices);
        assert.deepEqual(fighter, {
            id: 0,
            type: 'fighter',
            name: 'New fighter',
            icon: '🐉',
            userLocalId: 12,
            baseModifierIds: ['health'],
            baseModifierData: { health: healthDefaultData },
            currentTeamId: 0,
            wins: 0,
            losses: 0,
            kills: 0,
        });
        assert.strictEqual(holder.allFighters['0'], fighter);
        assert.equal(holder.nextId, 1);
        const savedFighter = JSON.parse(
            fs.readFileSync(path.join(guildDirectory, 'fighters.json'), 'utf8'),
        ).allFighters['0'];
        assert.deepEqual(savedFighter, fighter);
        assert.notStrictEqual(savedFighter.baseModifierData.health, healthDefaultData);
    });
});
