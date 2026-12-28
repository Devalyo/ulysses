const fs = require('node:fs');
const path = require('node:path');

const commandsPath = path.join(__dirname, '..', 'commands');

module.exports.loadCommands = () => {
    const commands = [];
    for (const file of fs.readdirSync(commandsPath).filter((name) => name.endsWith('.js'))) {
        const command = require(path.join(commandsPath, file));
        if ('data' in command && 'execute' in command) {
            commands.push(command);
        } else {
            console.log(`[WARNING] The command at ${file} is missing a required "data" or "execute" property.`);
        }
    }
    return commands;
};
