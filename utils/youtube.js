const { Ytdl, chooseFormat, parseVideoId } = require('@distube/ytdl-core');
const { StreamType, createAudioResource } = require('@discordjs/voice');
const { youtubeCookie } = require('../config.js');

const yt = new Ytdl({ cookie: youtubeCookie });

// Opus in WebM is what Discord plays natively. Anything else goes through ffmpeg.
const AUDIO_FILTERS = [
    { audioCodec: 'opus', container: 'webm', hasVideo: false, isLive: false },
    { hasAudio: true, hasVideo: false },
    { hasAudio: true },
];

function toSong(video) {
    return {
        url: video.url,
        title: video.title,
        lengthSeconds: video.lengthSeconds,
        isLive: video.isLive,
        thumbnail: video.thumbnails.at(-1)?.url,
    };
}

module.exports.search = async (query, { limit = 1, signal } = {}) => {
    const videos = await yt.search(query, { limit, signal });
    return videos.filter((video) => !video.isUpcoming).map(toSong);
};

/// a YouTube link or id gives that exact video, undefined means it isn't one
module.exports.fromLink = async (link) => {
    const isLink = /^https?:\/\//i.test(link);
    if (!isLink || !parseVideoId(link)) return undefined;
    const info = await yt.getInfo(link);
    return { ...toSong(info.videoDetails), info };
};

/// looks the song up and starts downloading it
module.exports.openSong = async (song, signal) => {
    const info = song.info ?? (await yt.getInfo(song.url, { signal }));
    const format = chooseFormat(info.formats, { quality: 'highestaudio', filter: AUDIO_FILTERS });
    const native = format.container === 'webm' && format.audioCodec === 'opus' && !format.isLive;

    const stream = yt.download(info, { format, signal });
    const resource = createAudioResource(stream, {
        inputType: native ? StreamType.WebmOpus : StreamType.Arbitrary,
    });
    return { resource, description: info.videoDetails.description };
};
