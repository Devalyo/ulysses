const HOSTS = new Set(['open.spotify.com', 'spotify.link']);

module.exports.isSpotifyLink = (text) => {
    const url = URL.parse(text);
    return url?.protocol === 'https:' && HOSTS.has(url.hostname);
};

function readMeta(html, property) {
    const content = html.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1];
    return content
        ?.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
        .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
        .replaceAll('&quot;', '"')
        .replaceAll('&apos;', "'")
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&amp;', '&');
}

/// "Artist · Album · Song · 1987" -> "Song title Artist"
module.exports.parseTrack = (html) => {
    const title = readMeta(html, 'og:title');
    if (!title) return undefined;
    const artist = readMeta(html, 'og:description')?.split(' · ')[0] ?? '';
    return `${title} ${artist}`.trim();
};

/// turns a Spotify track link into something YouTube can search for
module.exports.getSpotifyQuery = async (link) => {
    const response = await fetch(link, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Spotify answered ${response.status}`);
    return module.exports.parseTrack(await response.text());
};
