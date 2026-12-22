// SPDX-License-Identifier: AGPL-3.0-or-later
// Playback: the queue (with shuffle, repeat and Keep Playing), the <audio> element, the
// browser's media controls (keyboard media keys, lock screen), scrobbling, and Jump Back In.

let nextItemID = 1;
const item = (song, auto = false) => ({ id: nextItemID++, song, auto });

/** The least time a browser takes to start a song that's ready, in seconds. Safari takes
    longer, so the real time is measured at each change of song. */
const LEAST_START_DELAY = 0.018;

function shuffled(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export class Player extends EventTarget {
  constructor(session) {
    super();
    this.session = session;
    // Two players: one is heard, the other gets the next song ready so there's no gap.
    this.audio = new Audio();
    this.standby = new Audio();
    this.standbyItem = null;     // the queue item the other player has ready
    this.handoff = null;         // the timer that starts it
    this.startDelay = LEAST_START_DELAY;
    this.gapless = true;
    this.canSwap = true;         // false if this browser won't start the second player itself
    this.items = [];          // the queue as it plays
    this.original = null;     // the order before shuffling
    this.index = -1;
    this.source = null;       // { kind: 'album'|'playlist'|'mix', id, title, coverArt }
    this.isShuffled = false;
    this.repeatMode = 'off';  // off | all | one
    this.keepPlaying = true;
    this.isBuffering = false;
    this.error = null;
    this.maxBitRate = 0;
    this.scrobbled = false;
    this.nowPlayingSent = false;
    this.pendingSeek = null;
    this.stopAfterSong = false;  // the sleep timer's End of Song
    this.stopped = false;
    this.keyPrefix = `soam.${session.storageKey}`;
    this.recents = this.load('recents', []);
    const prefs = this.load('prefs', {});
    this.repeatMode = prefs.repeatMode || 'off';
    this.keepPlaying = prefs.keepPlaying ?? true;
    this.maxBitRate = prefs.maxBitRate || 0;
    this.gapless = prefs.gapless ?? true;
    this.audio.volume = prefs.volume ?? 1;
    this.listen(this.audio);
    this.listen(this.standby);

    this.setUpMediaSession();
    this.restoreQueue();
    window.addEventListener('pagehide', () => { this.remember(); this.saveQueue(); });
  }

  /** Follows a player's events, but only while it's the one being heard. */
  listen(a) {
    a.preload = 'auto';
    const on = (event, handler) => a.addEventListener(event, () => { if (a === this.audio) handler(); });
    on('timeupdate', () => this.timeUpdated());
    on('play', () => this.changed('state'));
    on('pause', () => { this.changed('state'); this.remember(); this.saveQueue(); });
    on('waiting', () => { this.isBuffering = true; this.changed('state'); });
    on('playing', () => { this.isBuffering = false; this.error = null; this.changed('state'); });
    on('canplay', () => { this.isBuffering = false; this.changed('state'); });
    on('loadedmetadata', () => {
      if (this.pendingSeek != null) {
        a.currentTime = Math.max(0, Number.isFinite(a.duration) ? Math.min(this.pendingSeek, a.duration - 1) : this.pendingSeek);
        this.pendingSeek = null;
      }
      this.changed('time');
    });
    on('ended', () => this.songEnded());
    on('volumechange', () => { this.savePrefs(); this.changed('volume'); });
    on('error', () => {
      if (!this.current || this.stopped) return;
      this.isBuffering = false;
      this.error = "Couldn't play this song.";
      this.changed('state');
    });
  }

  // ── State ───────────────────────────────────────────────

  get current() { return this.items[this.index]?.song || null; }
  get currentItem() { return this.items[this.index] || null; }
  get upNext() { return this.items.slice(this.index + 1); }
  get hasQueue() { return this.index >= 0 && this.items.length > 0; }
  get isPlaying() { return !this.audio.paused; }
  /** Where the song is, or where it will start once it has loaded. */
  get currentTime() { return this.pendingSeek ?? (this.audio.currentTime || 0); }
  get duration() {
    const d = this.audio.duration;
    return Number.isFinite(d) && d > 0 ? d : (this.current?.duration || 0);
  }

  changed(what) { this.dispatchEvent(new CustomEvent('change', { detail: what })); }

  // ── Playing ─────────────────────────────────────────────

  play(songs, { startAt = 0, shuffle = false, source = null, resumeAt = null } = {}) {
    if (!songs || !songs.length) return;
    let list = songs.map(s => item(s));
    let start = Math.min(Math.max(startAt, 0), list.length - 1);
    this.isShuffled = shuffle;
    if (shuffle) {
      this.original = list;
      const first = list[start];
      list = shuffled(list);
      if (!startAt) start = 0; else { list.splice(list.indexOf(first), 1); list.unshift(first); start = 0; }
    } else {
      this.original = null;
    }
    this.items = list;
    this.source = source;
    this.load_(start, { autoplay: true, resumeAt });
    this.changed('queue');
  }

  playNext(songs) {
    if (!this.hasQueue) return this.play(songs);
    const added = songs.map(s => item(s));
    this.items.splice(this.index + 1, 0, ...added);
    this.original?.splice(this.original.indexOf(this.currentItem) + 1, 0, ...added);
    this.changed('queue');
    this.saveQueue();
  }

  addToQueue(songs) {
    if (!this.hasQueue) return this.play(songs);
    // Before any songs Keep Playing added, so yours play first.
    let at = this.items.length;
    while (at > this.index + 1 && this.items[at - 1].auto) at--;
    const added = songs.map(s => item(s));
    this.items.splice(at, 0, ...added);
    this.original?.push(...added);
    this.changed('queue');
    this.saveQueue();
  }

  load_(index, { autoplay = true, resumeAt = null } = {}) {
    this.index = index;
    const song = this.current;
    if (!song) return;
    this.dropStandby();
    this.begin(resumeAt);
    this.audio.src = this.session.streamURL(song.id, this.maxBitRate);
    this.isBuffering = autoplay;
    if (autoplay) this.audio.play().catch(error => this.playFailed(error));
    this.updateMediaSession();
    this.changed('song');
    this.saveQueue();
    this.remember();
  }

  /** A song is starting: forget what was known about the last one. */
  begin(resumeAt = null) {
    this.error = null;
    this.scrobbled = false;
    this.nowPlayingSent = false;
    this.rememberedAt = null;
    this.pendingSeek = resumeAt && resumeAt > 3 ? resumeAt : null;
  }

  // ── Gapless ─────────────────────────────────────────────

  /** What plays by itself when this song ends, or -1. */
  get followingIndex() {
    if (this.stopAfterSong) return -1;
    if (this.repeatMode === 'one') return this.index;
    if (this.index + 1 < this.items.length) return this.index + 1;
    return this.repeatMode === 'all' ? 0 : -1;
  }

  dropStandby() {
    clearTimeout(this.handoff);
    this.handoff = null;
    this.standbyItem = null;
    if (!this.standby.src) return;
    this.standby.pause();
    this.standby.removeAttribute('src');
    this.standby.load();
  }

  standbyIsRight() {
    const next = this.items[this.followingIndex];
    return !!next && this.standbyItem === next && !this.standby.error
      && this.standby.src === new URL(this.session.streamURL(next.song.id, this.maxBitRate), location.href).href;
  }

  /** Near the end of a song: get the next one loaded, then start it as this one finishes. */
  prepareNext() {
    const left = this.duration - this.audio.currentTime;
    if (!this.gapless || !this.canSwap || this.audio.paused || !(left < 40)) return;
    if (this.followingIndex < 0) {
      // The queue is running out: look for more music now rather than in silence later.
      if (!this.stopAfterSong && this.lookedAhead !== this.currentItem) {
        this.lookedAhead = this.currentItem;
        this.extendQueue().catch(() => {});
      }
      return;
    }
    if (!this.standbyIsRight()) {
      const next = this.items[this.followingIndex];
      if (this.standbyItem === next && this.standby.error) return;  // it'll be tried again in its turn
      this.dropStandby();
      this.standbyItem = next;
      this.standby.src = this.session.streamURL(next.song.id, this.maxBitRate);
      return;
    }
    // Only trust the length once the whole song is here: converted streams guess at first.
    const { buffered, duration } = this.audio;
    const isAllHere = Number.isFinite(duration) && buffered.length && buffered.end(buffered.length - 1) > duration - 0.2;
    if (left < 0.8 && isAllHere && !this.handoff && this.standby.readyState >= 3) {
      const song = this.currentItem;
      this.handoff = setTimeout(() => {
        this.handoff = null;
        // Not if it was paused, skipped or moved back meanwhile.
        if (song !== this.currentItem || this.audio.paused || this.audio.duration - this.audio.currentTime > 0.6) return;
        this.playStandby();
      }, Math.max(0, left - this.startDelay) * 1000);
    }
  }

  /** Swaps to the song that's ready. Gives back false if there isn't one. */
  playStandby() {
    if (!this.gapless || !this.canSwap || !this.standbyIsRight() || this.standby.readyState < 3) return false;
    clearTimeout(this.handoff);
    this.handoff = null;
    this.sendScrobble();
    const index = this.followingIndex;
    const old = this.audio;
    this.standby.volume = old.volume;
    this.standby.muted = old.muted;
    [this.audio, this.standby] = [this.standby, old];
    this.standbyItem = null;
    this.index = index;
    this.begin();
    const next = this.audio;
    const started = performance.now();
    const measure = () => {
      if (next !== this.audio || next.paused) return next.removeEventListener('timeupdate', measure);
      if (next.currentTime < 0.1) return;
      next.removeEventListener('timeupdate', measure);
      const delay = (performance.now() - started) / 1000 - next.currentTime;
      if (delay < 0.5) this.startDelay = Math.max(LEAST_START_DELAY, (this.startDelay + delay) / 2);
    };
    next.addEventListener('timeupdate', measure);
    next.play().catch(error => {
      // Phones may only let the first player start without a tap: carry on with that one.
      if (next !== this.audio) return;
      if (error?.name === 'NotAllowedError' && !old.error) {
        [this.audio, this.standby] = [old, next];
        this.canSwap = false;
        this.load_(this.index);
      } else this.playFailed(error);
    });
    this.updateMediaSession();
    this.changed('song');
    this.saveQueue();
    this.remember();
    return true;
  }

  setGapless(on) {
    this.gapless = on;
    if (!on) this.dropStandby();
    this.savePrefs();
  }

  playFailed(error) {
    this.isBuffering = false;
    // Browsers only play after a click on the page; a restored queue waits for one.
    if (error && error.name === 'NotAllowedError') { this.changed('state'); return; }
    if (error && error.name === 'AbortError') return;
    this.error = "Couldn't play this song.";
    this.changed('state');
  }

  togglePlayPause() {
    if (!this.hasQueue) return;
    if (this.audio.paused) this.resume(); else this.audio.pause();
  }

  resume() {
    if (!this.hasQueue) return;
    // After an error (the connection dropped, say) the song has to be loaded again.
    if (!this.audio.src || this.audio.error) return this.load_(this.index, { resumeAt: this.currentTime });
    this.audio.play().catch(error => this.playFailed(error));
  }

  pause() { this.audio.pause(); }

  next() {
    if (!this.hasQueue) return;
    if (this.index + 1 < this.items.length) return this.load_(this.index + 1);
    if (this.repeatMode === 'all') return this.load_(0);
    this.extendThenPlay();
  }

  previous() {
    if (!this.hasQueue) return;
    if (this.currentTime > 3 || this.index === 0) return this.seek(0);
    this.load_(this.index - 1);
  }

  seek(seconds) {
    if (!this.hasQueue) return;
    const to = Math.max(0, Math.min(seconds, this.duration || seconds));
    // Not loaded yet (a queue restored from last time): start there instead.
    if (this.audio.readyState === 0) this.pendingSeek = to; else this.audio.currentTime = to;
    this.changed('time');
  }

  jump(itemID) {
    const index = this.items.findIndex(i => i.id === itemID);
    if (index >= 0) this.load_(index);
  }

  removeItems(itemIDs) {
    const ids = new Set(itemIDs);
    const current = this.currentItem;
    this.items = this.items.filter(i => i === current || !ids.has(i.id));
    this.index = this.items.indexOf(current);
    if (this.original) this.original = this.original.filter(i => i === current || !ids.has(i.id));
    this.changed('queue');
    this.saveQueue();
  }

  moveItem(itemID, beforeItemID) {
    const from = this.items.findIndex(i => i.id === itemID);
    if (from <= this.index) return;
    const [moving] = this.items.splice(from, 1);
    let to = beforeItemID == null ? this.items.length : this.items.findIndex(i => i.id === beforeItemID);
    if (to < 0) to = this.items.length;
    to = Math.max(to, this.index + 1);
    this.items.splice(to, 0, moving);
    this.changed('queue');
    this.saveQueue();
  }

  clearUpNext() {
    this.items = this.items.slice(0, this.index + 1);
    if (this.original) { const kept = new Set(this.items); this.original = this.original.filter(i => kept.has(i)); }
    this.changed('queue');
    this.saveQueue();
  }

  toggleShuffle() {
    if (!this.hasQueue) return;
    const current = this.currentItem;
    if (this.isShuffled) {
      if (this.original) {
        this.items = this.original;
        this.index = this.items.indexOf(current);
        if (this.index < 0) { this.items = [current, ...this.items]; this.index = 0; }
      }
      this.original = null;
      this.isShuffled = false;
    } else {
      this.original = this.items.slice();
      const rest = shuffled(this.items.filter(i => i !== current));
      this.items = [current, ...rest];
      this.index = 0;
      this.isShuffled = true;
    }
    this.changed('queue');
    this.saveQueue();
  }

  cycleRepeat() {
    this.repeatMode = { off: 'all', all: 'one', one: 'off' }[this.repeatMode];
    this.savePrefs();
    this.changed('state');
  }

  setKeepPlaying(on) {
    this.keepPlaying = on;
    this.savePrefs();
    this.changed('queue');
  }

  setMaxBitRate(rate) {
    this.maxBitRate = rate;
    this.savePrefs();
  }

  songEnded() {
    this.sendScrobble();
    if (this.stopAfterSong) {
      // Asleep: line up the next song, but don't play it.
      this.stopAfterSong = false;
      this.changed('slept');
      if (this.repeatMode !== 'one' && this.index + 1 < this.items.length) this.load_(this.index + 1, { autoplay: false });
      else this.changed('state');
      return;
    }
    if (this.playStandby()) return;
    if (this.repeatMode === 'one') {
      this.scrobbled = false;
      this.nowPlayingSent = false;
      this.audio.currentTime = 0;
      this.audio.play().catch(error => this.playFailed(error));
      return;
    }
    if (this.index + 1 < this.items.length) return this.load_(this.index + 1);
    if (this.repeatMode === 'all') return this.load_(0);
    this.extendThenPlay();
  }

  /** Keep Playing: when the queue runs out, add more music like it. One search at a time. */
  extendQueue() {
    if (this.extending?.item === this.currentItem) return this.extending.search;
    const extending = { item: this.currentItem };
    extending.search = this.findMoreSongs(extending.item).finally(() => { if (this.extending === extending) this.extending = null; });
    this.extending = extending;
    return extending.search;
  }

  extendThenPlay() {
    // Once per song: pressing Next twice mustn't skip one.
    const from = this.currentItem;
    if (this.waitingAfter === from) return;
    this.waitingAfter = from;
    this.extendQueue().catch(() => false).then(() => {
      if (this.waitingAfter === from) this.waitingAfter = null;
      if (this.currentItem !== from) return;
      if (this.index + 1 < this.items.length) this.load_(this.index + 1);
      else this.changed('state');
    });
  }

  async findMoreSongs(from) {
    if (!this.keepPlaying || !this.current) return false;
    const played = new Set(this.items.map(i => i.song.id));
    let songs = await this.session.getSimilarSongs(this.current.id, 30);
    if (songs.filter(s => !played.has(s.id)).length < 5 && this.current.artistId) {
      songs = songs.concat(await this.session.getSimilarSongs(this.current.artistId, 30));
    }
    if (songs.filter(s => !played.has(s.id)).length < 5) {
      songs = songs.concat(await this.session.getRandomSongs(30).catch(() => []));
    }
    const fresh = [];
    for (const song of songs) {
      if (!played.has(song.id)) { played.add(song.id); fresh.push(song); }
      if (fresh.length >= 20) break;
    }
    // Something else was played or queued while the server was looking.
    if (!fresh.length || this.currentItem !== from || this.index + 1 < this.items.length) return false;
    const added = fresh.map(s => item(s, true));
    this.items.push(...added);
    this.original?.push(...added);
    this.changed('queue');
    return true;
  }

  // ── Scrobbling ──────────────────────────────────────────

  timeUpdated() {
    const song = this.current;
    if (!song) return;
    if (!this.nowPlayingSent && this.audio.currentTime > 1) {
      this.nowPlayingSent = true;
      this.session.scrobble(song.id, false);
    }
    const length = this.duration;
    // As other players do: half the song, or four minutes, whichever comes first.
    if (!this.scrobbled && length > 30 && (this.audio.currentTime >= length / 2 || this.audio.currentTime >= 240)) {
      this.sendScrobble();
    }
    const tens = Math.floor(this.audio.currentTime / 10);
    if (tens !== this.rememberedAt) { this.rememberedAt = tens; this.remember(); }
    this.changed('time');
    this.updatePositionState();
    this.prepareNext();
  }

  sendScrobble() {
    if (this.scrobbled || !this.current) return;
    this.scrobbled = true;
    this.session.scrobble(this.current.id, true);
  }

  // ── Jump Back In ────────────────────────────────────────

  remember() {
    if (this.stopped) return;
    const song = this.current;
    const source = this.source;
    if (!song || !source || !source.id) return;
    const entry = {
      kind: source.kind, id: source.id, title: source.title, coverArt: source.coverArt || song.coverArt,
      songID: song.id, songTitle: song.title, position: this.currentTime,
      songDuration: this.duration || song.duration || 0, at: Date.now(),
    };
    this.recents = [entry, ...this.recents.filter(r => !(r.kind === entry.kind && r.id === entry.id))].slice(0, 20);
    this.store('recents', this.recents);
    this.changed('recents');
  }

  forgetRecent(kind, id) {
    this.recents = this.recents.filter(r => !(r.kind === kind && r.id === id));
    this.store('recents', this.recents);
    this.changed('recents');
  }

  // ── Kept in this browser ────────────────────────────────

  load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(`${this.keyPrefix}.${key}`)) ?? fallback; } catch { return fallback; }
  }

  store(key, value) {
    try { localStorage.setItem(`${this.keyPrefix}.${key}`, JSON.stringify(value)); } catch { /* full */ }
  }

  savePrefs() {
    this.store('prefs', { repeatMode: this.repeatMode, keepPlaying: this.keepPlaying,
      maxBitRate: this.maxBitRate, volume: this.audio.volume, gapless: this.gapless });
  }

  saveQueue() {
    if (this.stopped) return;
    if (!this.hasQueue) { this.store('queue', null); return; }
    // Up to 500 songs around the current one, so a huge queue doesn't fill the storage.
    const start = Math.max(0, this.index - 100);
    const kept = this.items.slice(start, start + 500);
    this.store('queue', {
      songs: kept.map(i => i.song), auto: kept.map(i => i.auto), index: this.index - start,
      position: this.currentTime, source: this.source, isShuffled: this.isShuffled,
      original: this.original && kept.length === this.items.length ? this.savedOrder(kept) : null,
    });
  }

  /** The order before shuffling, as positions in the saved queue. */
  savedOrder(kept) {
    const at = new Map(kept.map((i, n) => [i, n]));
    return this.original.map(i => at.get(i)).filter(n => n !== undefined);
  }

  restoreQueue() {
    const saved = this.load('queue', null);
    if (!saved || !saved.songs || !saved.songs.length) return;
    this.items = saved.songs.map((s, i) => item(s, !!(saved.auto && saved.auto[i])));
    this.source = saved.source || null;
    this.isShuffled = !!saved.isShuffled;
    if (Array.isArray(saved.original)) this.original = saved.original.map(n => this.items[n]).filter(Boolean);
    this.index = Math.min(Math.max(saved.index || 0, 0), this.items.length - 1);
    // Ready to carry on, but waiting for a click: browsers don't let pages start sound alone.
    this.pendingSeek = saved.position || null;
    this.audio.src = this.session.streamURL(this.current.id, this.maxBitRate);
    this.audio.preload = 'metadata';
    this.updateMediaSession();
  }

  /** Signing out: keep the place, then let go of the audio. */
  stop() {
    this.remember();
    this.saveQueue();
    this.stopped = true;
    this.dropStandby();
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
  }

  // ── Media keys and the system's Now Playing ─────────────

  setUpMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const handlers = {
      play: () => this.resume(),
      pause: () => this.pause(),
      previoustrack: () => this.previous(),
      nexttrack: () => this.next(),
      seekto: d => this.seek(d.seekTime),
      seekbackward: d => this.seek(this.currentTime - (d.seekOffset || 10)),
      seekforward: d => this.seek(this.currentTime + (d.seekOffset || 10)),
    };
    for (const [action, handler] of Object.entries(handlers)) {
      try { ms.setActionHandler(action, handler); } catch { /* unsupported */ }
    }
  }

  updateMediaSession() {
    if (!('mediaSession' in navigator) || !this.current) return;
    const song = this.current;
    const artwork = song.coverArt ? [96, 256, 512].map(size => ({
      src: new URL(this.session.coverURL(song.coverArt, size), location.href).href,
      sizes: `${size}x${size}`,
    })) : [];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: song.title || '', artist: song.artist || '', album: song.album || '', artwork,
    });
  }

  updatePositionState() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    const duration = this.duration;
    if (!duration) return;
    try {
      navigator.mediaSession.setPositionState({
        duration, playbackRate: 1, position: Math.min(this.audio.currentTime, duration),
      });
    } catch { /* ignore */ }
  }
}
