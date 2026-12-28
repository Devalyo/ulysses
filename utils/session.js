const { AudioPlayerStatus, VoiceConnectionStatus, entersState } = require('@discordjs/voice');
const { nowPlayingEmbed } = require('./format.js');
const { log } = require('./log.js');

const CONNECT_TIMEOUT = 20_000;
const RECONNECT_TIMEOUT = 5_000;
const MAX_REJOINS = 5;
const CUT_SHORT_SECONDS = 3; // ending this much early is worth a warning

/// Everything one server needs to play music: its connection, player and queue.
/// Nothing in here is shared, so servers can't affect each other.
class GuildSession {
    #upcoming = [];
    #loading = null;
    #destroyed = false;
    #playing = null; // details of the song in the player, for the logs
    #endReason = null;

    constructor({ connection, player, openSong, onDestroy, name = '?' }) {
        this.name = name;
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

        connection.on('stateChange', (from, to) => {
            if (from.status === to.status) return;
            const details = [to.reason !== undefined && `reason ${to.reason}`, to.closeCode && `code ${to.closeCode}`];
            this.#log(`voice ${from.status} -> ${to.status}`, ...details.filter(Boolean));
        });
        player.on('stateChange', (from, to) => {
            if (from.status !== to.status) this.#log(`player ${from.status} -> ${to.status}`);
        });

        // the player goes idle when a song ends, is skipped or breaks
        player.on(AudioPlayerStatus.Idle, (from) => {
            this.#logEnd(from);
            this.#playNext();
        });
        player.on('error', (error) => {
            this.#endReason = `error: ${error.message}`;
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
        this.#endReason = 'skipped';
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
        this.#endReason ??= 'session closed';
        this.#log('leaving');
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
        this.#endReason = null;
        this.#log(`loading "${song.title}", ${this.#upcoming.length} more in the queue`);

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
            const opened = await this.openSong(song, loading.signal, (text) => this.#log(`"${song.title}":`, text));
            const { resource, description, replacement } = opened;
            if (loading.signal.aborted) {
                resource.playStream.on('error', () => {}).destroy();
                return;
            }
            if (replacement) {
                this.#say(song, `**"${song.title}"** tem restrição de idade no YouTube, vou tocar **"${replacement.title}"** no lugar`);
                Object.assign(song, replacement); // so /fila shows what is really playing
            }
            this.#playing = { song, ...opened };
            this.player.play(resource);
            this.#log(`now playing "${song.title}"`);
            this.#say(song, { embeds: [nowPlayingEmbed(song, description)] });
        } catch (error) {
            if (loading.signal.aborted) return;
            console.error(`Could not open "${song.title}":`, error);
            const why = error.code === 'AGE_RESTRICTED' ? ', tem restrição de idade no YouTube' : '';
            this.#say(song, `não consegui tocar **"${song.title}"**${why}`);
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

    #log(...parts) {
        log(`[${this.name}]`, ...parts);
    }

    /// says how much of the song was heard and why it stopped
    #logEnd({ missedFrames = 0 }) {
        const playing = this.#playing;
        this.#playing = null;
        if (!playing) return;

        const { song, resource, download, lengthSeconds } = playing;
        const played = resource.playbackDuration / 1_000;
        const cutShort = !this.#endReason && lengthSeconds && played < lengthSeconds - CUT_SHORT_SECONDS;
        const details = [
            `played ${played.toFixed(1)}s of ${lengthSeconds ?? '?'}s`,
            `late frames at the end: ${missedFrames}`,
        ];
        if (download) {
            const quiet = ((Date.now() - download.lastDataAt) / 1_000).toFixed(1);
            details.push(`downloaded ${download.bytes} of ${download.total ?? '?'} bytes, last data ${quiet}s ago`);
        }
        const reason = cutShort ? 'CUT SHORT' : this.#endReason ?? 'finished';
        this.#log(`ended "${song.title}" (${reason}):`, details.join(', '));
    }

    /// answers in the channel the song was requested in, music goes on if that fails
    #say(song, message) {
        song?.textChannel?.send(message).catch((error) => console.error('Could not send message:', error.message));
    }
}

module.exports = { GuildSession };
