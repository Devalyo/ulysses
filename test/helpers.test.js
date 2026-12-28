const { test } = require('node:test');
const assert = require('node:assert/strict');
const { formatDuration, formatQueue, nowPlayingEmbed } = require('../utils/format.js');
const { isSpotifyLink, parseTrack } = require('../utils/spotify.js');
const { loadCommands } = require('../utils/load-commands.js');
const interactionCreate = require('../events/interactionCreate.js');

test('every command is valid for Discord', () => {
    const names = loadCommands().map((command) => command.data.toJSON().name);
    assert.deepEqual(names.sort(), ['clear', 'fila', 'play', 'remove', 'say', 'skip']);
});

test('durations', () => {
    assert.equal(formatDuration({ lengthSeconds: 65 }), '1:05');
    assert.equal(formatDuration({ lengthSeconds: 3_661 }), '1:01:01');
    assert.equal(formatDuration({ isLive: true }), 'ao vivo');
});

test('a huge queue still fits in one message', () => {
    const text = formatQueue(Array.from({ length: 500 }, () => ({ title: '`'.repeat(150) })));
    assert.ok(text.length <= 2000);
    assert.match(text, /e mais \d+/);
});

test('embed accepts missing and oversized fields', () => {
    const song = { title: 'x'.repeat(400), url: 'https://youtu.be/dQw4w9WgXcQ' };
    assert.doesNotThrow(() => nowPlayingEmbed(song, '').toJSON());
    assert.doesNotThrow(() => nowPlayingEmbed(song, 'y'.repeat(5_000)).toJSON());
});

test('spotify links', () => {
    assert.ok(isSpotifyLink('https://open.spotify.com/track/abc'));
    assert.ok(!isSpotifyLink('https://evil.example/?open.spotify.com'));
    assert.ok(!isSpotifyLink('best spotify songs'));
    const html = '<meta property="og:title" content="Rock &amp; Roll"/><meta property="og:description" content="Someone · Album · Song · 1987"/>';
    assert.equal(parseTrack(html), 'Rock & Roll Someone');
    assert.equal(parseTrack('<html>'), undefined);
});

test('cooldown is per server, and errors reach the user', async () => {
    const replies = [];
    let runs = 0;
    const command = { data: { name: 'x' }, execute: async () => { if (++runs === 2) throw new Error('expected in test'); } };
    const client = { commands: new Map([['x', command]]), cooldowns: new Map() };
    const run = (guildId) => interactionCreate.execute({
        client, guildId, commandName: 'x', user: { id: '1' },
        isAutocomplete: () => false, isChatInputCommand: () => true,
        reply: async (message) => replies.push(message.content ?? message),
    });
    await run('one');
    await run('one');
    assert.match(replies[0], /^calma porra\. <t:\d+:R>\.$/);
    await run('two');
    assert.equal(runs, 2);
    assert.match(replies[1], /error/);
});
