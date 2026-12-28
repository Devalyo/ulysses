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

// Download well ahead of playback, so a slow moment at YouTube can't be heard.
const BUFFER_SIZE = 32 * 1024 * 1024;

// Another upload of the same song may be this much longer or shorter.
const MAX_LENGTH_DIFFERENCE = 30;

function toSong(video) {
    return {
        url: video.url,
        title: video.title,
        lengthSeconds: video.lengthSeconds,
        isLive: video.isLive,
        thumbnail: video.thumbnails.at(-1)?.url,
    };
}

async function search(query, { limit = 1, signal } = {}) {
    const videos = await yt.search(query, { limit, signal });
    return videos.filter((video) => !video.isUpcoming).map(toSong);
}
module.exports.search = search;

const isAgeRestricted = (error) => error.code === 'AGE_RESTRICTED';

/// age-restricted videos hide their details from us, but not their title
async function describeRestricted(link) {
    const url = `https://www.youtube.com/watch?v=${parseVideoId(link)}`;
    const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, {
        signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return undefined;
    const { title } = await response.json();
    const found = (await search(title, { limit: 10 })).find((song) => parseVideoId(song.url) === parseVideoId(url));
    return found ?? { url, title };
}

/// the first other upload of the song that plays without an account
async function findAlternative(song, signal) {
    const candidates = (await search(song.title, { limit: 6, signal })).filter((other) =>
        parseVideoId(other.url) !== parseVideoId(song.url)
        && !other.isLive
        && (!song.lengthSeconds || Math.abs(other.lengthSeconds - song.lengthSeconds) <= MAX_LENGTH_DIFFERENCE));
    for (const other of candidates) {
        try {
            return { ...other, info: await yt.getInfo(other.url, { signal }) };
        } catch (error) {
            if (signal?.aborted) throw error;
        }
    }
    return undefined;
}

/// a YouTube link or id gives that exact video, undefined means it isn't one
module.exports.fromLink = async (link) => {
    const isLink = /^https?:\/\//i.test(link);
    if (!isLink || !parseVideoId(link)) return undefined;
    try {
        const info = await yt.getInfo(link);
        return { ...toSong(info.videoDetails), info };
    } catch (error) {
        const song = isAgeRestricted(error) ? await describeRestricted(link) : undefined;
        if (!song) throw error;
        return song; // openSong looks for another upload
    }
};

/// looks the song up and starts downloading it, log gets what happens along the way
module.exports.openSong = async (song, signal, log = () => {}) => {
    let info = song.info;
    let replacement; // what plays instead when YouTube wants an account for this video
    try {
        info ??= await yt.getInfo(song.url, { signal });
    } catch (error) {
        if (!isAgeRestricted(error)) throw error;
        replacement = await findAlternative(song, signal);
        if (!replacement) throw error;
        info = replacement.info;
        log(`age-restricted, playing "${replacement.title}" (${replacement.url}) instead`);
    }
    const format = chooseFormat(info.formats, { quality: 'highestaudio', filter: AUDIO_FILTERS });
    const native = format.container === 'webm' && format.audioCodec === 'opus' && !format.isLive;

    log(`format ${format.itag} ${format.mimeType}, ${native ? 'native' : 'through ffmpeg'}`);

    const download = { bytes: 0, total: undefined, lastDataAt: Date.now() };
    const stream = yt.download(info, {
        format,
        signal,
        highWaterMark: BUFFER_SIZE,
        onProgress: ({ downloaded, total }) => {
            Object.assign(download, { bytes: downloaded, total, lastDataAt: Date.now() });
            if (downloaded === total) log(`download complete, ${total} bytes`);
        },
        onRetry: ({ attempt, reason }) => log(`download interrupted at ${download.bytes} bytes (${reason}), retry ${attempt}`),
    });
    const resource = createAudioResource(stream, {
        inputType: native ? StreamType.WebmOpus : StreamType.Arbitrary,
    });
    return {
        resource,
        download,
        replacement,
        description: info.videoDetails.description,
        lengthSeconds: info.videoDetails.lengthSeconds,
    };
};
