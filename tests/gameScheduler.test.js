const assert = require('node:assert/strict');
const test = require('node:test');
const schedule = require('node-schedule');
const gameScheduler = require('../source/scheduling/gameScheduler.js');
const barracks = require('../source/fighters/barracks.js');
const discordGameAdapter = require('../source/discord/discordGameAdapter.js');
const guildData = require('../source/persistence/guildData.js');
const modifierManager = require('../source/modifiers/modifierManager.js');
const surveyManager = require('../source/modifiers/modifierSurvey.js');

test('guild game scheduling does not replace existing game or survey jobs', t => {
	const guildId = `scheduler-test-${process.pid}-${Date.now()}`;
	const jobNames = [
		`runningGame:${guildId}`,
		`startModifierSurvey:${guildId}`,
		`closeModifierSurvey:${guildId}`,
	];
	t.after(() => {
		for (const jobName of jobNames)
			schedule.cancelJob(jobName);
	});

	const client = {
		channels: {
			cache: {
				get: id => ({ id }),
			},
		},
	};
	const settings = {};

	assert.equal(gameScheduler.ScheduleGuildGame(client, guildId, settings, 'default-channel'), true);
	const originalJobs = jobNames.map(jobName => schedule.scheduledJobs[jobName]);
	assert.ok(originalJobs.every(Boolean));
	const nextGameRun = originalJobs[0].nextInvocation().toDate();
	assert.equal(nextGameRun.getHours(), 9);
	assert.equal(nextGameRun.getMinutes(), 0);

	assert.equal(gameScheduler.ScheduleGuildGame(client, guildId, settings, 'another-channel'), false);
	assert.deepEqual(jobNames.map(jobName => schedule.scheduledJobs[jobName]), originalJobs);
});

test('guild game scheduling rejects a configured combat channel that cannot be resolved', () => {
	const guildId = `scheduler-invalid-channel-${process.pid}-${Date.now()}`;
	const client = { channels: { cache: { get: () => undefined } } };

	assert.throws(
		() => gameScheduler.ScheduleGuildGame(
			client,
			guildId,
			{ detailedLogsChannelId: 'missing-channel' },
			'default-channel'
		),
		/Combat log channel 'missing-channel' \(detailedLogsChannelId\) is unavailable/
	);
	assert.equal(schedule.scheduledJobs[`runningGame:${guildId}`], undefined);
});

test('scheduled game and survey callbacks run in the guild context', async t => {
	const original = {
		scheduleJob: schedule.scheduleJob,
		runGuild: guildData.run,
		getSettings: guildData.getSettings,
		runCombat: discordGameAdapter.RunCombat,
		loadModifiers: modifierManager.LoadModifiers,
		startSurvey: surveyManager.StartSurvey,
		getSurvey: surveyManager.GetCurrentSurvey,
		closeSurvey: surveyManager.CloseSurvey,
		loadFighters: barracks.LoadAllFighters,
	};
	t.after(() => {
		schedule.scheduleJob = original.scheduleJob;
		guildData.run = original.runGuild;
		guildData.getSettings = original.getSettings;
		discordGameAdapter.RunCombat = original.runCombat;
		modifierManager.LoadModifiers = original.loadModifiers;
		surveyManager.StartSurvey = original.startSurvey;
		surveyManager.GetCurrentSurvey = original.getSurvey;
		surveyManager.CloseSurvey = original.closeSurvey;
		barracks.LoadAllFighters = original.loadFighters;
	});

	const guildId = `scheduler-callback-test-${process.pid}-${Date.now()}`;
	const channels = new Map([
		['detail', { id: 'detail' }],
		['important', { id: 'important' }],
		['report', { id: 'report' }],
		['survey', { id: 'survey' }],
		['survey-from-record', { id: 'survey-from-record' }],
	]);
	const client = { channels: { cache: channels } };
	const settings = {
		detailedLogsChannelId: 'detail',
		importantLogsChannelId: 'important',
		reportChannelId: 'report',
		surveyChannelId: 'survey',
	};
	const jobs = new Map();
	const guildContexts = [];
	const combatCalls = [];
	const surveyStarts = [];
	const surveyCloses = [];
	let currentSurvey;
	let fighterLoadCount = 0;
	let modifierLoadCount = 0;

	schedule.scheduleJob = (name, rule, callback) => {
		jobs.set(name, { rule, callback });
		return {};
	};
	guildData.run = async (id, callback) => {
		guildContexts.push(id);
		return callback();
	};
	guildData.getSettings = () => settings;
	discordGameAdapter.RunCombat = (...args) => combatCalls.push(args);
	modifierManager.LoadModifiers = () => modifierLoadCount++;
	surveyManager.StartSurvey = async (...args) => surveyStarts.push(args);
	surveyManager.GetCurrentSurvey = () => currentSurvey;
	surveyManager.CloseSurvey = async (...args) => {
		surveyCloses.push(args);
		return { appliedModifiers: [{}, {}] };
	};
	barracks.LoadAllFighters = () => fighterLoadCount++;

	assert.equal(
		gameScheduler.ScheduleGuildGame(client, guildId, settings, 'default'),
		true
	);
	assert.equal(jobs.get(`runningGame:${guildId}`).rule, '0 9 * * 1-5');
	assert.equal(jobs.get(`startModifierSurvey:${guildId}`).rule, '0 10 * * 6');
	assert.equal(jobs.get(`closeModifierSurvey:${guildId}`).rule, '0 20 * * 0');

	await jobs.get(`runningGame:${guildId}`).callback();
	const [combatChannels, seed, combatOptions] = combatCalls[0];
	assert.deepEqual(combatChannels, {
		detail: channels.get('detail'),
		important: channels.get('important'),
		summary: channels.get('report'),
	});
	assert.equal(seed, undefined);
	assert.deepEqual(combatOptions, { turnDelaySeconds: 30 * 60, actionDelaySeconds: 30 });

	await jobs.get(`startModifierSurvey:${guildId}`).callback();
	assert.deepEqual(surveyStarts, [[channels.get('survey'), modifierManager]]);

	currentSurvey = { status: 'closed' };
	await jobs.get(`closeModifierSurvey:${guildId}`).callback();
	assert.equal(surveyCloses.length, 0);

	currentSurvey = { status: 'open', channelId: 'survey-from-record' };
	await jobs.get(`closeModifierSurvey:${guildId}`).callback();
	assert.equal(fighterLoadCount, 1);
	assert.equal(modifierLoadCount, 2);
	assert.deepEqual(surveyCloses, [[barracks, modifierManager, channels.get('survey-from-record')]]);

	currentSurvey = { status: 'open', channelId: 'unavailable-survey-channel' };
	await jobs.get(`closeModifierSurvey:${guildId}`).callback();
	assert.equal(fighterLoadCount, 2);
	assert.equal(modifierLoadCount, 3);
	assert.deepEqual(surveyCloses[1], [barracks, modifierManager, channels.get('survey')]);
	assert.deepEqual(guildContexts, [guildId, guildId, guildId, guildId, guildId]);
});

test('scheduled survey start skips missing channels and logs survey start errors', async t => {
	const original = {
		scheduleJob: schedule.scheduleJob,
		runGuild: guildData.run,
		loadModifiers: modifierManager.LoadModifiers,
		startSurvey: surveyManager.StartSurvey,
		consoleError: console.error,
	};
	t.after(() => {
		schedule.scheduleJob = original.scheduleJob;
		guildData.run = original.runGuild;
		modifierManager.LoadModifiers = original.loadModifiers;
		surveyManager.StartSurvey = original.startSurvey;
		console.error = original.consoleError;
	});

	const guildId = `scheduler-survey-test-${process.pid}-${Date.now()}`;
	const channels = new Map([
		['detail', { id: 'detail' }],
		['important', { id: 'important' }],
		['report', { id: 'report' }],
		['survey', { id: 'survey' }],
	]);
	const jobs = new Map();
	const errors = [];
	let modifierLoadCount = 0;
	let surveyStartCount = 0;
	schedule.scheduleJob = (name, rule, callback) => {
		jobs.set(name, { rule, callback });
		return {};
	};
	guildData.run = async (id, callback) => callback();
	modifierManager.LoadModifiers = () => modifierLoadCount++;
	surveyManager.StartSurvey = async () => {
		surveyStartCount++;
		throw new Error('survey start failed');
	};
	console.error = message => errors.push(message);

	gameScheduler.ScheduleGuildGame({
		channels: { cache: channels },
	}, guildId, {
		detailedLogsChannelId: 'detail',
		importantLogsChannelId: 'important',
		reportChannelId: 'report',
		surveyChannelId: 'survey',
	}, 'default');

	const startSurvey = jobs.get(`startModifierSurvey:${guildId}`).callback;
	await startSurvey();
	assert.equal(surveyStartCount, 1);
	assert.deepEqual(errors, ['survey start failed']);

	channels.delete('survey');
	await startSurvey();
	assert.equal(surveyStartCount, 1);
	assert.equal(modifierLoadCount, 1);
});
