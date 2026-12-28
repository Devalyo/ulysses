const { InteractionContextType, SlashCommandBuilder } = require('discord.js');
const { getSession } = require('../utils/player.js');
const { formatQueue } = require('../utils/format.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('fila')
        .setDescription('...fila')
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {
        const session = getSession(interaction.guildId);
        await interaction.reply(session ? formatQueue(session.songs) : 'fila vazia');
    },
};
