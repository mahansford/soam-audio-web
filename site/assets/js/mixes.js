// SPDX-License-Identifier: AGPL-3.0-or-later
// Made for You: daily mixes made in the browser from the whole library, the same way the
// apps make them (decades, Heavy Rotation, Favourites, Discovery, Recently Added, genres).
// Seeded by the date, so a day's mixes stay the same until tomorrow.

import { christmasAvailable, christmasIsOn, isChristmasSong, sleepsUntilChristmas } from './festive.js';

const MIXES_VERSION = 2;  // goes up when the mixes change, so kept ones are made again
const MIX_SIZE = 40;
const MAX_PER_ARTIST = 4;
const DAY = 86_400_000;
const MASK = (1n << 64n) - 1n;

export function stableHash(text) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & MASK;
  }
  return hash;
}

class SeededRNG {
  constructor(seed) { this.state = BigInt.asUintN(64, seed); }
  next() {
    this.state = (this.state + 0x9E3779B97F4A7C15n) & MASK;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & MASK;
    return z ^ (z >> 31n);
  }
  below(n) { return Number(this.next() % BigInt(n)); }
}

const FAMILIES = [
  ['Metal', ['metal']],
  ['Hip-Hop', ['hip hop', 'hip-hop', 'hiphop', 'rap', 'grime', 'drill', 'trap']],
  ['R&B & Soul', ['r&b', 'rnb', 'r and b', 'rhythm and blues', 'soul', 'funk', 'motown']],
  ['Indie', ['indie', 'britpop']],
  ['Chill', ['ambient', 'chill', 'lo-fi', 'lofi', 'downtempo', 'trip hop', 'trip-hop', 'new age']],
  ['Dance', ['dance', 'house', 'techno', 'trance', 'edm', 'electronic', 'electro', 'dubstep', 'drum and bass',
    'drum & bass', 'drum n bass', 'dnb', 'garage', 'disco', 'hardstyle', 'breakbeat', 'synthwave', 'club', 'jungle']],
  ['Jazz', ['jazz', 'swing', 'bebop', 'big band']],
  ['Classical', ['classical', 'orchestra', 'opera', 'baroque', 'symphon', 'chamber', 'piano']],
  ['Country', ['country', 'bluegrass', 'americana']],
  ['Folk', ['folk', 'acoustic', 'singer-songwriter', 'singer/songwriter', 'singer songwriter']],
  ['Reggae', ['reggae', 'ska', 'dancehall', 'dub']],
  ['Latin', ['latin', 'salsa', 'reggaeton', 'bossa', 'samba', 'flamenco', 'tango', 'cumbia']],
  ['Blues', ['blues']],
  ['Soundtrack', ['soundtrack', 'score', 'film', 'musical', 'ost', 'video game']],
  ['Rock', ['rock', 'punk', 'grunge', 'alternative', 'emo', 'shoegaze', 'new wave', 'post-punk']],
  ['Pop', ['pop']],
];
const WHOLE_WORDS = new Set(['ost', 'rap', 'dub', 'ska', 'emo', 'edm', 'dnb', 'rnb', 'r&b']);
const familyCache = new Map();

/** Folds messy genre tags ("House", "EDM") into families people recognise ("Dance"). */
export function genreFamily(genre) {
  if (familyCache.has(genre)) return familyCache.get(genre);
  const tidy = genre.trim();
  const lowered = tidy.toLowerCase();
  const words = new Set(lowered.split(/[^\p{L}\p{N}&]+/u).filter(Boolean));
  let name = tidy;
  for (const [family, keys] of FAMILIES) {
    if (keys.some(k => WHOLE_WORDS.has(k) ? words.has(k) : lowered.includes(k))) { name = family; break; }
  }
  familyCache.set(genre, name);
  return name;
}

function familyCounts(songs) {
  const counts = new Map();
  for (const s of songs) {
    if (!s.genre || !s.genre.trim()) continue;
    const name = genreFamily(s.genre);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function capPerArtist(songs, cap = MAX_PER_ARTIST) {
  const per = new Map();
  const out = [];
  for (const s of songs) {
    const key = s.artist || '';
    const n = per.get(key) || 0;
    if (n < cap) { out.push(s); per.set(key, n + 1); }
  }
  return out;
}

function sample(pool, seed) {
  const rng = new SeededRNG(seed);
  const list = pool.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.below(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return capPerArtist(list).slice(0, MIX_SIZE);
}

export const decadeLabel = decade => String(((decade % 100) + 100) % 100).padStart(2, '0') + 's';
const slug = name => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join('-');
const time = text => (text ? Date.parse(text) || 0 : 0);

function daySeed(date) {
  const key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  return BigInt.asUintN(64, BigInt(key) * 0x9E3779B97F4A7C15n);
}

function mix(id, kind, title, subtitle, songs, extra = {}) {
  return { id, kind, title, subtitle, songs, isDaily: kind === 'decade' || kind === 'decadeGenre', ...extra };
}

export function makeDailyMixes(songs, day = new Date()) {
  const seed = daySeed(day);
  const now = day.getTime();
  const mixes = [];

  // In December, the Christmas songs (however they're tagged).
  if (christmasAvailable(day)) {
    const festive = songs.filter(isChristmasSong);
    if (festive.length >= 5) {
      mixes.push(mix('christmas', 'christmas', 'Christmas Mix', 'Christmas songs from your library',
        sample(festive, seed + 2512n), { librarySize: festive.length }));
    }
  }

  // Decades, each with up to two genre sub-mixes ("80s Pop").
  const byDecade = new Map();
  for (const s of songs) {
    if (!s.year) continue;
    const decade = Math.floor(s.year / 10) * 10;
    if (!byDecade.has(decade)) byDecade.set(decade, []);
    byDecade.get(decade).push(s);
  }
  for (const decade of [...byDecade.keys()].sort((a, b) => b - a)) {
    const pool = byDecade.get(decade);
    if (pool.length < 10) continue;
    mixes.push(mix(`decade-${decade}`, 'decade', `${decadeLabel(decade)} Mix`, `Songs from the ${decade}s`,
      sample(pool, seed + BigInt(decade)), { decade }));
    const families = familyCounts(pool).filter(f => f.count >= 15 && f.count <= pool.length * 0.8).slice(0, 2);
    for (const family of families) {
      const genreSongs = pool.filter(s => s.genre && genreFamily(s.genre) === family.name);
      mixes.push(mix(`decade-${decade}-${slug(family.name)}`, 'decadeGenre', `${decadeLabel(decade)} ${family.name}`,
        `${family.name} from the ${decade}s`, sample(genreSongs, seed + BigInt(decade) + stableHash(family.name)),
        { decade, genre: family.name }));
    }
  }

  const heavy = capPerArtist(songs.filter(s => s.playCount > 0 && time(s.played) >= now - 30 * DAY)
    .sort((a, b) => b.playCount - a.playCount || (a.id < b.id ? -1 : 1))).slice(0, MIX_SIZE);
  if (heavy.length >= 10) mixes.push(mix('heavy-rotation', 'heavyRotation', 'Heavy Rotation', "What you've had on repeat", heavy));

  const favourites = songs.filter(s => s.starred || (s.userRating || 0) >= 4);
  if (favourites.length >= 10) {
    mixes.push(mix('favourites', 'favourites', 'Favourites Mix', 'Your starred & top-rated', sample(favourites, seed + 101n)));
  }

  const unplayed = songs.filter(s => !s.playCount);
  if (unplayed.length >= 10) {
    mixes.push(mix('discovery', 'discovery', 'Discovery', "Gems you haven't played yet", sample(unplayed, seed + 202n)));
  }

  const fresh = capPerArtist(songs.filter(s => time(s.created) >= now - 30 * DAY)
    .sort((a, b) => time(b.created) - time(a.created))).slice(0, MIX_SIZE);
  if (fresh.length >= 5) mixes.push(mix('recently-added', 'recentlyAdded', 'Recently Added', 'Fresh in your library', fresh));

  for (const family of familyCounts(songs).filter(f => f.count >= 10).slice(0, 6)) {
    const pool = songs.filter(s => s.genre && genreFamily(s.genre) === family.name);
    mixes.push(mix(`genre-${slug(family.name)}`, 'genre', `${family.name} Mix`, `Your ${family.name} favourites`,
      sample(pool, seed + stableHash(family.name)), { genre: family.name }));
  }
  return mixes.map(m => ({ ...m, songs: m.songs }));
}

export function artistRadio(artist, songs, day = new Date()) {
  const own = songs.filter(s => s.artist === artist);
  if (!own.length) return null;
  const genres = new Set(own.map(s => s.genre).filter(Boolean));
  const pool = own.concat(songs.filter(s => s.artist !== artist && s.genre && genres.has(s.genre)));
  if (pool.length < 10) return null;
  return mix(`radio-${artist.toLowerCase()}`, 'artistRadio', `${artist} Radio`, `Based on ${artist}`,
    sample(pool, daySeed(day) + stableHash(artist)), { artist });
}

// ── The poster covers ─────────────────────────────────────

export function mixHue(m) { return m.kind === 'christmas' ? 354 : Number(stableHash(m.id) % 360n); }

export function mixHeadline(m) {
  switch (m.kind) {
    case 'decade': return decadeLabel(m.decade);
    case 'heavyRotation': return 'ON REPEAT';
    case 'favourites': return 'FAVOURITES';
    case 'christmas': return 'CHRISTMAS';
    case 'discovery': return 'DISCOVERY';
    case 'recentlyAdded': return 'FRESH';
    case 'genre': return m.genre.toUpperCase();
    case 'artistRadio': return 'RADIO';
    case 'decadeGenre': return `${decadeLabel(m.decade)} ${m.genre.toUpperCase()}`;
    default: return m.title.toUpperCase();
  }
}

export function mixKicker(m) {
  switch (m.kind) {
    case 'decade': case 'decadeGenre': return 'DAILY DECADES';
    case 'heavyRotation': return 'HEAVY ROTATION';
    case 'discovery': return 'NEW TO YOU';
    case 'christmas': {
      const sleeps = sleepsUntilChristmas();
      return sleeps === 0 ? 'MERRY CHRISTMAS' : sleeps === 1 ? 'CHRISTMAS EVE' : sleeps < 25 ? `${sleeps} SLEEPS TO GO` : 'TIS THE SEASON';
    }
    case 'recentlyAdded': return 'RECENTLY ADDED';
    case 'genre': return 'GENRE MIX';
    case 'artistRadio': return m.artist.toUpperCase();
    default: return 'MADE FOR YOU';
  }
}

/** The artist with the most songs in a mix, for the photo behind the poster. */
export function featuredArtist(songs) {
  const counts = new Map();
  for (const s of songs) if (s.artistId) counts.set(s.artistId, (counts.get(s.artistId) || 0) + 1);
  let best = null;
  for (const [id, n] of counts) if (!best || n > counts.get(best)) best = id;
  return best ? { artistID: best, fallbackCover: songs.find(s => s.artistId === best)?.coverArt } : null;
}

export function leadingArtists(songs, limit = 2) {
  const counts = new Map();
  for (const s of songs) {
    const name = (s.artist || '').trim();
    if (name) counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name]) => name);
}

// ── Loading the library and keeping today's mixes ─────────

export class MixService extends EventTarget {
  constructor(session) {
    super();
    this.session = session;
    this.state = 'idle';  // idle | loading | loaded | failed
    this.mixes = [];
    this.songs = null;
    this.key = `soam.${session.storageKey}.mixes`;
  }

  todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  async loadIfNeeded() {
    if (this.state === 'loading') return this.refreshing;
    if (this.state === 'loaded' && this.day === this.todayKey()) return;
    try {
      const saved = JSON.parse(localStorage.getItem(this.key) || 'null');
      if (saved && saved.day === this.todayKey() && saved.version === MIXES_VERSION && Array.isArray(saved.mixes)) {
        this.mixes = saved.mixes;
        this.day = saved.day;
        this.state = 'loaded';
        this.changed();
        return;
      }
    } catch { /* make them again */ }
    await this.refresh();
  }

  refresh() {
    this.refreshing ??= this.makeMixes().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  async makeMixes() {
    this.state = 'loading';
    this.changed();
    try {
      const songs = await this.librarySnapshot(true);
      this.mixes = makeDailyMixes(songs);
      this.day = this.todayKey();
      this.state = 'loaded';
      try {
        localStorage.setItem(this.key, JSON.stringify({ day: this.day, version: MIXES_VERSION, mixes: this.mixes }));
      } catch { /* too big to keep: made again next time */ }
    } catch (error) {
      this.state = this.mixes.length ? 'loaded' : 'failed';
      this.error = error.message;
    }
    this.changed();
  }

  /** Every song on the server (up to 50,000), kept in memory for mixes and artist radio. */
  async librarySnapshot(reload = false) {
    if (this.songs && !reload) return this.songs;
    const page = 500;
    const songs = [];
    for (let offset = 0; offset < 50_000; offset += page) {
      const batch = await this.session.librarySongs(offset, page);
      songs.push(...batch);
      if (batch.length < page) break;
    }
    this.songs = songs;
    return songs;
  }

  find(id) { return this.mixes.find(m => m.id === id) || (this.radio && this.radio.id === id ? this.radio : null); }

  async artistRadio(artist) {
    const songs = await this.librarySnapshot();
    this.radio = artistRadio(artist, songs);
    return this.radio;
  }

  /** Themed mixes first, then the daily decades, as on iPhone. */
  get ordered() {
    const shown = this.mixes.filter(m => m.kind !== 'christmas' || christmasIsOn());
    return shown.filter(m => !m.isDaily).concat(shown.filter(m => m.isDaily));
  }

  get christmas() { return this.mixes.find(m => m.kind === 'christmas') || null; }

  changed() { this.dispatchEvent(new Event('change')); }
}
