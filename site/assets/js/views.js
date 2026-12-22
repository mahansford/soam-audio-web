// SPDX-License-Identifier: AGPL-3.0-or-later
// The pages: Home, Made for You, the library sections, album / artist / playlist / mix
// pages and search. Each is { title, toolbar, render(root, isCurrent) }.

import { christmasBanner, christmasIsOn } from './festive.js';
import { icon } from './icons.js';
import {
  albumCard, app, artwork, coverCard, esc, failed, format, heartButton, loading, markCurrentSong, mixCard,
  mixCover, registerList, shelf, toast, trackList, trackRows, unavailable,
} from './ui.js';
import { stableHash } from './mixes.js';
import { deletePlaylist, editPlaylist } from './playlists.js';

const GUTTER_GRID = 'grid';

const refreshButton = '<button class="tool" data-action="refresh" title="Refresh (⌘R)">' + icon('refresh') + '</button>';

// ── Home ──────────────────────────────────────────────────

export function homeView() {
  let shelves = null;
  return {
    title: 'Home',
    toolbar: refreshButton,
    async render(root, isCurrent, { reload = false } = {}) {
      if (!shelves || reload) {
        if (!shelves) root.innerHTML = loading();
        const s = app.session;
        const types = ['newest', 'recent', 'frequent', 'starred', 'random'];
        const [picks, ...albums] = await Promise.allSettled([s.getRandomSongs(18), ...types.map(t => s.getAlbumList(t, 20))]);
        if (!isCurrent()) return;
        if (albums.every(r => r.status === 'rejected')) {
          root.innerHTML = failed(albums[0].reason);
          return;
        }
        const value = r => (r.status === 'fulfilled' ? r.value : []);
        shelves = {
          quickPicks: value(picks), recentlyAdded: value(albums[0]), recentlyPlayed: value(albums[1]),
          mostPlayed: value(albums[2]), loved: value(albums[3]), rediscover: value(albums[4]),
        };
        if (reload) app.mixes.refresh();
      }
      draw(root);
    },
    redrawMixes(root) {
      const slot = root.querySelector('[data-slot="mixes"]');
      if (slot) slot.innerHTML = mixShelf();
      const banner = root.querySelector('[data-slot="christmas"]');
      if (banner) banner.innerHTML = festiveBanner();
    },
    async refreshQuickPicks(root, isShown) {
      const songs = await app.session.getRandomSongs(18).catch(() => null);
      if (!isShown()) return;
      if (songs?.length) shelves.quickPicks = songs; else toast("Couldn't get new picks.");
      draw(root);
    },
    async shuffleRediscover(root, isShown) {
      const albums = await app.session.getAlbumList('random', 20).catch(() => null);
      if (!isShown()) return;
      if (albums?.length) shelves.rediscover = albums; else toast("Couldn't get new albums.");
      draw(root);
    },
  };

  function draw(root) {
    const scroll = root.scrollTop;
    const recents = app.player.recents;
    const empty = !recents.length && Object.values(shelves).every(list => !list.length);
    if (empty) {
      root.innerHTML = unavailable({ title: 'Your Library Is Empty', symbol: 'home', message: 'Add music to your server and it will show up here.' });
      return;
    }
    const albumShelf = (title, albums) => (albums.length ? shelf({ title, body: albums.map(a => albumCard(a)).join('') }) : '');
    root.innerHTML = `<div class="home">
      <div data-slot="christmas">${festiveBanner()}</div>
      ${recents.length ? shelf({ title: 'Jump Back In', body: recents.slice(0, 10).map(resumeCard).join('') }) : ''}
      <div data-slot="mixes">${mixShelf()}</div>
      ${shelves.quickPicks.length ? quickPicks(shelves.quickPicks) : ''}
      ${albumShelf('Recently Played', shelves.recentlyPlayed)}
      ${albumShelf('Recently Added', shelves.recentlyAdded)}
      ${albumShelf('Most Played', shelves.mostPlayed)}
      ${albumShelf('Loved Albums', shelves.loved)}
      ${shelves.rediscover.length ? shelf({ title: 'Rediscover', action: { title: 'New Albums', icon: 'shuffle', action: 'rediscover' },
        body: shelves.rediscover.map(a => albumCard(a)).join('') }) : ''}
    </div>`;
    root.scrollTop = scroll;
    markCurrentSong();
  }
}

function festiveBanner() {
  if (!christmasIsOn()) return '';
  const m = app.mixes;
  return christmasBanner({ mix: m.christmas, loading: m.state === 'loading' || m.state === 'idle', esc, icon });
}

function mixShelf() {
  const m = app.mixes;
  if (m.state === 'loaded' && m.mixes.length) {
    return shelf({ title: 'Made for You', subtitle: 'New every day', body: m.ordered.map(mixCard).join('') });
  }
  if (m.state === 'loading' || m.state === 'idle') {
    return `<section class="shelf"><header class="shelf-header"><div><h2>Made for You</h2><p>Making today's mixes…</p></div></header>
      <div class="shelf-spinner"><div class="spinner small"></div></div></section>`;
  }
  return '';
}

function resumeCard(entry) {
  const mix = entry.kind === 'mix' ? app.mixes.find(entry.id) : null;
  const progress = entry.songDuration > 0 ? Math.min(Math.max(entry.position / entry.songDuration, 0), 1) : null;
  return `<button class="resume-card" data-action="resume" data-kind="${esc(entry.kind)}" data-id="${esc(entry.id)}"
      title="Resume ${esc(entry.title)}" aria-label="Resume ${esc(entry.title)}, ${esc(entry.songTitle)}">
    <div class="resume-art">${mix ? mixCover(mix, { compact: true }) : artwork(entry.coverArt, { size: 200, placeholder: entry.kind === 'mix' ? 'sparkles' : 'note' })}
      <div class="resume-play">${icon('play')}</div></div>
    <div class="resume-text">
      <div class="title">${esc(entry.title)}</div>
      <div class="sub">${esc(entry.songTitle)}</div>
      ${progress != null ? `<div class="progress"><div style="width:${(progress * 100).toFixed(1)}%"></div></div>` : ''}
    </div>
  </button>`;
}

function quickPicks(songs) {
  const list = registerList(songs, null);
  const body = `<div class="quick-picks">${songs.map((song, index) => `
    <button class="quick-pick" data-action="list-play" data-list="${list}" data-index="${index}" data-song="${esc(song.id)}" data-menu="song">
      ${artwork(song.coverArt, { size: 80, cls: 'thumb' })}
      <span class="text"><span class="title">${esc(song.title)}</span><span class="sub">${esc(song.artist || '')}</span></span>
    </button>`).join('')}</div>`;
  return shelf({ title: 'Quick Picks', subtitle: 'A random handful from your library', cls: 'picks',
    action: { title: 'New Picks', icon: 'refresh', action: 'quick-picks' }, body });
}

// ── Made for You ──────────────────────────────────────────

export function mixesView() {
  return {
    title: 'Made for You',
    toolbar: refreshButton,
    render(root) {
      const m = app.mixes;
      if (m.state === 'loaded' && m.mixes.length) {
        root.innerHTML = `<div class="${GUTTER_GRID} mix-grid">${m.ordered.map(mixCard).join('')}</div>`;
      } else if (m.state === 'loaded' || m.state === 'failed') {
        root.innerHTML = unavailable({ title: 'No Mixes Yet', symbol: 'sparkles', retry: m.state === 'failed',
          message: m.state === 'failed' ? m.error : 'Mixes are made from your library. Play some music and check back.' });
      } else {
        root.innerHTML = `<div class="state"><div class="spinner"></div><p>Making today's mixes from your library…</p></div>`;
      }
    },
    redrawMixes(root) { this.render(root); },
  };
}

// ── Albums (and Recently Added, Favourites) ───────────────

const SORTS = [
  ['alphabeticalByName', 'Title'], ['alphabeticalByArtist', 'Artist'], ['newest', 'Recently Added'],
  ['recent', 'Recently Played'], ['frequent', 'Most Played'], ['random', 'Random'],
];

export function albumsView({ title, fixedSort = null, genre = null }) {
  const chosen = () => localStorage.getItem('soam.albumSort') || 'alphabeticalByName';
  const pageSize = 80;
  let albums = [];
  let reachedEnd = false;
  let loadingMore = false;
  let observer = null;
  let generation = 0;  // goes up with each new sort or refresh, so older pages are dropped
  const sort = () => fixedSort || chosen();
  const fetchPage = offset => (genre ? app.session.getAlbumsByGenre(genre, pageSize, offset) : app.session.getAlbumList(sort(), pageSize, offset));

  const toolbar = (genre ? '<button class="link-button" data-action="genre-shuffle">' + icon('shuffle') + '<span>Shuffle</span></button>' : '')
    + (fixedSort || genre ? '' : `<label class="sort-picker"><span class="visually-hidden">Sort By</span>
      <select data-change="album-sort">${SORTS.map(([value, label]) =>
        `<option value="${value}" ${value === chosen() ? 'selected' : ''}>${label}</option>`).join('')}</select>
      ${icon('chevronDown')}</label>`) + refreshButton;

  return {
    title,
    toolbar,
    async render(root, isCurrent) {
      const mine = ++generation;
      const isLatest = () => isCurrent() && mine === generation;
      observer?.disconnect();
      root.innerHTML = loading();
      reachedEnd = false;
      loadingMore = false;
      let first;
      try {
        first = await fetchPage(0);
      } catch (error) {
        if (isLatest()) root.innerHTML = failed(error);
        return;
      }
      if (!isLatest()) return;
      albums = first;
      reachedEnd = albums.length < pageSize || (!genre && sort() === 'random');
      if (!albums.length) {
        root.innerHTML = unavailable({ title: 'No Albums', symbol: 'stack', message: 'Add music to your server and it will show up here.' });
        return;
      }
      root.innerHTML = `<div class="${GUTTER_GRID}">${albums.map(a => albumCard(a)).join('')}</div><div class="sentinel"></div>`;
      observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) loadMore(root, isLatest);
      }, { root, rootMargin: '600px' });
      observer.observe(root.querySelector('.sentinel'));
    },
    leave() { observer?.disconnect(); },
    async shuffleGenre(button) {
      button.disabled = true;
      try {
        const songs = await app.session.getSongsByGenre(genre, 500);
        if (songs.length) app.player.play(songs, { shuffle: true }); else toast('No songs found in this genre.');
      } catch (error) { toast(error.message); }
      button.disabled = false;
    },
  };

  async function loadMore(root, isLatest) {
    if (loadingMore || reachedEnd) return;
    loadingMore = true;
    root.querySelector('.sentinel').innerHTML = '<div class="spinner small"></div>';
    try {
      const next = await fetchPage(albums.length);
      if (!isLatest()) return;
      const known = new Set(albums.map(a => a.id));
      const fresh = next.filter(a => !known.has(a.id));
      if (next.length < pageSize || !fresh.length) reachedEnd = true;
      albums.push(...fresh);
      root.querySelector('.grid').insertAdjacentHTML('beforeend', fresh.map(a => albumCard(a)).join(''));
      // Look again: on a big screen the end may still be in view.
      const sentinel = root.querySelector('.sentinel');
      observer.unobserve(sentinel);
      observer.observe(sentinel);
    } catch {
      // Scrolling back down tries again.
    } finally {
      if (isLatest()) {
        loadingMore = false;
        root.querySelector('.sentinel').innerHTML = '';
      }
    }
  }
}

// ── Songs ─────────────────────────────────────────────────

export function songsView() {
  const pageSize = 100;
  let songs = [];
  let reachedEnd = false;
  let loadingMore = false;
  let observer = null;
  let list = null;
  return {
    title: 'Songs',
    toolbar: `<button class="link-button" data-action="shuffle-all">${icon('shuffle')}<span>Shuffle</span></button>${refreshButton}`,
    async render(root, isCurrent) {
      observer?.disconnect();
      root.innerHTML = loading();
      let first;
      try { first = await app.session.librarySongs(0, pageSize); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      songs = first;
      reachedEnd = songs.length < pageSize;
      loadingMore = false;
      if (!songs.length) {
        root.innerHTML = unavailable({ title: 'No Songs', symbol: 'note', message: 'Add music to your server and it will show up here. (Some servers can only list songs by album.)' });
        return;
      }
      root.innerHTML = `<div class="songs-page">${trackList(songs)}</div><div class="sentinel"></div>`;
      list = root.querySelector('.track-list').dataset.list;
      markCurrentSong();
      const mine = songs;
      observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) loadMore(root, () => isCurrent() && mine === songs);
      }, { root, rootMargin: '1200px' });
      observer.observe(root.querySelector('.sentinel'));
    },
    leave() { observer?.disconnect(); },
    async shuffleAll(button) {
      button.disabled = true;
      try { app.player.play(await app.session.getRandomSongs(200)); } catch (error) { toast(error.message); }
      button.disabled = false;
    },
  };

  async function loadMore(root, isLatest) {
    if (loadingMore || reachedEnd) return;
    loadingMore = true;
    try {
      const next = await app.session.librarySongs(songs.length, pageSize);
      if (!isLatest()) return;
      const from = songs.length;
      const known = new Set(songs.map(s => s.id));
      const fresh = next.filter(s => !known.has(s.id));
      if (next.length < pageSize || !fresh.length) reachedEnd = true;
      songs.push(...fresh);  // (the registered list is this same array)
      root.querySelector('.track-list').insertAdjacentHTML('beforeend', trackRows(songs, list, { from }));
      markCurrentSong();
      const sentinel = root.querySelector('.sentinel');
      observer.unobserve(sentinel);
      observer.observe(sentinel);
    } catch {
      // Scrolling back down tries again.
    } finally {
      if (isLatest()) loadingMore = false;
    }
  }
}

// ── Genres ────────────────────────────────────────────────

export function genresView() {
  return {
    title: 'Genres',
    toolbar: refreshButton,
    async render(root, isCurrent) {
      root.innerHTML = loading();
      let genres;
      try { genres = await app.session.getGenres(); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      genres = genres.filter(g => g.value && g.albumCount !== 0).sort((a, b) => (b.songCount || 0) - (a.songCount || 0));
      if (!genres.length) {
        root.innerHTML = unavailable({ title: 'No Genres', symbol: 'tag', message: "Your music files don't have genres yet." });
        return;
      }
      root.innerHTML = `<div class="genre-grid">${genres.map(g => `
        <a class="genre-card" href="#/genre/${encodeURIComponent(g.value)}" style="--hue:${Number(stableHash(g.value) % 360n)}">
          <span class="title">${esc(g.value)}</span><span class="sub">${esc(format.albumCount(g.albumCount))}</span></a>`).join('')}</div>`;
    },
  };
}

// ── Favourites ────────────────────────────────────────────

export function favouritesView() {
  return {
    title: 'Favourites',
    toolbar: refreshButton,
    async render(root, isCurrent) {
      root.innerHTML = loading();
      let loved;
      try { loved = await app.session.getStarred(); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      const { artists, albums, songs } = loved;
      if (!artists.length && !albums.length && !songs.length) {
        root.innerHTML = unavailable({ title: 'No Favourites', symbol: 'heart', message: 'Songs, albums and artists you love show up here.' });
        return;
      }
      const list = songs.length ? registerList(songs) : null;
      root.innerHTML = `<div class="search-results">
        ${albums.length ? shelf({ title: 'Albums', body: albums.map(a => albumCard(a)).join('') }) : ''}
        ${artists.length ? shelf({ title: 'Artists', body: artists.map(artistCard).join('') }) : ''}
        ${songs.length ? `<section class="search-songs"><header class="songs-header"><div><h2>Songs</h2><p>${esc(format.albumSummary(songs))}</p></div>
          <div class="actions"><button class="button prominent" data-action="list-play" data-list="${list}">${icon('play')}<span>Play</span></button>
          <button class="button" data-action="list-shuffle" data-list="${list}">${icon('shuffle')}<span>Shuffle</span></button></div></header>
          ${trackList(songs)}</section>` : ''}
      </div>`;
      markCurrentSong();
    },
  };
}

const artistCard = a => coverCard({ href: `#/artist/${encodeURIComponent(a.id)}`, title: a.name,
  subtitle: format.albumCount(a.albumCount), coverArt: a.coverArt || `ar-${a.id}`, placeholder: 'mic', circle: true });

// ── Artists ───────────────────────────────────────────────

export function artistsView() {
  return {
    title: 'Artists',
    toolbar: refreshButton,
    async render(root, isCurrent) {
      root.innerHTML = loading();
      let indexes;
      try { indexes = await app.session.getArtists(); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      indexes = indexes.filter(i => i.artist && i.artist.length);
      if (!indexes.length) {
        root.innerHTML = unavailable({ title: 'No Artists', symbol: 'mic', message: 'Add music to your server and it will show up here.' });
        return;
      }
      root.innerHTML = `<div class="artist-list">
        <nav class="letter-index">${indexes.map(i => `<a href="#" data-action="jump-letter" data-letter="${esc(i.name)}">${esc(i.name)}</a>`).join('')}</nav>
        ${indexes.map(index => `<section class="list-section" data-letter="${esc(index.name)}">
          <h3>${esc(index.name)}</h3>
          ${index.artist.map(artist => `<a class="artist-row" href="#/artist/${encodeURIComponent(artist.id)}">
            ${artwork(artist.coverArt || `ar-${artist.id}`, { size: 80, cls: 'avatar', placeholder: 'mic' })}
            <span class="text"><span class="title">${esc(artist.name)}</span>
            <span class="sub">${esc(format.albumCount(artist.albumCount))}</span></span>
            <span class="chevron">${icon('chevronRight')}</span>
          </a>`).join('')}
        </section>`).join('')}
      </div>`;
    },
  };
}

// ── Playlists ─────────────────────────────────────────────

export function playlistsView() {
  return {
    title: 'Playlists',
    toolbar: `<button class="link-button" data-action="new-playlist">${icon('plus')}<span>New Playlist</span></button>${refreshButton}`,
    async render(root, isCurrent) {
      root.innerHTML = loading();
      let playlists;
      try { playlists = await app.playlists.load(); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      if (!playlists.length) {
        root.innerHTML = unavailable({ title: 'No Playlists', symbol: 'list', message: 'Choose New Playlist, or “Add to Playlist…” in the menu of any song or album.' });
        return;
      }
      root.innerHTML = `<div class="${GUTTER_GRID}">${playlists.map(p => coverCard({
        href: `#/playlist/${encodeURIComponent(p.id)}`, title: p.name, coverArt: p.coverArt, placeholder: 'list',
        subtitle: p.songCount != null ? format.songCount(p.songCount) : '',
      })).join('')}</div>`;
    },
  };
}

// ── Album, playlist and mix pages ─────────────────────────

function collectionHeader({ kind, coverArt, fallback, mix, placeholder = 'note', title, subtitle, subtitleHref, detail,
  note, list, love, songs }) {
  const empty = songs.length ? '' : 'disabled';
  return `<header class="collection-header">
    <div class="collection-art">${mix ? `<div class="art">${mixCover(mix)}</div>`
      : artwork(coverArt, { size: 600, placeholder, fallback })}</div>
    <div class="collection-text">
      <div class="kind">${esc(kind)}</div>
      <h1>${esc(title)}</h1>
      ${subtitle ? (subtitleHref ? `<a class="subtitle link" href="${esc(subtitleHref)}">${esc(subtitle)}</a>`
        : `<div class="subtitle">${esc(subtitle)}</div>`) : ''}
      ${detail.length ? `<div class="collection-detail">${detail.map(d => (d.href
        ? `<a href="${esc(d.href)}">${esc(d.text)}</a>` : `<span ${d.badge ? 'class="badge"' : ''}>${esc(d.text ?? d)}</span>`)).join('')}</div>` : ''}
      ${note ? `<p class="collection-note">${esc(note)}</p>` : ''}
      <div class="actions">
        <button class="button prominent" data-action="list-play" data-list="${list}" ${empty}>${icon('play')}<span>Play</span></button>
        <button class="button" data-action="list-shuffle" data-list="${list}" ${empty}>${icon('shuffle')}<span>Shuffle</span></button>
        ${love ? heartButton(love.kind, love.item, 'button circle') : ''}
        <button class="button circle" data-action="list-menu" data-list="${list}" title="More">${icon('ellipsis')}</button>
      </div>
    </div>
  </header>`;
}

/** "8 songs", "32 min" and the file format, when every song has the same one. */
function songDetails(songs) {
  const minutes = Math.round(songs.reduce((sum, s) => sum + (s.duration || 0), 0) / 60);
  const formats = new Set(songs.map(s => (s.suffix || '').toUpperCase()));
  const [only] = formats;
  return [format.songCount(songs.length),
    ...(minutes ? [minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr${minutes % 60 ? ` ${minutes % 60} min` : ''}`] : []),
    ...(formats.size === 1 && only ? [{ text: only, badge: true }] : [])];
}

function collectionPage(header, songs, list, { album = false, albumArtist, movable = false, footer = [], empty = '' }) {
  return `<div class="collection">
    ${header}
    <div class="collection-tracks">${songs.length || !empty ? trackListFor(songs, list, { album, albumArtist, movable }) : `<p class="collection-empty">${esc(empty)}</p>`}</div>
    ${footer.length ? `<div class="collection-footer">${footer.map(line => `<div>${esc(line)}</div>`).join('')}</div>` : ''}
    <div class="collection-more"></div>
  </div>`;
}

// The header's Play and Shuffle use the same registered list as the rows.
function trackListFor(songs, list, options) {
  const { source } = registeredSource(list);
  return trackList(songs, { ...options, source });
}

const sources = new Map();
function registeredSource(list) { return sources.get(list) || {}; }
function register(songs, source) {
  const list = registerList(songs, source);
  sources.set(list, { source });
  return list;
}

export function albumView(id) {
  return {
    title: 'Album',
    async render(root, isCurrent, { setTitle, setBackdrop }) {
      root.innerHTML = loading();
      let album;
      try { album = await app.session.getAlbum(id); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      setTitle(album.name);
      const songs = album.song;
      const source = { kind: 'album', id: album.id, title: album.name, coverArt: album.coverArt };
      const list = register(songs, source);
      setBackdrop(album.coverArt);
      const detail = [...(album.genre ? [{ text: album.genre, href: `#/genre/${encodeURIComponent(album.genre)}` }] : []),
        ...(album.year ? [String(album.year)] : []), ...songDetails(songs)];
      const header = collectionHeader({
        kind: 'Album', coverArt: album.coverArt, title: album.name, subtitle: album.artist,
        subtitleHref: album.artistId ? `#/artist/${encodeURIComponent(album.artistId)}` : null,
        detail, songs, list, love: { kind: 'album', item: album },
      });
      root.innerHTML = collectionPage(header, songs, list, { album: true, albumArtist: album.artist });
      markCurrentSong();
      // The rest can take its time: the album is already there to play.
      if (!album.artistId) return;
      const artist = await app.session.getArtist(album.artistId).catch(() => null);
      const others = (artist?.album || []).filter(a => a.id !== album.id).sort((a, b) => (b.year || 0) - (a.year || 0));
      if (!isCurrent() || !others.length) return;
      root.querySelector('.collection-more').innerHTML = shelf({ title: `More by ${artist.name}`,
        body: others.slice(0, 20).map(a => albumCard(a, { subtitle: a.year ? String(a.year) : '' })).join('') });
    },
  };
}

export function playlistView(id) {
  let playlist = null;
  const view = {
    title: 'Playlist',
    async render(root, isCurrent, { setTitle, setBackdrop, quiet = false }) {
      const scroll = quiet ? root.scrollTop : 0;
      if (!quiet) root.innerHTML = loading();
      try { playlist = await app.session.getPlaylist(id); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      setTitle(playlist.name);
      const songs = playlist.entry;
      const cover = playlist.coverArt || songs[0]?.coverArt;
      setBackdrop(cover);
      const list = register(songs, { kind: 'playlist', id: playlist.id, title: playlist.name, coverArt: cover });
      const header = collectionHeader({
        kind: 'Playlist', coverArt: playlist.coverArt, fallback: songs[0]?.coverArt, placeholder: 'list',
        title: playlist.name, subtitle: playlist.owner, detail: songs.length ? songDetails(songs) : [], note: playlist.comment, songs, list,
      });
      root.innerHTML = collectionPage(header, songs, list, { movable: view.canEdit(),
        empty: view.canEdit() ? 'Nothing here yet. Choose “Add to Playlist…” in the menu of any song or album.' : 'This playlist is empty.' });
      root.scrollTop = scroll;
      markCurrentSong();
    },
    canEdit: () => !!playlist && app.playlists.canEdit(playlist),
    /** For the page's ••• menu. */
    menuItems: redraw => (view.canEdit() ? [
      { label: 'Edit Name and Description…', run: async () => { if (await editPlaylist(playlist)) redraw(); } },
      { label: 'Delete Playlist…', run: async () => { if (await deletePlaylist(playlist)) location.replace('#/playlists'); } },
    ] : []),
    async removeSongs(indexes, redraw) {
      try { await app.playlists.removeSongs(id, playlist.entry, indexes); } catch (error) { toast(error.message); }
      redraw();
    },
    /** Moves a song to just before another position (or to the end). */
    async moveSong(from, before, redraw) {
      const songs = playlist.entry.slice();
      const [moving] = songs.splice(from, 1);
      const to = before == null ? songs.length : before > from ? before - 1 : before;
      if (to === from || !moving) return;
      songs.splice(to, 0, moving);
      try { await app.playlists.reorder(id, playlist.entry, songs); } catch (error) { toast(error.message); }
      redraw();
    },
  };
  return view;
}

export function mixView(id) {
  return {
    title: 'Mix',
    render(root, isCurrent, { setTitle, setBackdrop }) {
      const mix = app.mixes.find(id);
      if (!mix) {
        root.innerHTML = app.mixes.state === 'loaded' || app.mixes.state === 'failed'
          ? unavailable({ title: 'Mix Not Available', symbol: 'sparkles', message: 'Mixes are made fresh each day. This one has been replaced.' })
          : loading();
        return;
      }
      setTitle(mix.title);
      const source = { kind: 'mix', id: mix.id, title: mix.title, coverArt: mix.songs[0]?.coverArt };
      const list = register(mix.songs, source);
      const header = collectionHeader({
        kind: mix.isDaily ? 'Daily Mix' : 'Mix', coverArt: mix.songs[0]?.coverArt, mix,
        title: mix.title, subtitle: mix.subtitle, detail: songDetails(mix.songs), songs: mix.songs, list,
      });
      setBackdrop(mix.songs[0]?.coverArt);
      root.innerHTML = collectionPage(header, mix.songs, list,
        { footer: [mix.kind === 'artistRadio' ? 'Made from your library.' : 'Made fresh every day from your library.'] });
      markCurrentSong();
    },
    redrawMixes(root, setTitle, setBackdrop) { if (!root.querySelector('.collection')) this.render(root, () => true, { setTitle, setBackdrop }); },
  };
}

// ── Artist ────────────────────────────────────────────────

export function artistView(id) {
  let artist = null;
  return {
    title: 'Artist',
    async render(root, isCurrent, { setTitle, setBackdrop }) {
      root.innerHTML = loading();
      try { artist = await app.session.getArtist(id); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      setTitle(artist.name);
      const cover = artist.coverArt || `ar-${artist.id}`;
      setBackdrop(cover);
      const albums = (artist.album || []).slice().sort((a, b) => (b.year || 0) - (a.year || 0));
      const isShort = a => (a.releaseTypes || []).some(t => /^(single|ep)$/i.test(t));
      const group = (title, list) => (list.length ? `<h2 class="section-title">${title}</h2>
        <div class="grid">${list.map(a => albumCard(a, { subtitle: a.year ? String(a.year) : '' })).join('')}</div>` : '');
      root.innerHTML = `<div class="artist-page">
        <header class="artist-header">
          ${artwork(cover, { size: 400, cls: 'avatar large', placeholder: 'mic' })}
          <div>
            <h1>${esc(artist.name)}</h1>
            <div class="sub">${esc(format.albumCount(artist.albumCount ?? albums.length))}</div>
            <div class="actions">
              <button class="button prominent" data-action="artist-shuffle" ${albums.length ? '' : 'disabled'}>${icon('shuffle')}<span>Shuffle</span></button>
              <button class="button" data-action="artist-radio" title="This artist and others in the same genres">${icon('radio')}<span>Artist Radio</span></button>
              ${heartButton('artist', artist, 'button circle')}
            </div>
          </div>
        </header>
        <div data-slot="about"></div>
        <div data-slot="top"></div>
        ${group('Albums', albums.filter(a => !isShort(a)))}
        ${group('Singles and EPs', albums.filter(isShort))}
        <div data-slot="similar"></div>
      </div>`;
      const slot = name => root.querySelector(`[data-slot="${name}"]`);
      app.session.getTopSongs(artist.name, 10).then(songs => {
        if (!isCurrent() || !songs.length) return;
        slot('top').innerHTML = `<h2 class="section-title">Top Songs</h2><div class="artist-top">${trackList(songs)}</div>`;
        markCurrentSong();
      });
      app.session.getArtistInfo(id).then(info => {
        if (!isCurrent()) return;
        // Biographies come with links in them: keep only the words.
        const words = new DOMParser().parseFromString(info.biography || '', 'text/html').body.textContent
          .replace(/\s*Read more on Last\.fm.*$/is, '').trim();
        if (words) {
          slot('about').innerHTML = `<div class="biography"><p>${esc(words)}</p><button class="link-button" data-action="biography">More</button></div>`;
          const p = slot('about').querySelector('p');
          if (p.scrollHeight <= p.clientHeight + 2) p.nextElementSibling.remove();
        }
        const similar = (info.similarArtist || []).filter(a => a.id && a.id !== '-1');
        if (similar.length) slot('similar').innerHTML = shelf({ title: 'Similar Artists', body: similar.map(artistCard).join('') });
      });
    },
    async shuffle(button) {
      if (!artist) return;
      button.disabled = true;
      const all = await Promise.all((artist.album || []).map(a => app.session.getAlbum(a.id).then(d => d.song).catch(() => [])));
      button.disabled = false;
      app.player.play(all.flat(), { shuffle: true });
    },
    async radio(button) {
      if (!artist) return;
      button.disabled = true;
      button.classList.add('busy');
      try {
        const radio = await app.mixes.artistRadio(artist.name);
        if (radio?.songs.length) {
          app.player.play(radio.songs, { source: { kind: 'mix', id: radio.id, title: radio.title, coverArt: radio.songs[0].coverArt } });
        } else {
          toast(`There isn't enough music by ${artist.name} and similar artists for a radio station yet.`);
        }
      } catch (error) {
        toast(error.message);
      } finally {
        button.disabled = false;
        button.classList.remove('busy');
      }
    },
  };
}

// ── Search ────────────────────────────────────────────────

export function searchView(query) {
  return {
    title: 'Search',
    async render(root, isCurrent) {
      // Phones have no sidebar in sight, so the page has its own search field.
      if (!root.querySelector('.search-page')) {
        root.innerHTML = `<label class="page-search">${icon('search')}<input type="search" data-search placeholder="Artists, Albums, Songs" aria-label="Search" autocomplete="off" spellcheck="false" value="${esc(query)}"></label>
          <div class="search-page"></div>`;
      }
      root = root.querySelector('.search-page');
      if (!query) {
        root.innerHTML = unavailable({ title: 'Search Your Library', symbol: 'search', message: 'Find artists, albums and songs.' });
        return;
      }
      if (!root.querySelector('.search-results')) root.innerHTML = loading();
      let result;
      try { result = await app.session.search(query); } catch (error) { if (isCurrent()) root.innerHTML = failed(error); return; }
      if (!isCurrent()) return;
      const { artists, albums, songs } = result;
      if (!artists.length && !albums.length && !songs.length) {
        root.innerHTML = unavailable({ title: 'No Results', symbol: 'search', message: `Nothing in your library matches “${query}”.` });
        return;
      }
      root.innerHTML = `<div class="search-results">
        ${artists.length ? shelf({ title: 'Artists', body: artists.map(artistCard).join('') }) : ''}
        ${albums.length ? shelf({ title: 'Albums', body: albums.map(a => albumCard(a)).join('') }) : ''}
        ${songs.length ? `<section class="search-songs"><h2 class="section-title">Songs</h2>${trackList(songs)}</section>` : ''}
      </div>`;
      markCurrentSong();
    },
  };
}
