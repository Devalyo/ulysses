const { InteractionContextType, SlashCommandBuilder } = require('discord.js');
const { getSession } = require('../utils/player.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('clear')
        .setDescription('limpa a fila')
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {
        const session = getSession(interaction.guildId);
        if (!session) return interaction.reply('fila?????/');

        session.clear();
        await interaction.reply('👍');
    },
};
