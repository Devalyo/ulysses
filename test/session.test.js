const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const { setTimeout: sleep } = require('node:timers/promises');
const { AudioPlayerStatus, StreamType, VoiceConnectionStatus, createAudioPlayer, createAudioResource } = require('@discordjs/voice');
const { GuildSession } = require('../utils/session.js');

class FakeConnection extends EventEmitter {
    state = { status: VoiceConnectionStatus.Ready };
    rejoinAttempts = 0;
    destroyCount = 0;
    subscribe() {}
    setStatus(status) {
        const old = this.state;
        this.state = { status };
        this.emit(status, old, this.state);
    }
    destroy() {
        this.destroyCount++;
        this.setStatus(VoiceConnectionStatus.Destroyed);
    }
}

function setup({ openSong, connection = new FakeConnection() } = {}) {
    const messages = [];
    const opened = [];
    const events = { destroyed: 0 };
    const session = new GuildSession({
        connection,
        player: createAudioPlayer(),
        onDestroy: () => events.destroyed++,
        openSong: openSong ?? (async (song) => {
            opened.push(song.title);
            const stream = new Readable({ objectMode: true, read() {} });
            stream.push(Buffer.from([0xf8, 0xff, 0xfe]));
            return { resource: createAudioResource(stream, { inputType: StreamType.Opus }), description: 'x' };
        }),
    });
    const song = (title) => ({
        title,
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        textChannel: { send: async (message) => messages.push(message) },
    });
    return { session, connection, messages, opened, events, song };
}

const titles = (session) => session.songs.map((song) => song.title);
const finish = (session) => session.player.stop(true); // same idle event as a song ending

test('plays the queue in order, then leaves', async () => {
    const { session, connection, opened, events, song } = setup();
    session.add(song('a'));
    session.add(song('b'));
    await sleep(20);
    assert.deepEqual(titles(session), ['a', 'b']);
    finish(session);
    await sleep(20);
    assert.deepEqual(opened, ['a', 'b']);
    finish(session);
    assert.equal(connection.destroyCount, 1);
    assert.equal(events.destroyed, 1);
});

test('skip moves exactly one song', async () => {
    const { session, song } = setup();
    ['a', 'b', 'c'].forEach((title) => session.add(song(title)));
    await sleep(20);
    assert.equal(session.skip().title, 'a');
    await sleep(20);
    assert.deepEqual(titles(session), ['b', 'c']);
    session.destroy();
});

test('skip while a song is loading does not play it later', async () => {
    const started = [];
    const pending = new Map();
    const { session, song } = setup({
        openSong: (item) => new Promise((resolve) => {
            started.push(item.title);
            pending.set(item.title, resolve);
        }),
    });
    const resource = () => createAudioResource(new Readable({ objectMode: true, read() {} }), { inputType: StreamType.Opus });
    session.add(song('a'));
    session.add(song('b'));
    await sleep(10);
    session.skip();
    await sleep(10);
    const late = resource();
    pending.get('a')({ resource: late });
    await sleep(10);
    assert.equal(session.player.state.status, AudioPlayerStatus.Idle);
    assert.equal(late.playStream.destroyed, true);
    const wanted = resource();
    pending.get('b')({ resource: wanted });
    await sleep(10);
    assert.equal(session.player.state.resource, wanted);
    assert.deepEqual(started, ['a', 'b']);
    session.destroy();
});

test('servers do not affect each other', async () => {
    const one = setup();
    const two = setup();
    one.session.add(one.song('a'));
    two.session.add(two.song('b'));
    await sleep(20);
    one.session.skip();
    assert.equal(one.connection.destroyCount, 1);
    assert.equal(two.connection.destroyCount, 0);
    assert.deepEqual(titles(two.session), ['b']);
    two.session.destroy();
});

test('a broken song is reported and the next one plays', async () => {
    const { session, messages, song } = setup({
        openSong: async (item) => {
            if (item.title === 'bad') throw new Error('expected in test');
            return { resource: createAudioResource(new Readable({ objectMode: true, read() {} }), { inputType: StreamType.Opus }) };
        },
    });
    session.add(song('bad'));
    session.add(song('good'));
    await sleep(20);
    assert.match(messages[0], /não consegui tocar/);
    assert.deepEqual(titles(session), ['good']);
    session.destroy();
});

test('an age-restricted song is swapped for another upload', async () => {
    const { session, messages, song } = setup({
        openSong: async (item) => {
            if (item.title === 'no other') throw Object.assign(new Error('expected in test'), { code: 'AGE_RESTRICTED' });
            return {
                resource: createAudioResource(new Readable({ objectMode: true, read() {} }), { inputType: StreamType.Opus }),
                replacement: { title: 'other upload', url: 'https://www.youtube.com/watch?v=QegFwKN9EZg' },
            };
        },
    });
    session.add(song('no other'));
    session.add(song('restricted'));
    await sleep(20);
    assert.match(messages[0], /não consegui tocar.*restrição de idade/);
    assert.match(messages[1], /"restricted".*vou tocar.*"other upload"/);
    assert.deepEqual(titles(session), ['other upload']);
    session.destroy();
});

test('a stream that dies halfway moves on by one song', async () => {
    const streams = [];
    const { session, messages, song } = setup({
        openSong: async () => {
            const stream = new Readable({ objectMode: true, read() {} });
            streams.push(stream);
            return { resource: createAudioResource(stream, { inputType: StreamType.Opus }) };
        },
    });
    ['a', 'b', 'c'].forEach((title) => session.add(song(title)));
    await sleep(20);
    streams[0].destroy(new Error('expected in test'));
    await sleep(20);
    assert.deepEqual(titles(session), ['b', 'c']);
    assert.ok(messages.some((message) => typeof message === 'string' && message.includes('deu ruim')));
    session.destroy();
});

test('remove and clear', async () => {
    const { session, song } = setup();
    ['a', 'b', 'c', 'd'].forEach((title) => session.add(song(title)));
    await sleep(20);
    assert.equal(session.remove(9), undefined);
    assert.equal(session.remove(2).title, 'b');
    assert.equal(session.remove(1).title, 'a');
    await sleep(20);
    assert.deepEqual(titles(session), ['c', 'd']);
    session.clear();
    assert.deepEqual(titles(session), ['c']);
    session.destroy();
});

test('being moved keeps the music, being kicked ends it', async () => {
    const { session, connection, song } = setup();
    session.add(song('a'));
    await sleep(20);
    connection.setStatus(VoiceConnectionStatus.Disconnected);
    connection.setStatus(VoiceConnectionStatus.Connecting);
    connection.setStatus(VoiceConnectionStatus.Ready);
    await sleep(20);
    assert.equal(connection.destroyCount, 0);
    connection.setStatus(VoiceConnectionStatus.Disconnected);
    await sleep(5_200);
    assert.equal(connection.destroyCount, 1);
    assert.deepEqual(titles(session), []);
});

test('gives up when Discord keeps refusing the connection', () => {
    const { connection } = setup();
    connection.rejoinAttempts = 6;
    connection.setStatus(VoiceConnectionStatus.Signalling);
    assert.equal(connection.destroyCount, 1);
});
