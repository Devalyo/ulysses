const { REST, Routes } = require('discord.js');
const { clientId, guildIds, token } = require('./config.js');
const { loadCommands } = require('./utils/load-commands.js');

// node deploy-commands.js            registers the commands
// node deploy-commands.js --clear    removes them
// Add --global to use every server, even when guildId is set.
const clear = process.argv.includes('--clear');
const global = process.argv.includes('--global') || guildIds.length === 0;

const body = clear ? [] : loadCommands().map((command) => command.data.toJSON());
const routes = global
    ? [Routes.applicationCommands(clientId)]
    : guildIds.map((guildId) => Routes.applicationGuildCommands(clientId, guildId));

(async () => {
    const rest = new REST().setToken(token);
    for (const route of routes) {
        try {
            const data = await rest.put(route, { body });
            console.log(`${route}: ${clear ? 'commands removed' : `${data.length} commands registered`}`);
        } catch (error) {
            console.error(`${route} failed:`, error);
            process.exitCode = 1;
        }
    }
})();
