const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits } = require('discord.js');
const { token } = require('./config.js');
const { loadCommands } = require('./utils/load-commands.js');
const { destroyAll } = require('./utils/player.js');

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
    // song titles and AI answers must never ping anyone
    allowedMentions: { parse: [] },
});

client.commands = new Collection(loadCommands().map((command) => [command.data.name, command]));
client.cooldowns = new Collection();

//load events from folder
const eventsPath = path.join(__dirname, 'events');
for (const file of fs.readdirSync(eventsPath).filter((name) => name.endsWith('.js'))) {
    const event = require(path.join(eventsPath, file));
    client[event.once ? 'once' : 'on'](event.name, (...args) => event.execute(...args));
}

client.on('error', (error) => console.error('Discord client error:', error));

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
        destroyAll();
        await client.destroy();
        process.exit(0);
    });
}

client.login(token);
