const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const { setTimeout: sleep } = require('node:timers/promises');
const { StreamType, createAudioPlayer, createAudioResource } = require('@discordjs/voice');
const { PLAYER_OPTIONS } = require('../utils/player.js');

/// plays 0.5 s of audio, a 0.6 s network stall, then 0.5 s more, and returns the seconds heard
async function playWithStall(options) {
    const frame = () => Buffer.from([0xf8, 0xff, 0xfe]);
    const stream = new Readable({ objectMode: true, highWaterMark: 1_000, read() {} });
    for (let i = 0; i < 25; i++) stream.push(frame());

    const player = createAudioPlayer(options);
    player.subscribe(Object.assign(new EventEmitter(), {
        state: { status: 'ready' },
        prepareAudioPacket() {},
        dispatchAudio() {},
        setSpeaking() {},
        onSubscriptionRemoved() {},
    }));
    const resource = createAudioResource(stream, { inputType: StreamType.Opus });
    const ended = new Promise((resolve) => player.on('idle', resolve));
    player.play(resource);

    await sleep(1_100);
    for (let i = 0; i < 25; i++) stream.push(frame());
    stream.push(null);
    await ended;
    return resource.playbackDuration / 1_000;
}

test('a network stall pauses the song instead of ending it', async () => {
    const [withDefaults, withOurs] = await Promise.all([playWithStall(), playWithStall(PLAYER_OPTIONS)]);
    assert.equal(withDefaults, 0.5); // the library's default really does cut the song
    assert.equal(withOurs, 1);
});
