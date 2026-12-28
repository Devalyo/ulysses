const { InteractionContextType, SlashCommandBuilder } = require('discord.js');
const { getAIresponse, isEnabled } = require('../utils/gemini.js');

const MAX_LENGTH = 2000;

module.exports = {
    data: new SlashCommandBuilder()
        .setName('say')
        .setDescription('fale com a emiri')
        .setContexts(InteractionContextType.Guild)
        .addStringOption((option) =>
            option
                .setName('prompt')
                .setDescription('fala tu')
                .setRequired(true)),

    async execute(interaction) {
        if (!isEnabled()) return interaction.reply('no more A.I.....');

        await interaction.deferReply();
        const response = await getAIresponse(interaction.options.getString('prompt'));
        for (let i = 0; i < response.length; i += MAX_LENGTH) {
            await interaction.followUp(response.slice(i, i + MAX_LENGTH));
        }
    },
};
