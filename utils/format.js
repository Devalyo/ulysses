const { EmbedBuilder } = require('discord.js');

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function formatDuration(song) {
    if (song.isLive) return 'ao vivo';
    if (!song.lengthSeconds) return '?';
    const hours = Math.floor(song.lengthSeconds / 3600);
    const minutes = Math.floor(song.lengthSeconds / 60) % 60;
    const seconds = String(Math.floor(song.lengthSeconds) % 60).padStart(2, '0');
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/// the queue as one message, cut to fit Discord's 2000 characters
function formatQueue(songs) {
    const lines = songs.map((song, i) => {
        const title = truncate(song.title.replaceAll('`', "'"), 100);
        return `${i + 1} - ${title}${i === 0 ? ' (TOCANDO AGORA)' : ''}`;
    });

    let shown = lines.length;
    let text = lines.join('\n');
    while (text.length > 1900) {
        shown--;
        text = `${lines.slice(0, shown).join('\n')}\n... e mais ${lines.length - shown}`;
    }
    return `\`\`\`\n${text}\n\`\`\``;
}

function nowPlayingEmbed(song, description) {
    return new EmbedBuilder()
        .setColor(0xD91010)
        .setTitle(truncate(song.title, 256))
        .setURL(song.url)
        .setThumbnail('https://i.imgur.com/ji0uADI.jpeg')
        .setDescription(truncate(description?.trim() ?? '', 200) || null)
        .setImage(song.thumbnail ?? null)
        .setAuthor({ name: 'Tocando agora' })
        .setFooter({ text: `Duração: ${formatDuration(song)}` });
}

module.exports = { truncate, formatDuration, formatQueue, nowPlayingEmbed };
