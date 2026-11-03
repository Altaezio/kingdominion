const assert = require('node:assert/strict');
const test = require('node:test');
const schedule = require('node-schedule');
const gameScheduler = require('../source/scheduling/gameScheduler.js');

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
