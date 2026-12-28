const { createAudioPlayer, joinVoiceChannel } = require('@discordjs/voice');
const { GuildSession } = require('./session.js');
const { openSong } = require('./youtube.js');

// Frames of 20 ms the player waits for late audio. Its default of 5 ends the song after a 0.1 s hiccup.
const PLAYER_OPTIONS = { behaviors: { maxMissedFrames: 500 } };
module.exports.PLAYER_OPTIONS = PLAYER_OPTIONS;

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
        name: voiceChannel.guild.name,
        player: createAudioPlayer(PLAYER_OPTIONS),
        openSong,
        onDestroy: () => sessions.delete(guildId),
    });
    sessions.set(guildId, session);
    return session;
};

module.exports.destroyAll = () => {
    for (const session of [...sessions.values()]) session.destroy();
};
