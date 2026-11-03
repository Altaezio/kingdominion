const assert = require('node:assert/strict');
const test = require('node:test');
const runCommand = require('../commands/kingdominion/run.js');
const guildData = require('../source/persistence/guildData.js');
const gameScheduler = require('../source/scheduling/gameScheduler.js');

test('/run schedules the game and sends a public confirmation', async t => {
	const original = {
		getGuildId: guildData.getGuildId,
		getSettings: guildData.getSettings,
		scheduleGuildGame: gameScheduler.ScheduleGuildGame,
	};
	t.after(() => {
		guildData.getGuildId = original.getGuildId;
		guildData.getSettings = original.getSettings;
		gameScheduler.ScheduleGuildGame = original.scheduleGuildGame;
	});

	const actions = [];
	const settings = { detailedLogsChannelId: 'combat-channel' };
	const client = { id: 'client' };
	guildData.getGuildId = () => 'guild-123';
	guildData.getSettings = () => settings;
	gameScheduler.ScheduleGuildGame = (...args) => actions.push({ type: 'schedule', args });

	const interaction = {
		client,
		channelId: 'command-channel',
		locale: 'en-US',
		async reply(payload) {
			actions.push({ type: 'reply', payload });
		},
	};

	await runCommand.execute(interaction);

	assert.equal(actions[0].type, 'schedule');
	assert.deepEqual(actions[0].args, [client, 'guild-123', settings, 'command-channel']);
	assert.equal(actions[1].type, 'reply');
	assert.equal(actions[1].payload.content, 'Game scheduled.');
	assert.equal(Object.hasOwn(actions[1].payload, 'flags'), false);
});
