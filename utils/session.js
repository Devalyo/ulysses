const { AudioPlayerStatus, VoiceConnectionStatus, entersState } = require('@discordjs/voice');
const { nowPlayingEmbed } = require('./format.js');

const CONNECT_TIMEOUT = 20_000;
const RECONNECT_TIMEOUT = 5_000;
const MAX_REJOINS = 5;

/// Everything one server needs to play music: its connection, player and queue.
/// Nothing in here is shared, so servers can't affect each other.
class GuildSession {
    #upcoming = [];
    #loading = null;
    #destroyed = false;

    constructor({ connection, player, openSong, onDestroy }) {
        this.connection = connection;
        this.player = player;
        this.openSong = openSong;
        this.onDestroy = onDestroy;
        this.current = null;

        connection.subscribe(player);
        connection.on('error', (error) => console.error('Voice connection error:', error));
        connection.on(VoiceConnectionStatus.Disconnected, () => this.#handleDisconnect());
        connection.on(VoiceConnectionStatus.Signalling, () => {
            // Discord keeps refusing us, stop retrying forever
            if (connection.rejoinAttempts > MAX_REJOINS) this.destroy();
        });
        connection.on(VoiceConnectionStatus.Destroyed, () => this.destroy());

        // the player goes idle when a song ends, is skipped or breaks
        player.on(AudioPlayerStatus.Idle, () => this.#playNext());
        player.on('error', (error) => {
            console.error(`Playback of "${this.current?.title}" failed:`, error);
            this.#say(this.current, `deu ruim tocando **"${this.current?.title}"**`);
        });
    }

    /// the current song comes first
    get songs() {
        return this.current ? [this.current, ...this.#upcoming] : [...this.#upcoming];
    }

    add(song) {
        this.#upcoming.push(song);
        if (!this.current) this.#playNext();
    }

    skip() {
        const skipped = this.current;
        this.#loading?.abort();
        if (this.player.state.status === AudioPlayerStatus.Idle) {
            this.#playNext(); // still loading, so there is no idle event to wait for
        } else {
            this.player.stop(true);
        }
        return skipped;
    }

    /// position 1 is the current song, same as /fila shows
    remove(position) {
        if (position === 1) return this.skip();
        return this.#upcoming.splice(position - 2, 1)[0];
    }

    clear() {
        this.#upcoming = [];
    }

    destroy() {
        if (this.#destroyed) return;
        this.#destroyed = true;
        this.onDestroy?.();
        this.#loading?.abort();
        this.current = null;
        this.#upcoming = [];
        this.player.stop(true);
        if (this.connection.state.status !== VoiceConnectionStatus.Destroyed) this.connection.destroy();
    }

    async #playNext() {
        if (this.#destroyed) return;

        const song = this.#upcoming.shift();
        this.current = song ?? null;
        if (!song) return this.destroy();

        const loading = new AbortController();
        this.#loading = loading;

        try {
            const timeout = AbortSignal.timeout(CONNECT_TIMEOUT);
            await entersState(this.connection, VoiceConnectionStatus.Ready, AbortSignal.any([loading.signal, timeout]));
        } catch (error) {
            if (loading.signal.aborted) return;
            console.error('Could not connect to the voice channel:', error);
            this.#say(song, 'não consegui entrar no canal de voz');
            return this.destroy();
        }

        try {
            const { resource, description } = await this.openSong(song, loading.signal);
            if (loading.signal.aborted) {
                resource.playStream.on('error', () => {}).destroy();
                return;
            }
            this.player.play(resource);
            console.log(`Now playing: "${song.title}"`);
            this.#say(song, { embeds: [nowPlayingEmbed(song, description)] });
        } catch (error) {
            if (loading.signal.aborted) return;
            console.error(`Could not open "${song.title}":`, error);
            this.#say(song, `não consegui tocar **"${song.title}"**`);
            this.#playNext();
        }
    }

    async #handleDisconnect() {
        try {
            // being moved to another channel looks like a disconnect at first
            await Promise.race([
                entersState(this.connection, VoiceConnectionStatus.Signalling, RECONNECT_TIMEOUT),
                entersState(this.connection, VoiceConnectionStatus.Connecting, RECONNECT_TIMEOUT),
            ]);
        } catch {
            this.destroy();
        }
    }

    /// answers in the channel the song was requested in, music goes on if that fails
    #say(song, message) {
        song?.textChannel?.send(message).catch((error) => console.error('Could not send message:', error.message));
    }
}

module.exports = { GuildSession };
