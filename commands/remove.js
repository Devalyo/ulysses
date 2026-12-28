const { InteractionContextType, SlashCommandBuilder } = require('discord.js');
const { getSession } = require('../utils/player.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove')
        .setDescription('remove.....uma musga...')
        .setContexts(InteractionContextType.Guild)
        .addIntegerOption((option) =>
            option
                .setName('index')
                .setDescription('posição na fila')
                .setMinValue(1)
                .setRequired(true)),

    async execute(interaction) {
        const session = getSession(interaction.guildId);
        if (!session) return interaction.reply('fila?????');

        const song = session.remove(interaction.options.getInteger('index'));
        await interaction.reply(song ? `**"${song.title}"** removido da fila` : 'posição invalida');
    },
};
