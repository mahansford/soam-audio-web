// SPDX-License-Identifier: AGPL-3.0-or-later
// The Subsonic / OpenSubsonic API, and the signed-in session.
//
// With SERVER_URL set on the container, requests go to /rest/ on this same site and nginx
// passes them to the server, so the browser never needs the server's own address. The
// password itself is never stored: only the salted token made from it (or an API key).

import { md5 } from './md5.js';

const CLIENT = 'SoAmAudioWeb';
const API_VERSION = '1.16.1';
const STORE_KEY = 'soam.session';

export const config = Object.assign({ proxied: false, serverName: '', sourceUrl: '', websiteUrl: '', testflightUrl: '', christmas: 'auto', version: '' }, window.SOAM_CONFIG || {});

export class SubsonicError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function randomSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function hex(text) {
  return Array.from(new TextEncoder().encode(text), b => b.toString(16).padStart(2, '0')).join('');
}

/** "music.example.com" -> "https://music.example.com"; drops a trailing /rest. */
export function normaliseServerURL(text) {
  let value = (text || '').trim().replace(/\/+$/, '').replace(/\/rest$/i, '');
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) {
    const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local(:|$)/i.test(value);
    value = (local ? 'http://' : 'https://') + value;
  }
  return value;
}

export const AuthMethods = {
  token: { title: 'Password (Secure Token)', needsUsername: true },
  apiKey: { title: 'API Key', needsUsername: false },
  password: { title: 'Password (Sent Encoded)', needsUsername: true },
};

export class Session {
  /** auth: { method, username, t, s } | { method: 'apiKey', apiKey } | { method: 'password', username, p } */
  constructor({ base, auth, serverName }) {
    this.base = base;               // '' when proxied, else e.g. https://music.example.com
    this.auth = auth;
    this.serverName = serverName || '';
  }

  static fromCredentials({ base, method, username, secret }) {
    let auth;
    if (method === 'apiKey') auth = { method, apiKey: secret };
    else if (method === 'password') auth = { method, username, p: 'enc:' + hex(secret) };
    else {
      const s = randomSalt();
      auth = { method: 'token', username, t: md5(secret + s), s };
    }
    return new Session({ base, auth });
  }

  static restore() {
    for (const store of [localStorage, sessionStorage]) {
      try {
        const saved = JSON.parse(store.getItem(STORE_KEY) || 'null');
        if (saved && saved.auth) return new Session(saved);
      } catch { /* ignore */ }
    }
    return null;
  }

  save(remember) {
    const data = JSON.stringify({ base: this.base, auth: this.auth, serverName: this.serverName });
    (remember ? localStorage : sessionStorage).setItem(STORE_KEY, data);
    (remember ? sessionStorage : localStorage).removeItem(STORE_KEY);
  }

  static forget() {
    localStorage.removeItem(STORE_KEY);
    sessionStorage.removeItem(STORE_KEY);
  }

  get username() { return this.auth.username || ''; }

  /** A per-user, per-server key for things kept in this browser. */
  get storageKey() { return `${this.base || 'proxied'}|${this.username || 'apikey'}`; }

  get displayName() {
    if (this.serverName) return this.serverName;
    if (config.serverName) return config.serverName;
    if (this.base) {
      try { return new URL(this.base).host; } catch { /* fall through */ }
    }
    return location.host;
  }

  authParams() {
    const a = this.auth;
    if (a.method === 'apiKey') return { apiKey: a.apiKey };
    if (a.method === 'password') return { u: a.username, p: a.p };
    return { u: a.username, t: a.t, s: a.s };
  }

  url(endpoint, params = {}) {
    const query = new URLSearchParams({ ...this.authParams(), v: API_VERSION, c: CLIENT, f: 'json' });
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;  // ('' is kept: an empty search means everything)
      if (Array.isArray(value)) value.forEach(v => query.append(key, v));
      else query.set(key, value);
    }
    return `${this.base}/rest/${endpoint}?${query}`;
  }

  async call(endpoint, params = {}, { signal, form = false } = {}) {
    let response;
    try {
      // A long list of songs doesn't fit in an address, so it's sent as a form instead.
      const [address, query] = this.url(endpoint, params).split('?');
      response = form
        ? await fetch(address, { method: 'POST', body: new URLSearchParams(query), signal, credentials: 'omit' })
        : await fetch(`${address}?${query}`, { signal, credentials: 'omit' });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new SubsonicError(this.base
        ? "Couldn't reach the server. Check the address, and that it allows this site (CORS)."
        : "Couldn't reach the server.");
    }
    if (response.status === 502 || response.status === 504) {
      throw new SubsonicError("The music server isn't answering. Check it's running, and the SERVER_URL setting.");
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new SubsonicError(response.ok
        ? "That doesn't look like a Navidrome or Subsonic server."
        : `The server answered with an error (${response.status}).`);
    }
    const payload = body['subsonic-response'];
    if (!payload) throw new SubsonicError("That doesn't look like a Navidrome or Subsonic server.");
    if (payload.status !== 'ok') {
      const error = payload.error || {};
      const messages = {
        40: 'Wrong username or password.',
        41: "This server doesn't accept secure tokens. Choose “Password (Sent Encoded)” and try again.",
        42: "This server doesn't support signing in with an API key.",
        43: 'Use either a password or an API key, not both.',
        44: "That API key isn't valid.",
        50: "You don't have permission to do that.",
        70: "It isn't on the server any more.",
      };
      throw new SubsonicError(messages[error.code] || error.message || 'The server reported an error.', error.code);
    }
    return payload;
  }

  // ── Library ─────────────────────────────────────────────

  ping() { return this.call('ping'); }

  async getArtists() {
    const r = await this.call('getArtists');
    return (r.artists && r.artists.index) || [];
  }

  async getArtist(id) { return (await this.call('getArtist', { id })).artist; }

  async getArtistInfo(id) {
    try { return (await this.call('getArtistInfo2', { id })).artistInfo2 || {}; } catch { return {}; }
  }

  async getAlbum(id) {
    const album = (await this.call('getAlbum', { id })).album;
    album.song = album.song || [];
    return album;
  }

  async getAlbumList(type, size = 40, offset = 0) {
    const r = await this.call('getAlbumList2', { type, size, offset });
    return (r.albumList2 && r.albumList2.album) || [];
  }

  async search(query, { artistCount = 20, albumCount = 20, songCount = 50 } = {}, signal) {
    const r = await this.call('search3', { query, artistCount, albumCount, songCount }, { signal });
    const result = r.searchResult3 || {};
    return { artists: result.artist || [], albums: result.album || [], songs: result.song || [] };
  }

  /** Every song, a page at a time (search3 with an empty query, as Navidrome allows). */
  async librarySongs(offset, count) {
    const r = await this.call('search3', { query: '', artistCount: 0, albumCount: 0, songCount: count, songOffset: offset });
    return (r.searchResult3 && r.searchResult3.song) || [];
  }

  async getRandomSongs(size) {
    const r = await this.call('getRandomSongs', { size });
    return (r.randomSongs && r.randomSongs.song) || [];
  }

  async getSimilarSongs(id, count = 50) {
    try {
      const r = await this.call('getSimilarSongs2', { id, count });
      return (r.similarSongs2 && r.similarSongs2.song) || [];
    } catch { return []; }
  }

  async getPlaylists() {
    const r = await this.call('getPlaylists');
    return (r.playlists && r.playlists.playlist) || [];
  }

  async getPlaylist(id) {
    const playlist = (await this.call('getPlaylist', { id })).playlist;
    playlist.entry = playlist.entry || [];
    return playlist;
  }

  // ── Making and changing playlists ───────────────────────

  async createPlaylist(name, songId = []) {
    const r = await this.call('createPlaylist', { name, songId }, { form: songId.length > 50 });
    return r.playlist || {};
  }

  addToPlaylist(playlistId, songIdToAdd) {
    return this.call('updatePlaylist', { playlistId, songIdToAdd }, { form: songIdToAdd.length > 50 });
  }

  editPlaylist(playlistId, { name, comment }) { return this.call('updatePlaylist', { playlistId, name, comment }); }

  removeFromPlaylist(playlistId, songIndexToRemove) {
    return this.call('updatePlaylist', { playlistId, songIndexToRemove }, { form: songIndexToRemove.length > 50 });
  }

  /** The same playlist with its songs in a new order. */
  replacePlaylistSongs(playlistId, songId) {
    return this.call('createPlaylist', { playlistId, songId }, { form: songId.length > 50 });
  }

  deletePlaylist(id) { return this.call('deletePlaylist', { id }); }

  // ── Favourites, genres and an artist's best known songs ─

  async getStarred() {
    const s = (await this.call('getStarred2')).starred2 || {};
    return { artists: s.artist || [], albums: s.album || [], songs: s.song || [] };
  }

  async getGenres() {
    const r = await this.call('getGenres');
    return (r.genres && r.genres.genre) || [];
  }

  async getAlbumsByGenre(genre, size = 80, offset = 0) {
    const r = await this.call('getAlbumList2', { type: 'byGenre', genre, size, offset });
    return (r.albumList2 && r.albumList2.album) || [];
  }

  async getSongsByGenre(genre, count = 200) {
    const r = await this.call('getSongsByGenre', { genre, count });
    return (r.songsByGenre && r.songsByGenre.song) || [];
  }

  /** The server gets these from Last.fm, when that's set up; otherwise there are none. */
  async getTopSongs(artist, count = 10) {
    try {
      const r = await this.call('getTopSongs', { artist, count });
      return (r.topSongs && r.topSongs.song) || [];
    } catch { return []; }
  }

  setStarred(starred, kind, id) {
    const key = { song: 'id', album: 'albumId', artist: 'artistId' }[kind];
    return this.call(starred ? 'star' : 'unstar', { [key]: id });
  }

  scrobble(id, submission) {
    return this.call('scrobble', { id, submission, time: submission ? Date.now() : undefined }).catch(() => {});
  }

  /** Synced lyrics if the server has them (OpenSubsonic), else plain ones, else null. */
  async getLyrics(song) {
    try {
      const r = await this.call('getLyricsBySongId', { id: song.id });
      const list = (r.lyricsList && r.lyricsList.structuredLyrics) || [];
      const best = list.find(l => l.synced) || list[0];
      if (best && best.line && best.line.length) {
        return { synced: !!best.synced, lines: best.line.map(l => ({ start: ((l.start ?? 0) - (best.offset || 0)) / 1000, text: l.value || '' })) };
      }
    } catch { /* not supported: try the older call */ }
    try {
      const r = await this.call('getLyrics', { artist: song.artist || '', title: song.title || '' });
      const value = r.lyrics && r.lyrics.value;
      if (value && value.trim()) return { synced: false, lines: value.split(/\r?\n/).map(text => ({ text })) };
    } catch { /* none */ }
    return null;
  }

  // ── Media ───────────────────────────────────────────────

  streamURL(id, maxBitRate) {
    return this.url('stream', { id, maxBitRate: maxBitRate || undefined, format: maxBitRate ? 'mp3' : undefined });
  }

  coverURL(id, size) {
    if (!id) return '';
    return this.url('getCoverArt', { id, size });
  }
}
