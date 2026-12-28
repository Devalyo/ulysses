const { Events, MessageFlags } = require('discord.js');
const { pookies } = require('../config.js');

const DEFAULT_COOLDOWN = 3;

/// when the command can be used again, or null if it can be used now
function checkCooldown(interaction, command) {
    const { cooldowns } = interaction.client;
    const key = `${interaction.guildId}:${command.data.name}`; // a busy server doesn't slow down the others
    const now = Date.now();
    const readyAt = cooldowns.get(key) ?? 0;
    if (now < readyAt) return readyAt;

    cooldowns.set(key, now + (command.cooldown ?? DEFAULT_COOLDOWN) * 1_000);
    return null;
}

async function runCommand(interaction, command) {
    const readyAt = checkCooldown(interaction, command);
    if (readyAt) {
        /// my girlfriend thought that the default message was rude.
        const message = pookies.includes(interaction.user.id) ? 'calma amorzinho...' : 'calma porra.';
        return interaction.reply(`${message} <t:${Math.round(readyAt / 1_000)}:R>.`);
    }

    try {
        await command.execute(interaction);
    } catch (error) {
        console.error(error);
        const content = 'There was an error while executing this command!';
        if (interaction.deferred && !interaction.replied) {
            await interaction.editReply(content);
        } else if (interaction.replied) {
            await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
        } else {
            await interaction.reply({ content, flags: MessageFlags.Ephemeral });
        }
    }
}

module.exports = {
    name: Events.InteractionCreate,
    async execute(interaction) {
        const command = interaction.client.commands.get(interaction.commandName);
        try {
            if (interaction.isAutocomplete()) {
                await command?.autocomplete?.(interaction);
            } else if (interaction.isChatInputCommand()) {
                if (!command) return console.error(`No command matching ${interaction.commandName} was found.`);
                await runCommand(interaction, command);
            }
        } catch (error) {
            // the interaction expired or Discord is down, nobody is left to tell
            console.error('Could not answer interaction:', error);
        }
    },
};
