const { InteractionContextType, SlashCommandBuilder } = require('discord.js');
const { getSession } = require('../utils/player.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('skip')
        .setDescription('skipiddi toilet')
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {
        const skipped = getSession(interaction.guildId)?.skip();
        await interaction.reply(skipped ? `pulando **"${skipped.title}"**` : 'fila?????');
    },
};
