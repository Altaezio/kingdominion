const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const barracks = require('../source/fighters/barracks.js');
const guildData = require('../source/persistence/guildData.js');
const modifierPool = require('../source/modifiers/modifierPool.js');
const modifierManager = require('../source/modifiers/modifierManager.js');

test('default modifier IDs are returned as an independent copy', () => {
    const firstCall = modifierPool.GetDefaultModifierIds();
    firstCall.pop();

    assert.deepEqual(modifierPool.GetDefaultModifierIds(), [
        'health',
        'vision',
        'simpleAttack',
        'simpleCrossMove',
    ]);
});

test('random seasonal survey choices exclude defaults but can be reused in later surveys', () => {
    const allModifierIds = [
        ...modifierPool.GetDefaultModifierIds(),
        'modA',
        'modB',
        'modC',
        'modD',
        'modE',
        'modF',
    ];
    const firstSurvey = modifierPool.SelectRandomModifiersForSurvey(allModifierIds, 5, () => 0);
    const secondSurvey = modifierPool.SelectRandomModifiersForSurvey(allModifierIds, 5, () => 0);

    assert.deepEqual(firstSurvey, ['modA', 'modB', 'modC', 'modD', 'modE']);
    assert.deepEqual(secondSurvey, firstSurvey);
    assert.throws(
        () => modifierPool.SelectRandomModifiersForSurvey(allModifierIds, 7, () => 0),
        /only 6 exist/,
    );
    assert.throws(
        () => modifierPool.SelectRandomModifiersForSurvey(allModifierIds, 1, () => 1),
        /Random source must return a value in the range \[0, 1\)/,
    );
});

test('survey choices are removed from the pool and used for new fighters', t => {
    const guildId = `903${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    const modifierIds = [
        'health',
        'vision',
        'simpleAttack',
        'simpleCrossMove',
        'modA',
        'modB',
        'modC',
        'modD',
        'modE',
    ];
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    guildData.run(guildId, () => {
        assert.deepEqual(
            modifierPool.GetSurveyableModifierIds(modifierIds),
            ['modA', 'modB', 'modC', 'modD', 'modE'],
        );

        const firstSurveyModifiers = modifierPool.SelectModifiersForSurvey(modifierIds, 3, () => 0);
        assert.deepEqual(firstSurveyModifiers, ['modA', 'modB', 'modC']);
        assert.deepEqual(modifierPool.GetSurveyableModifierIds(modifierIds), ['modD', 'modE']);

        modifierPool.RecordCompletedSurvey('survey-1', firstSurveyModifiers);
        const secondSurveyModifiers = modifierPool.SelectModifiersForSurvey(modifierIds, 2, () => 0);
        assert.deepEqual(secondSurveyModifiers, ['modD', 'modE']);
        modifierPool.RecordCompletedSurvey('survey-2', secondSurveyModifiers);

        const ledger = JSON.parse(fs.readFileSync(
            path.join(guildDirectory, 'modifierSurveyHistory.json'),
            'utf8',
        ));
        assert.deepEqual(ledger.surveys.map(survey => survey.id), ['survey-1', 'survey-2']);
        assert.deepEqual(ledger.consumedModifierIds, ['modA', 'modB', 'modC', 'modD', 'modE']);

        const fighterModifiers = modifierPool.GetNewFighterModifierIds(modifierIds, { random: () => 0 });
        assert.deepEqual(fighterModifiers, [
            'health',
            'vision',
            'simpleAttack',
            'simpleCrossMove',
            'modA',
            'modD',
        ]);
        assert.deepEqual(modifierPool.GetSurveyableModifierIds(modifierIds), []);

        assert.deepEqual(
            modifierPool.GetNewFighterModifierIds(modifierIds, { mode: 'none' }),
            ['health', 'vision', 'simpleAttack', 'simpleCrossMove'],
        );
        assert.deepEqual(
            modifierPool.GetNewFighterModifierIds(modifierIds, {
                mode: 'choose',
                choices: ['modB', 'modE'],
            }),
            ['health', 'vision', 'simpleAttack', 'simpleCrossMove', 'modB', 'modE'],
        );
        assert.throws(
            () => modifierPool.GetNewFighterModifierIds(modifierIds, {
                mode: 'choose',
                choices: ['modE', 'modB'],
            }),
            /was not an option in survey/,
        );
        assert.throws(
            () => modifierPool.GetNewFighterModifierIds(modifierIds, { mode: 'unknown' }),
            /Unknown modifier catch-up mode: unknown/,
        );
        assert.throws(
            () => modifierPool.GetNewFighterModifierIds(modifierIds, { mode: 'choose', choices: ['modA'] }),
            /Expected 2 survey choices, received 1/,
        );
    });
});

test('open surveys and completed surveys are excluded from the available pool', t => {
    const guildId = `907${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    guildData.run(guildId, () => {
        fs.mkdirSync(guildDirectory, { recursive: true });
        fs.writeFileSync(
            path.join(guildDirectory, 'surveyableModifierIds.json'),
            JSON.stringify(['modA', 'modB', 'modC']),
        );
        fs.writeFileSync(
            path.join(guildDirectory, 'modifierSurveyHistory.json'),
            JSON.stringify({ surveys: [], consumedModifierIds: ['modA'] }),
        );
        fs.writeFileSync(
            path.join(guildDirectory, 'modifierSurvey.json'),
            JSON.stringify({ status: 'open', modifierIds: ['modB'] }),
        );

        const allModifierIds = ['health', 'modA', 'modB', 'modC', 'modD'];
        assert.deepEqual(modifierPool.GetSurveyableModifierIds(allModifierIds), ['modC', 'modD']);

        fs.writeFileSync(
            path.join(guildDirectory, 'modifierSurvey.json'),
            JSON.stringify({ status: 'closed', modifierIds: ['modB'] }),
        );
        modifierPool.RecordCompletedSurvey('closed-survey', ['modB']);
        assert.deepEqual(modifierPool.GetSurveyableModifierIds(allModifierIds), ['modC', 'modD']);
    });
});

test('invalid persisted pool data and invalid survey selections fail explicitly', t => {
    const guildId = `908${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    guildData.run(guildId, () => {
        fs.mkdirSync(guildDirectory, { recursive: true });
        const historyPath = path.join(guildDirectory, 'modifierSurveyHistory.json');
        const availablePath = path.join(guildDirectory, 'surveyableModifierIds.json');
        const modifierIds = ['health', 'modA', 'modB'];

        fs.writeFileSync(availablePath, JSON.stringify([5]));
        assert.throws(
            () => modifierPool.GetSurveyableModifierIds(modifierIds),
            /surveyableModifierIds.json must contain only modifier IDs/,
        );

        fs.writeFileSync(availablePath, JSON.stringify([]));
        fs.writeFileSync(historyPath, JSON.stringify({ surveys: [], consumedModifierIds: [5] }));
        assert.throws(
            () => modifierPool.GetSurveyableModifierIds(modifierIds),
            /consumedModifierIds must contain only modifier IDs/,
        );

        fs.writeFileSync(historyPath, JSON.stringify({
            surveys: [{ id: 5, modifierIds: ['modA'] }],
            consumedModifierIds: [],
        }));
        assert.throws(
            () => modifierPool.GetSurveyableModifierIds(modifierIds),
            /contains an invalid survey entry/,
        );

        fs.writeFileSync(historyPath, JSON.stringify({ surveys: [], consumedModifierIds: [] }));
        assert.throws(
            () => modifierPool.SelectModifiersForSurvey(modifierIds, 1, () => 1),
            /Random source must return a value in the range \[0, 1\)/,
        );
        assert.throws(
            () => modifierPool.SelectModifiersForSurvey(modifierIds, 3, () => 0),
            /Cannot select 3 survey modifiers: only 2 remain/,
        );

        modifierPool.RecordCompletedSurvey('one', ['modA']);
        modifierPool.RecordCompletedSurvey('one', ['modB']);
        assert.deepEqual(modifierPool.GetSurveyHistory(), [{ id: 'one', modifierIds: ['modA'] }]);
    });
});

test('array-format survey history is normalized into the ledger without reading the unused consumed-ID file', t => {
    const guildId = `905${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    guildData.run(guildId, () => {
        fs.mkdirSync(guildDirectory, { recursive: true });
        fs.writeFileSync(
            path.join(guildDirectory, 'modifierSurveyHistory.json'),
            JSON.stringify([{ id: 'old-survey', modifierIds: ['modA', 'modB'] }]),
        );

        assert.deepEqual(modifierPool.GetSurveyHistory(), [
            { id: 'old-survey', modifierIds: ['modA', 'modB'] },
        ]);
        const ledger = JSON.parse(fs.readFileSync(
            path.join(guildDirectory, 'modifierSurveyHistory.json'),
            'utf8',
        ));
        assert.deepEqual(ledger.consumedModifierIds, ['modA', 'modB']);
    });
});

test('barracks gives new fighters one random choice from every completed survey', t => {
    const guildId = `904${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    guildData.run(guildId, () => {
        modifierManager.LoadModifiers();
        const allModifierIds = Object.keys(modifierManager.GetModifiers());
        const surveyableModifierIds = modifierPool.GetSurveyableModifierIds(allModifierIds);
        assert.ok(surveyableModifierIds.length >= 4);
        modifierPool.RecordCompletedSurvey('survey-1', surveyableModifierIds.slice(0, 2));
        modifierPool.RecordCompletedSurvey('survey-2', surveyableModifierIds.slice(2, 4));

        barracks.LoadAllFighters();
        const fighter = barracks.CreateFighter('Test fighter', '🐉', 1);
        const earnedModifierIds = fighter.baseModifierIds.slice(4);

        assert.equal(fighter.baseModifierIds.length, 6);
        assert.ok(surveyableModifierIds.slice(0, 2).includes(earnedModifierIds[0]));
        assert.ok(surveyableModifierIds.slice(2, 4).includes(earnedModifierIds[1]));
    });
});
