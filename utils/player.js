const { createAudioPlayer, joinVoiceChannel } = require('@discordjs/voice');
const { GuildSession } = require('./session.js');
const { openSong } = require('./youtube.js');

const sessions = new Map(); // one session per guild id

module.exports.getSession = (guildId) => sessions.get(guildId);

module.exports.getOrCreateSession = (voiceChannel) => {
    const guildId = voiceChannel.guild.id;
    const existing = sessions.get(guildId);
    if (existing) return existing;

    const session = new GuildSession({
        connection: joinVoiceChannel({
            channelId: voiceChannel.id,
            guildId,
            adapterCreator: voiceChannel.guild.voiceAdapterCreator,
        }),
        player: createAudioPlayer(),
        openSong,
        onDestroy: () => sessions.delete(guildId),
    });
    sessions.set(guildId, session);
    return session;
};

module.exports.destroyAll = () => {
    for (const session of [...sessions.values()]) session.destroy();
};
