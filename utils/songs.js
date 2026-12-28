const youtube = require('./youtube.js');
const { isSpotifyLink, getSpotifyQuery } = require('./spotify.js');

/// link or search text -> song, or undefined when nothing matches
module.exports.findSong = async (query) => {
    const linked = await youtube.fromLink(query);
    if (linked) return linked;

    const text = isSpotifyLink(query) ? await getSpotifyQuery(query) : query;
    if (!text) return undefined;
    // a few results, because the first one may be a premiere that hasn't started
    return (await youtube.search(text, { limit: 5 }))[0];
};
