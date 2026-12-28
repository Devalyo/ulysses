const { InteractionContextType, SlashCommandBuilder } = require('discord.js');
const { getOrCreateSession } = require('../utils/player.js');
const { findSong } = require('../utils/songs.js');
const { search } = require('../utils/youtube.js');
const { formatDuration, truncate } = require('../utils/format.js');

const AUTOCOMPLETE_TIMEOUT = 2_500; // Discord drops answers after 3 seconds

module.exports = {
    data: new SlashCommandBuilder()
        .setName('play')
        .setDescription('musgas')
        .setContexts(InteractionContextType.Guild)
        .addStringOption((option) =>
            option
                .setName('musga')
                .setDescription('The song to play')
                .setRequired(true)
                .setAutocomplete(true)),

    async autocomplete(interaction) {
        const query = interaction.options.getFocused().trim();
        // links already point at one song, there is nothing to suggest
        if (query.length < 2 || /^https?:\/\//i.test(query)) return interaction.respond([]);

        const songs = await search(query, { limit: 10, signal: AbortSignal.timeout(AUTOCOMPLETE_TIMEOUT) })
            .catch(() => []);
        await interaction.respond(songs.map((song) => {
            const duration = ` (${formatDuration(song)})`;
            return { name: truncate(song.title, 100 - duration.length) + duration, value: song.url };
        }));
    },

    async execute(interaction) {
        const voiceChannel = interaction.member.voice.channel;
        if (!voiceChannel) {
            return interaction.reply(`${interaction.member.displayName}, não está em um canal de voz.`);
        }
        if (!voiceChannel.joinable) {
            return interaction.reply('não posso entrar nesse canal de voz');
        }

        await interaction.deferReply();
        const song = await findSong(interaction.options.getString('musga').trim());
        if (!song) return interaction.editReply('não achei nada');

        getOrCreateSession(voiceChannel).add({ ...song, textChannel: interaction.channel });
        await interaction.editReply(`**"${song.title}"** na fila!!!`);
    },
};
