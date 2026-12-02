const localGameAdapter = require('../source/combat/localGameAdapter.js');

const usage = 'Usage: npm run combat:local -- <guildId> [seed] [--resume]';

function ParseArguments(args) {
    const [guildId, ...options] = args;
    if (typeof guildId !== 'string' || !/^\d+$/.test(guildId)) {
        throw new Error(usage);
    }

    let seed;
    let resume = false;
    for (const option of options) {
        if (option === '--resume') {
            if (resume) {
                throw new Error(usage);
            }
            resume = true;
        }
        else if (option.startsWith('--') || seed !== undefined) {
            throw new Error(usage);
        }
        else {
            seed = option;
        }
    }

    if (resume && seed !== undefined) {
        throw new Error('A seed cannot be supplied when resuming a combat');
    }
    return { guildId, seed, resume };
}

async function Main(args = process.argv.slice(2)) {
    const { guildId, seed, resume } = ParseArguments(args);
    const result = await localGameAdapter.RunCombat(guildId, seed, { resumePaused: resume });

    console.log(
        `Local combat stopped: state=${result.state}, paused=${result.paused}, ` +
		`turn=${result.turnNumber}, seed=${result.seed ?? 'not set'}`,
    );
    if (result.state === 'initialisation') {
        throw new Error('No combat started. Check that the selected local guild has at least two eligible fighters.');
    }
    if (result.paused) {
        console.error('Combat is paused. Re-run with --resume to continue it.');
        process.exitCode = 1;
    }
    return result;
}

if (require.main === module) {
    Main().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}

module.exports = { ParseArguments, Main };
