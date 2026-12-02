const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const guildData = require('../source/persistence/guildData.js');
const userHandler = require('../source/fighters/userHandler.js');

test('userHandler creates users once and resolves guild-local and Discord identities', t => {
    const guildId = `908${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const guildDirectory = path.join(__dirname, '..', 'data', 'guilds', guildId);
    t.after(() => fs.rmSync(guildDirectory, { recursive: true, force: true }));

    guildData.run(guildId, () => {
        const firstUser = userHandler.GetLocalUserByDiscordUser({
            id: 'discord-1',
            globalName: 'First player',
            username: 'first-account-name',
        });
        const repeatedUser = userHandler.GetLocalUserByDiscordUser({
            id: 'discord-1',
            globalName: 'Renamed Discord profile',
            username: 'first-account-name',
        });
        const secondUser = userHandler.GetLocalUserByDiscordUser({
            id: 'discord-2',
            username: 'Second player',
        });

        assert.deepEqual(firstUser, { id: 1, name: 'First player' });
        assert.deepEqual(repeatedUser, firstUser);
        assert.deepEqual(secondUser, { id: 2, name: 'Second player' });
        assert.deepEqual(userHandler.GetLocalUserByDiscordId('discord-1'), firstUser);
        assert.deepEqual(userHandler.GetLocalUserByLocalName('First player'), firstUser);
        assert.deepEqual(userHandler.GetLocalUserByLocalId(2), secondUser);
        assert.equal(userHandler.GetUserAccountIdByLocalName('Second player'), 'discord-2');
        assert.equal(userHandler.GetUserAccountIdByLocalId(1), 'discord-1');
        assert.equal(userHandler.GetLocalUserByDiscordId('unknown-discord-user'), undefined);

        const savedConfig = JSON.parse(
            fs.readFileSync(path.join(guildDirectory, 'users.json'), 'utf8'),
        );
        assert.deepEqual(savedConfig, {
            users: {
                'discord-1': { id: 1, name: 'First player' },
                'discord-2': { id: 2, name: 'Second player' },
            },
            nextUserNumber: 3,
        });
    });
});
