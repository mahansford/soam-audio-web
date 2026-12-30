// SPDX-License-Identifier: AGPL-3.0-or-later
// SoAm Audio for the web: sign-in, the library window (sidebar, pages, floating player),
// the Up Next / Lyrics panel, full-window Now Playing, and every click and key.

import { AuthMethods, config, normaliseServerURL, Session } from './api.js';
import { showBackdrop } from './backdrop.js';
import { christmasAvailable, christmasIsOn, santaHat, setChristmas, startChristmas, applyChristmas } from './festive.js';
import { icon, icons } from './icons.js';
import { MixService } from './mixes.js';
import { Player } from './player.js';
import { addToPlaylist, newPlaylist, Playlists } from './playlists.js';
import {
  app, closeMenu, esc, Favourites, format, getList, heartButton, markCurrentSong, menuFrom, menuIsOpen, sheet, showMenu, toast,
  artwork,
} from './ui.js';
import {
  albumsView, albumView, artistsView, artistView, favouritesView, genresView, homeView, mixesView, mixView, playlistsView,
  playlistView, searchView, songsView,
} from './views.js';

const root = document.getElementById('app');

const SECTIONS = [
  { id: 'home', title: 'Home', icon: 'home' },
  { id: 'mixes', title: 'Made for You', icon: 'sparkles' },
  { group: 'Library' },
  { id: 'recent', title: 'Recently Added', icon: 'clock' },
  { id: 'albums', title: 'Albums', icon: 'stack' },
  { id: 'artists', title: 'Artists', icon: 'mic' },
  { id: 'songs', title: 'Songs', icon: 'note' },
  { id: 'genres', title: 'Genres', icon: 'tag' },
  { id: 'favourites', title: 'Favourites', icon: 'heart' },
  { group: 'Playlists' },
  { id: 'playlists', title: 'All Playlists', icon: 'list' },
];

/** Along the bottom on phones, where the sidebar is out of sight. */
const TABS = [
  { id: 'home', title: 'Home', icon: 'home' },
  { id: 'albums', title: 'Albums', icon: 'stack' },
  { id: 'playlists', title: 'Playlists', icon: 'list' },
  { id: 'search', title: 'Search', icon: 'search' },
];

// ── Sign in ───────────────────────────────────────────────

/** "audio.soam.uk" or "https://audio.soam.uk" -> a link and its host; null if it isn't a web address. */
function webLink(text) {
  const value = (text || '').trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`);
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch { return null; }
}
const website = webLink(config.websiteUrl);
const testflight = webLink(config.testflightUrl);
const sourceCode = webLink(config.sourceUrl)?.href || '/LICENSE';

/** "SoAm Audio", with the SoAm logo for the first word. Screen readers read it as one name. */
const brandName = '<span class="brand-name" role="img" aria-label="SoAm Audio"><img src="/assets/img/soam-logo.png" alt="" width="600" height="144">Audio</span>';

function showSignIn(error = '') {
  document.title = 'SoAm Audio';
  const proxied = config.proxied;
  const serverName = config.serverName;
  root.innerHTML = `<div class="sign-in">
    <div class="sign-in-appearance">${appearanceButtons()}</div>
    <div class="sign-in-intro">
      <div class="sign-in-logo"><img class="sign-in-icon" src="/assets/img/icon-512.png" alt="" width="96" height="96">${santaHat}</div>
      <h1>${brandName}</h1>
      <p>Your own music library in your browser, streamed from Navidrome or any Subsonic-compatible server.</p>
      ${proxied && serverName ? `<div class="server-chip">${icon('server')}<span>${esc(serverName)}</span></div>` : ''}
    </div>
    <form class="group-box sign-in-form" novalidate>
      <h2>${proxied ? 'Sign In' : 'Connect Your Server'}</h2>
      <div class="form-rows">
        ${proxied ? '' : `<label class="form-row"><span>Server Address</span>
          <input name="server" type="url" placeholder="music.example.com" autocomplete="url" autocapitalize="off" spellcheck="false" required></label>`}
        <label class="form-row"><span>Sign In With</span>
          <select name="method">${Object.entries(AuthMethods).map(([value, m]) => `<option value="${value}">${esc(m.title)}</option>`).join('')}</select></label>
        <label class="form-row" data-field="username"><span>Username</span>
          <input name="username" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
        <label class="form-row"><span data-label="secret">Password</span>
          <input name="secret" type="password" autocomplete="current-password" required></label>
      </div>
      <p class="footnote" data-explain></p>
      <label class="checkbox"><input type="checkbox" name="remember" checked><span>Keep me signed in on this browser</span></label>
      <p class="form-error" role="alert">${error ? `${icon('warning')}<span>${esc(error)}</span>` : ''}</p>
      <div class="form-actions"><button class="button prominent" type="submit">${proxied ? 'Sign In' : 'Connect'}</button></div>
    </form>
    ${aboutCard()}
    <p class="legal">Free software under the <a href="${esc(sourceCode)}" target="_blank" rel="noopener">GNU AGPL v3</a>${config.version ? ` · ${esc(config.version)}` : ''}</p>
  </div>`;

  const form = root.querySelector('form');
  const explanations = {
    token: 'Recommended. Your password stays in this browser; each request carries a one-time token made from it.',
    apiKey: 'For Navidrome 0.65 or later. Create a key in Navidrome under your user menu → Players & API keys.',
    password: "For servers that can't check tokens, such as LDAP sign-in. Your password is sent hex-encoded with each request, which isn't encryption, so use https.",
  };
  const methodChanged = () => {
    const method = form.method.value;
    form.querySelector('[data-field="username"]').hidden = !AuthMethods[method].needsUsername;
    form.querySelector('[data-label="secret"]').textContent = method === 'apiKey' ? 'API Key' : 'Password';
    form.secret.autocomplete = method === 'apiKey' ? 'off' : 'current-password';
    form.querySelector('[data-explain]').textContent = explanations[method];
  };
  form.method.addEventListener('change', methodChanged);
  methodChanged();
  (proxied ? form.username : form.server).focus();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const method = form.method.value;
    const base = proxied ? '' : normaliseServerURL(form.server.value);
    const username = form.username.value.trim();
    const secret = form.secret.value;
    const errorBox = form.querySelector('.form-error');
    const showError = message => { errorBox.innerHTML = `${icon('warning')}<span>${esc(message)}</span>`; };
    if (!proxied && !base) return showError('Enter your server’s address.');
    if (AuthMethods[method].needsUsername && !username) return showError('Enter your username.');
    if (!secret) return showError(method === 'apiKey' ? 'Enter your API key.' : 'Enter your password.');
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    button.innerHTML = '<span class="spinner small light"></span>';
    errorBox.innerHTML = '';
    const session = Session.fromCredentials({ base, method, username, secret });
    try {
      await session.ping();
      session.save(form.remember.checked);
      start(session);
    } catch (error) {
      showError(error.message);
      button.disabled = false;
      button.textContent = proxied ? 'Sign In' : 'Connect';
    }
  });
}

/** Bottom right of the sign-in page: the SoAm Audio apps and website. */
function aboutCard() {
  if (!website && !testflight) return '';
  return `<aside class="about-card">
    <img src="/assets/img/icon-512.png" alt="" width="40" height="40">
    <div class="about-text">
      <div class="about-title">${brandName}</div>
      <div class="about-sub">Also on iPhone, iPad, CarPlay and Apple TV</div>
      <div class="about-links">
        ${website ? `<a href="${esc(website.href)}" target="_blank" rel="noopener">${esc(website.host)}</a>` : ''}
        ${testflight ? `<a class="about-beta" href="${esc(testflight.href)}" target="_blank" rel="noopener">Join the TestFlight Beta</a>` : ''}
      </div>
    </div>
  </aside>`;
}

// ── Appearance ────────────────────────────────────────────

const THEMES = [['auto', 'auto', 'Automatic'], ['light', 'sun', 'Light'], ['dark', 'moon', 'Dark']];
const currentTheme = () => document.documentElement.dataset.theme || 'auto';

function appearanceButtons() {
  const current = currentTheme();
  return `<div class="appearance" role="group" aria-label="Appearance">${THEMES.map(([value, symbol, label]) =>
    `<button data-action="theme" data-theme="${value}" title="${label}${value === 'auto' ? ' (match the system)' : ''}"
      aria-label="${label}" aria-pressed="${value === current}">${icon(symbol)}</button>`).join('')}</div>`;
}

function setTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('soam.theme', theme);
  } else {
    delete document.documentElement.dataset.theme;
    localStorage.removeItem('soam.theme');
  }
  document.querySelectorAll('.appearance button').forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === currentTheme()));
  updateThemeColor();
}

/** The browser's own bars (on phones) follow the chosen appearance too. */
function updateThemeColor() {
  const dark = currentTheme() === 'dark' || (currentTheme() === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
    meta.content = dark ? '#1c1c1e' : '#f6f5f8';
    meta.removeAttribute('media');
  });
}
updateThemeColor();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateThemeColor);

/** Starts the page afresh, so nothing from the last session is left running. */
function signOut(message) {
  app.player?.stop();
  Session.forget();
  if (message) sessionStorage.setItem('soam.signInError', message);
  location.hash = '';
  location.reload();
}

// ── The library window ────────────────────────────────────

const ui = {
  panel: localStorage.getItem('soam.panel') || null,    // 'upNext' | 'lyrics' | null
  nowPlaying: false,
  npSide: localStorage.getItem('soam.np.side') || 'lyrics',
  npShowsSide: localStorage.getItem('soam.np.showsSide') !== 'false',
  view: null,
  routeToken: 0,
  sleepTimer: null,
};

function start(session) {
  app.session = session;
  app.favourites = new Favourites(session);
  app.player = new Player(session);
  app.mixes = new MixService(session);
  app.playlists = new Playlists(session);
  document.title = 'SoAm Audio';
  buildShell();
  app.player.addEventListener('change', event => playerChanged(event.detail));
  app.mixes.addEventListener('change', redrawMixes);
  app.playlists.addEventListener('change', updateSidebarPlaylists);
  window.addEventListener('hashchange', route);
  route();
  app.mixes.loadIfNeeded();
  app.playlists.refresh();
  // Left open overnight: make the new day's mixes.
  const newDay = () => { if (document.hidden) return; applyChristmas(); app.mixes.loadIfNeeded(); };
  document.addEventListener('visibilitychange', newDay);
  setInterval(newDay, 10 * 60_000);
  // Check the saved sign-in still works; if the password changed, ask again.
  session.ping().catch(error => { if ([40, 41, 44].includes(error.code)) signOut(error.message); });
}

function buildShell() {
  root.innerHTML = `<div class="window">
    <aside class="sidebar">
      <div class="sidebar-search">${icon('search')}<input id="search" type="search" placeholder="Artists, Albums, Songs" aria-label="Search" autocomplete="off" spellcheck="false"></div>
      <nav class="sidebar-list">${SECTIONS.map(s => s.group
        ? `<div class="sidebar-group">${esc(s.group)}${s.group === 'Playlists' ? `<button data-action="new-playlist" title="New Playlist">${icon('plus')}</button>` : ''}</div>`
        : `<a class="sidebar-item" href="#/${s.id}" data-section="${s.id}">${icon(s.icon)}<span>${esc(s.title)}</span></a>`).join('')}
        <div class="sidebar-playlists"></div>
      </nav>
      <div class="sidebar-footer">
        ${appearanceButtons()}
        <button class="sidebar-server" data-action="server-menu" title="${esc(app.session.username ? `Signed in as ${app.session.username}` : 'Signed in')}">${icon('server')}<span>${esc(app.session.displayName)}</span></button>
      </div>
    </aside>
    <main class="detail">
      <div class="backdrop" aria-hidden="true"></div>
      <header class="toolbar">
        <button class="tool sidebar-toggle" data-action="toggle-sidebar" title="Show Sidebar">${icon('menu')}</button>
        <div class="nav-buttons">
          <button class="tool" data-action="back" title="Back">${icon('chevronLeft')}</button>
          <button class="tool" data-action="forward" title="Forward">${icon('chevronRight')}</button>
        </div>
        <h1 class="toolbar-title"></h1>
        <div class="toolbar-items"></div>
        <div class="fairy-lights" aria-hidden="true"></div>
      </header>
      <div class="page" id="page" tabindex="-1"></div>
      <div class="player-bar">${playerBarHTML()}</div>
      <nav class="tab-bar" aria-label="Sections">${TABS.map(t =>
        `<a href="#/${t.id}" data-tab="${t.id}">${icon(t.icon)}<span>${esc(t.title)}</span></a>`).join('')}
        <button data-action="toggle-sidebar">${icon('menu')}<span>More</span></button></nav>
    </main>
    <aside class="inspector" aria-label="Side panel"></aside>
  </div>
  <div class="now-playing" aria-hidden="true"></div>`;

  const search = document.getElementById('search');
  search.addEventListener('input', () => searchSoon(search.value, `#/${lastSection}`));
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape') { search.value = ''; search.dispatchEvent(new Event('input')); search.blur(); }
  });
  page().addEventListener('scroll', pageScrolled, { passive: true });
  updatePlayerBar();
  renderInspector();
}

let searchDelay;
/** Searches after a pause in typing. One search is one step back, not one for every pause. */
function searchSoon(text, whenEmpty) {
  clearTimeout(searchDelay);
  searchDelay = setTimeout(() => {
    const query = text.trim();
    const isSearching = /^#\/search(\/|$)/.test(location.hash);
    const hash = query ? `#/search/${encodeURIComponent(query)}` : whenEmpty;
    if (location.hash === hash || (!query && !isSearching)) return;
    if (query && isSearching) location.replace(hash); else location.hash = hash;
  }, 250);
}

/** The colours move with the page, and the title joins the toolbar once it's out of sight. */
function pageScrolled() {
  const el = page();
  const detail = el.parentElement;
  detail.classList.toggle('scrolled', el.scrollTop > 4);
  detail.querySelector('.backdrop').style.transform = `translateY(${-Math.max(0, el.scrollTop)}px)`;
  const heading = el.querySelector('.collection-text h1, .artist-header h1');
  detail.classList.toggle('title-in-page', !!heading && heading.getBoundingClientRect().bottom > el.getBoundingClientRect().top + 4);
}

function setBackdrop(coverArt) {
  const detail = document.querySelector('.detail');
  detail.classList.toggle('with-wash', !!coverArt);
  showBackdrop(detail.querySelector('.backdrop'), coverArt ? app.session.coverURL(coverArt, 300) : '');
}

const redrawMixes = () => { ui.view?.redrawMixes?.(page(), setTitle, setBackdrop); pageScrolled(); };

function updateSidebarPlaylists() {
  document.querySelector('.sidebar-playlists').innerHTML = app.playlists.list.map(p =>
    `<a class="sidebar-item" href="#/playlist/${encodeURIComponent(p.id)}" data-playlist="${esc(p.id)}" title="${esc(p.name)}">${icon('note')}<span>${esc(p.name)}</span></a>`).join('');
  markSidebar();
}

const page = () => document.getElementById('page');

// ── Routing ───────────────────────────────────────────────

let lastSection = sessionStorage.getItem('soam.section') || 'home';

function viewFor(hash) {
  const [name, ...rest] = hash.replace(/^#\/?/, '').split('/');
  let arg = rest.join('/');
  try { arg = decodeURIComponent(arg); } catch { /* a stray % in the address: use it as it is */ }
  switch (name) {
    case '': case 'home': return { section: 'home', view: homeView() };
    case 'mixes': return { section: 'mixes', view: mixesView() };
    case 'recent': return { section: 'recent', view: albumsView({ title: 'Recently Added', fixedSort: 'newest' }) };
    case 'albums': return { section: 'albums', view: albumsView({ title: 'Albums' }) };
    case 'artists': return { section: 'artists', view: artistsView() };
    case 'songs': return { section: 'songs', view: songsView() };
    case 'genres': return { section: 'genres', view: genresView() };
    case 'genre': return { view: albumsView({ title: arg, genre: arg }) };
    case 'favourites': return { section: 'favourites', view: favouritesView() };
    case 'playlists': return { section: 'playlists', view: playlistsView() };
    case 'album': return { view: albumView(arg) };
    case 'artist': return { view: artistView(arg) };
    case 'playlist': return { view: playlistView(arg) };
    case 'mix': return { view: mixView(arg) };
    case 'search': return { view: searchView(arg), search: arg };
    default: return { section: 'home', view: homeView() };
  }
}

function route() {
  closeMenu();
  document.querySelector('.window')?.classList.remove('show-sidebar');
  if (ui.nowPlaying) setNowPlaying(false);
  const { section, view, search } = viewFor(location.hash);
  ui.view?.leave?.();
  ui.view = view;
  const token = ++ui.routeToken;
  if (section) { lastSection = section; sessionStorage.setItem('soam.section', section); }
  markSidebar();
  const searchField = document.getElementById('search');
  if (search == null && searchField.value && document.activeElement !== searchField) searchField.value = '';
  if (search != null && document.activeElement !== searchField) searchField.value = search;
  setTitle(view.title);
  document.querySelector('.toolbar-items').innerHTML = view.toolbar || '';
  const el = page();
  el.scrollTop = 0;
  setBackdrop(null);
  pageScrolled();
  renderView(token);
}

function markSidebar() {
  const [name, id] = location.hash.replace(/^#\/?/, '').split('/');
  const playlist = name === 'playlist' ? app.playlists.list.find(p => encodeURIComponent(p.id) === id) : null;
  const section = name === 'search' || playlist ? null : lastSection;
  document.querySelectorAll('.sidebar-item').forEach(a => a.classList.toggle('selected',
    a.dataset.playlist ? a.dataset.playlist === playlist?.id : a.dataset.section === section));
  document.querySelectorAll('.tab-bar a').forEach(a => a.classList.toggle('selected',
    a.dataset.tab === (name === 'search' ? 'search' : name === 'playlist' ? 'playlists' : lastSection)));
}

function renderView(token = ui.routeToken, options = {}) {
  const isCurrent = () => token === ui.routeToken;
  const drawn = ui.view.render(page(), isCurrent, {
    setTitle: title => isCurrent() && setTitle(title), setBackdrop: cover => isCurrent() && setBackdrop(cover), ...options });
  return Promise.resolve(drawn).then(() => { if (isCurrent()) pageScrolled(); });
}

/** Draws the page again where it is, after changing what's on it. */
const redrawPage = (token = ui.routeToken) => () => { if (token === ui.routeToken) renderView(token, { quiet: true }); };

function setTitle(title) {
  document.querySelector('.toolbar-title').textContent = title;
  requestAnimationFrame(pageScrolled);
  document.title = `${title} – SoAm Audio`;
}

// ── Player bar ────────────────────────────────────────────

function playerBarHTML() {
  return `<div class="pb-now">
      <button class="pb-art" data-action="show-now-playing" title="Show Now Playing">
        <div class="pb-art-slot"></div><span class="pb-expand">${icon('expand')}</span></button>
      <div class="pb-titles"><div class="pb-title"></div><div class="pb-sub"></div></div>
      <div class="pb-heart"></div>
    </div>
    <div class="pb-center">${transportHTML()}${scrubberHTML()}</div>
    <div class="pb-trailing">
      <span class="pb-status"></span>
      <div class="volume">${icon('volume')}<input type="range" class="volume-slider" min="0" max="1" step="0.01" aria-label="Volume"></div>
      <button class="tool" data-action="panel" data-panel="lyrics" title="Lyrics">${icon('quote')}</button>
      <button class="tool" data-action="panel" data-panel="upNext" title="Up Next">${icon('upNext')}</button>
    </div>`;
}

const transportHTML = (large = false) => `<div class="transport ${large ? 'large' : ''}">
  <button class="tool" data-action="shuffle" data-t="shuffle" title="Shuffle">${icon('shuffle')}</button>
  <button class="tool" data-action="previous" data-t="previous" title="Previous">${icon('back')}</button>
  <button class="tool play" data-action="toggle-play" data-t="play" title="Play">${icon('play')}</button>
  <button class="tool" data-action="next" data-t="next" title="Next">${icon('forward')}</button>
  <button class="tool" data-action="repeat" data-t="repeat" title="Repeat: Off">${icon('repeat')}</button>
</div>`;

const scrubberHTML = () => `<div class="scrubber">
  <span class="time elapsed">0:00</span>
  <input type="range" class="seek" min="0" max="1" step="any" value="0" aria-label="Position">
  <span class="time total">0:00</span>
</div>`;

let scrubbing = null;  // the slider being dragged (Safari doesn't focus it, so focus can't tell)

function updatePlayerBar() {
  const p = app.player;
  const song = p.current;
  const bar = document.querySelector('.player-bar');
  if (!bar) return;
  bar.classList.toggle('empty', !song);
  const slot = bar.querySelector('.pb-art-slot');
  if (slot.dataset.cover !== (song?.coverArt || '')) {
    slot.dataset.cover = song?.coverArt || '';
    slot.innerHTML = artwork(song?.coverArt, { size: 120, cls: 'thumb' });
  }
  bar.querySelector('.pb-art').disabled = !song;
  bar.querySelector('.pb-title').textContent = song ? song.title : 'Not Playing';
  bar.querySelector('.pb-sub').textContent = song ? [song.artist, song.album].filter(Boolean).join(' — ') : '';
  bar.querySelector('.pb-heart').innerHTML = song ? heartButton('song', song, 'tool') : '';
  const status = bar.querySelector('.pb-status');
  status.innerHTML = p.isBuffering && song ? '<span class="spinner small"></span>'
    : p.error ? `<span class="warn" title="${esc(p.error)}">${icon('warning')}</span>` : '';
  const volume = bar.querySelector('.volume-slider');
  volume.value = p.audio.volume;
  volume.style.setProperty('--fill', `${p.audio.volume * 100}%`);
  bar.querySelector('.volume .icon').innerHTML = icons[p.audio.volume === 0 || p.audio.muted ? 'volumeOff' : 'volume'];
  bar.querySelectorAll('[data-action="panel"]').forEach(b => {
    const on = ui.panel === b.dataset.panel;
    b.classList.toggle('on', on);
    b.title = `${on ? 'Hide' : 'Show'} ${b.dataset.panel === 'lyrics' ? 'Lyrics' : 'Up Next'}`;
  });
  bar.querySelector('[data-panel="lyrics"]').disabled = !song;
  document.querySelectorAll('.transport').forEach(updateTransport);
  updateTime();
}

function updateTransport(t) {
  const p = app.player;
  const has = p.hasQueue;
  const play = t.querySelector('[data-t="play"]');
  play.innerHTML = icon(p.isPlaying ? 'pause' : 'play');
  play.title = p.isPlaying ? 'Pause' : 'Play';
  play.disabled = !has;
  t.querySelector('[data-t="previous"]').disabled = !has;
  t.querySelector('[data-t="next"]').disabled = !has;
  const shuffle = t.querySelector('[data-t="shuffle"]');
  shuffle.classList.toggle('on', p.isShuffled);
  shuffle.title = p.isShuffled ? 'Shuffle On' : 'Shuffle Off';
  const repeat = t.querySelector('[data-t="repeat"]');
  repeat.classList.toggle('on', p.repeatMode !== 'off');
  repeat.innerHTML = icon(p.repeatMode === 'one' ? 'repeatOne' : 'repeat');
  repeat.title = `Repeat: ${p.repeatMode[0].toUpperCase()}${p.repeatMode.slice(1)}`;
}

function updateTime() {
  const p = app.player;
  const duration = p.duration;
  document.querySelectorAll('.scrubber').forEach(s => {
    const seek = s.querySelector('.seek');
    seek.max = Math.max(duration, 1);
    seek.disabled = !p.hasQueue;
    if (seek !== scrubbing) {
      seek.value = p.currentTime;
      s.querySelector('.elapsed').textContent = format.playbackTime(p.currentTime);
    }
    s.querySelector('.total').textContent = format.playbackTime(duration);
    seek.style.setProperty('--fill', `${duration ? (Number(seek.value) / duration) * 100 : 0}%`);
  });
  if (ui.lyrics?.synced) highlightLyric();
}

function playerChanged(what) {
  if (what === 'time') return updateTime();
  if (what === 'recents') return;
  if (what === 'slept') { ui.sleepTimer = null; return updateNowPlayingExtras(); }
  updatePlayerBar();
  markCurrentSong();
  if (what === 'song' || what === 'queue') {
    renderInspector();
    if (ui.nowPlaying) renderNowPlaying();
  }
  if (what === 'state' && ui.nowPlaying) {
    document.querySelector('.np-cover')?.classList.toggle('paused', !app.player.isPlaying);
    updateNowPlayingExtras();
  }
  if (what === 'state') document.querySelectorAll('.queue-row.current-song .eq').forEach(el => el.classList.toggle('animating', app.player.isPlaying));
}

// ── Up Next and Lyrics ────────────────────────────────────

function setPanel(panel) {
  ui.panel = ui.panel === panel ? null : panel;
  if (ui.panel) localStorage.setItem('soam.panel', ui.panel); else localStorage.removeItem('soam.panel');
  renderInspector();
  updatePlayerBar();
}

function renderInspector() {
  const inspector = document.querySelector('.inspector');
  if (!inspector) return;
  document.querySelector('.window').classList.toggle('with-inspector', !!ui.panel);
  if (!ui.panel) { inspector.innerHTML = ''; return; }
  if (ui.panel === 'upNext') inspector.innerHTML = `<div class="panel-title">Up Next</div>${queueHTML()}`;
  else renderLyrics(inspector, false);
}

function queueHTML() {
  const p = app.player;
  if (!p.hasQueue) {
    return `<div class="state compact"><div class="state-icon">${icon('list')}</div><h3>Nothing Playing</h3><p>Songs you play show up here.</p></div>`;
  }
  const row = (it, current = false) => `<div class="queue-row ${current ? 'current-song' : ''}" data-item="${it.id}" data-song="${esc(it.song.id)}"
      ${current ? '' : 'draggable="true" tabindex="0"'} title="${current ? '' : 'Double-click to play'}">
    <div class="queue-art">${artwork(it.song.coverArt, { size: 80, cls: 'thumb' })}${current ? `<span class="eq ${p.isPlaying ? 'animating' : ''}">${icon('waveform')}</span>` : ''}</div>
    <div class="text"><div class="title">${esc(it.song.title)}</div><div class="sub">${esc(it.song.artist || '')}</div></div>
    ${it.auto ? `<span class="auto" title="Added by Keep Playing">${icon('infinity')}</span>` : ''}
    <span class="time">${format.trackDuration(it.song.duration)}</span>
    ${current ? '' : `<button class="queue-remove" data-action="queue-remove" title="Remove from Up Next">${icon('close')}</button>`}
  </div>`;
  const upNext = p.upNext;
  return `<div class="queue">
    <div class="queue-section">${esc(p.source ? `Playing from ${p.source.title}` : 'Now Playing')}</div>
    ${row(p.currentItem, true)}
    <div class="queue-section with-tools"><span>Up Next</span>
      <span class="queue-tools">
        ${p.isShuffled ? `<span class="hint" title="Shuffle is on">${icon('shuffle')}</span>` : ''}
        ${p.repeatMode !== 'off' ? `<span class="hint" title="Repeat is on">${icon(p.repeatMode === 'one' ? 'repeatOne' : 'repeat')}</span>` : ''}
        <button class="toggle ${p.keepPlaying ? 'on' : ''}" data-action="keep-playing" aria-pressed="${p.keepPlaying}"
          title="Keep Playing: when the queue ends, play more music like it">${icon('infinity')}</button>
        ${upNext.length ? '<button class="link-button" data-action="queue-clear">Clear</button>' : ''}
      </span></div>
    <div class="queue-list">${upNext.length ? upNext.map(it => row(it)).join('') : '<p class="queue-empty">Nothing up next.</p>'}</div>
  </div>`;
}

async function renderLyrics(container, stage) {
  const song = app.player.current;
  const title = stage ? '' : '<div class="panel-title">Lyrics</div>';
  if (!song) {
    container.innerHTML = `${title}<div class="state compact"><div class="state-icon">${icon('quote')}</div><h3>No Lyrics</h3><p>Play a song to see its lyrics.</p></div>`;
    ui.lyrics = null;
    return;
  }
  if (ui.lyrics?.songID !== song.id) {
    container.innerHTML = `${title}<div class="state compact"><div class="spinner small"></div></div>`;
    const songID = song.id;
    const lyrics = await app.session.getLyrics(song);
    if (app.player.current?.id !== songID || !container.isConnected) return;
    if (!stage && ui.panel !== 'lyrics') return;  // switched to Up Next meanwhile
    ui.lyrics = { songID, ...(lyrics || { lines: null }) };
  }
  const l = ui.lyrics;
  if (!l.lines) {
    container.innerHTML = `${title}<div class="state compact"><div class="state-icon">${icon('quote')}</div><h3>No Lyrics</h3><p>Your server doesn't have lyrics for this song.</p></div>`;
    return;
  }
  container.innerHTML = `${title}<div class="lyrics ${stage ? 'stage' : ''} ${l.synced ? 'synced' : ''}">
    ${l.lines.map((line, i) => `<p class="lyric" data-index="${i}" ${l.synced ? `data-action="lyric-seek" data-time="${line.start}"` : ''}>${esc(line.text) || '&nbsp;'}</p>`).join('')}
    <div class="lyrics-end"></div></div>`;
  ui.lastLyric = -1;
  if (l.synced) highlightLyric(true);
}

function highlightLyric(force = false) {
  const lines = ui.lyrics?.lines;
  if (!lines) return;
  const t = app.player.currentTime + 0.25;
  let index = -1;
  for (let i = 0; i < lines.length; i++) { if (lines[i].start <= t) index = i; else break; }
  if (index === ui.lastLyric && !force) return;
  ui.lastLyric = index;
  document.querySelectorAll('.lyrics.synced').forEach(box => {
    box.querySelectorAll('.lyric').forEach((p, i) => {
      p.classList.toggle('active', i === index);
      p.classList.toggle('past', i < index);
    });
    const active = box.querySelector('.lyric.active');
    if (active && !box.matches(':hover')) {
      const scroller = box.closest('.inspector, .np-side') || box;
      const top = active.offsetTop - scroller.clientHeight * 0.35;
      scroller.scrollTo({ top, behavior: force ? 'auto' : 'smooth' });
    }
  });
}

// ── Now Playing ───────────────────────────────────────────

function setNowPlaying(on) {
  if (on && !app.player.hasQueue) return;
  ui.nowPlaying = on;
  const np = document.querySelector('.now-playing');
  np.classList.toggle('shown', on);
  np.setAttribute('aria-hidden', !on);
  document.querySelector('.window').inert = on;
  if (on) { renderNowPlaying(); np.querySelector('[data-action="hide-now-playing"]')?.focus(); }
  else setTimeout(() => { if (!ui.nowPlaying) np.innerHTML = ''; }, 400);
}

function renderNowPlaying() {
  const np = document.querySelector('.now-playing');
  const p = app.player;
  const song = p.current;
  if (!song) return setNowPlaying(false);
  const side = ui.npShowsSide ? ui.npSide : null;
  const format_ = [song.suffix?.toUpperCase(), song.bitRate ? `${song.bitRate} kbps` : null].filter(Boolean).join(' · ');
  // The backdrop stays put between songs, so its colours can fade from one to the next.
  if (!np.querySelector('.np-backdrop')) np.innerHTML = '<div class="np-backdrop"></div><div class="np-content"></div>';
  showBackdrop(np.querySelector('.np-backdrop'), song.coverArt ? app.session.coverURL(song.coverArt, 300) : '');
  np.querySelector('.np-content').innerHTML = `<div class="np-top">
      <button class="np-round" data-action="hide-now-playing" title="Back to Library (Esc)">${icon('chevronDown')}</button>
      <div class="np-toggles">
        <button class="np-round ${side === 'lyrics' ? 'on' : ''}" data-action="np-side" data-side="lyrics" title="${side === 'lyrics' ? 'Hide' : 'Show'} Lyrics">${icon('quote')}</button>
        <button class="np-round ${side === 'upNext' ? 'on' : ''}" data-action="np-side" data-side="upNext" title="${side === 'upNext' ? 'Hide' : 'Show'} Up Next">${icon('upNext')}</button>
      </div>
    </div>
    <div class="np-body ${side ? 'with-side' : ''}">
      <div class="np-player">
        <div class="np-cover ${p.isPlaying ? '' : 'paused'}">${artwork(song.coverArt, { size: 1000 })}</div>
        <div class="np-titles">
          <div class="text"><div class="title">${esc(song.title)}</div>
            <div class="sub">${song.artistId ? `<a href="#/artist/${encodeURIComponent(song.artistId)}">${esc(song.artist || '')}</a>` : esc(song.artist || '')}${song.album ? ` — ${song.albumId ? `<a href="#/album/${encodeURIComponent(song.albumId)}">${esc(song.album)}</a>` : esc(song.album)}` : ''}</div></div>
          ${heartButton('song', song, 'np-heart')}
          <button class="np-more" data-action="np-menu" title="More">${icon('ellipsis')}</button>
        </div>
        <div class="np-controls">${scrubberHTML()}${transportHTML(true)}</div>
        <div class="np-extras">
          <button class="link-button sleep" data-action="sleep-menu">${icon('moon')}<span class="sleep-label">Sleep Timer</span></button>
          ${format_ ? `<span class="pill">${esc(format_)}</span>` : ''}
        </div>
      </div>
      ${side ? `<div class="np-side ${side}"></div>` : ''}
    </div>`;
  if (side === 'lyrics') renderLyrics(np.querySelector('.np-side'), true);
  if (side === 'upNext') np.querySelector('.np-side').innerHTML = queueHTML();
  document.querySelectorAll('.transport').forEach(updateTransport);
  updateTime();
  updateNowPlayingExtras();
}

function updateNowPlayingExtras() {
  const label = document.querySelector('.now-playing .sleep-label');
  if (!label) return;
  const t = ui.sleepTimer;
  label.textContent = !t ? 'Sleep Timer' : t.endOfSong ? 'End of Song'
    : `${Math.max(1, Math.ceil((t.until - Date.now()) / 60000))} min left`;
  label.closest('button').classList.toggle('on', !!t);
}

function setSleepTimer(option) {
  clearTimeout(ui.sleepTimer?.timeout);
  ui.sleepTimer = null;
  app.player.stopAfterSong = option === 'end';
  if (option === 'end') {
    ui.sleepTimer = { endOfSong: true };
  } else if (option) {
    ui.sleepTimer = { until: Date.now() + option * 60000, timeout: setTimeout(() => { app.player.pause(); ui.sleepTimer = null; updateNowPlayingExtras(); }, option * 60000) };
  }
  updateNowPlayingExtras();
}

setInterval(updateNowPlayingExtras, 15000);

// ── Clicks ────────────────────────────────────────────────

const songsFrom = el => {
  const listID = el.closest('[data-list]')?.dataset.list;
  return getList(listID) || { songs: [], source: null };
};

/** The selected rows of a track list, or just this row if it isn't selected. */
function songsForRow(row) {
  const { songs } = songsFrom(row);
  const list = row.closest('.track-list');
  if (list && row.classList.contains('selected')) {
    return [...list.querySelectorAll('.track.selected')].map(r => songs[Number(r.dataset.index)]);
  }
  return [songs[Number(row.dataset.index)]];
}

function songMenu(row, x, y) {
  const { songs, source } = songsFrom(row);
  const index = Number(row.dataset.index);
  const song = songs[index];
  if (!song) return;
  const inTable = !!row.closest('.track-list:not(.with-art)');
  const loved = app.favourites.isStarred('song', song);
  showMenu(x, y, [
    { label: 'Play', run: () => app.player.play(songs, { startAt: index, source }) },
    { label: 'Play Next', run: () => app.player.playNext(songsForRow(row)) },
    { label: 'Add to Queue', run: () => app.player.addToQueue(songsForRow(row)) },
    { label: 'Add to Playlist…', run: () => addToPlaylist(songsForRow(row)) },
    ...playlistEditing(row, index),
    '-',
    { label: loved ? 'Unlove' : 'Love', run: () => app.favourites.toggle('song', song) },
    '-',
    ...(!inTable && song.albumId ? [{ label: 'Go to Album', run: () => { location.hash = `#/album/${encodeURIComponent(song.albumId)}`; } }] : []),
    ...(song.artistId ? [{ label: 'Go to Artist', run: () => { location.hash = `#/artist/${encodeURIComponent(song.artistId)}`; } }] : []),
  ]);
}

/** What a row's menu adds on one of your own playlists. */
function playlistEditing(row, index) {
  const view = ui.view;
  if (!row.draggable || !view.canEdit?.()) return [];
  const rows = row.classList.contains('selected') ? [...row.closest('.track-list').querySelectorAll('.track.selected')] : [row];
  const indexes = rows.map(r => Number(r.dataset.index));
  const last = row.parentElement.querySelectorAll('.track').length - 1;
  return [
    { label: rows.length > 1 ? `Remove ${rows.length} Songs from Playlist` : 'Remove from Playlist', run: () => view.removeSongs(indexes, redrawPage()) },
    ...(touchOnly.matches ? [  // (with a mouse, drag them)
      { label: 'Move Up', disabled: index === 0, run: () => view.moveSong(index, index - 1, redrawPage()) },
      { label: 'Move Down', disabled: index === last, run: () => view.moveSong(index, index + 2 > last ? null : index + 2, redrawPage()) },
    ] : []),
  ];
}

async function albumSongs(id) {
  const album = await app.session.getAlbum(id);
  return { songs: album.song, source: { kind: 'album', id: album.id, title: album.name, coverArt: album.coverArt } };
}

function albumMenu(id, x, y) {
  const run = fn => async () => { try { fn(await albumSongs(id)); } catch (error) { toast(error.message); } };
  showMenu(x, y, [
    { label: 'Play', run: run(({ songs, source }) => app.player.play(songs, { source })) },
    { label: 'Shuffle', run: run(({ songs, source }) => app.player.play(songs, { shuffle: true, source })) },
    '-',
    { label: 'Play Next', run: run(({ songs }) => app.player.playNext(songs)) },
    { label: 'Add to Queue', run: run(({ songs }) => app.player.addToQueue(songs)) },
    { label: 'Add to Playlist…', run: run(({ songs }) => addToPlaylist(songs)) },
  ]);
}

function mixMenu(id, x, y) {
  const mix = app.mixes.find(id);
  if (!mix) return;
  const source = { kind: 'mix', id: mix.id, title: mix.title, coverArt: mix.songs[0]?.coverArt };
  showMenu(x, y, [
    { label: 'Play', run: () => app.player.play(mix.songs, { source }) },
    { label: 'Shuffle', run: () => app.player.play(mix.songs, { shuffle: true, source }) },
    '-',
    { label: 'Play Next', run: () => app.player.playNext(mix.songs) },
    { label: 'Add to Queue', run: () => app.player.addToQueue(mix.songs) },
    { label: 'Add to Playlist…', run: () => addToPlaylist(mix.songs) },
  ]);
}

async function resume(kind, id) {
  const p = app.player;
  const entry = p.recents.find(r => r.kind === kind && r.id === id);
  if (!entry) return;
  if (p.source?.kind === kind && p.source?.id === id && p.hasQueue) { if (!p.isPlaying) p.resume(); return; }
  try {
    let songs, source;
    if (kind === 'album') ({ songs, source } = await albumSongs(id));
    else if (kind === 'playlist') {
      const pl = await app.session.getPlaylist(id);
      songs = pl.entry;
      source = { kind, id, title: pl.name, coverArt: pl.coverArt || songs[0]?.coverArt };
    } else {
      await app.mixes.loadIfNeeded();  // today's mixes may still be on their way
      const artist = id.startsWith('radio-') ? entry.title.replace(/ Radio$/, '') : null;
      const mix = app.mixes.find(id) || (artist && await app.mixes.artistRadio(artist));
      songs = mix?.songs || [];
      source = { kind, id, title: entry.title, coverArt: entry.coverArt };
    }
    if (!songs.length) {
      p.forgetRecent(kind, id);
      toast(`“${entry.title}” doesn't have any songs any more.`);
      return;
    }
    let index = songs.findIndex(s => s.id === entry.songID);
    let position = entry.position;
    // A little before where it stopped; the next song if it had nearly finished.
    if (index < 0) { index = 0; position = 0; }
    else if (entry.songDuration && entry.position > entry.songDuration - 10) {
      index = (index + 1) % songs.length;
      position = 0;
    } else position = Math.max(0, position - 5);
    p.play(songs, { startAt: index, source, resumeAt: position });
  } catch (error) {
    toast(error.message);
  }
}

/** Leaves Now Playing for a page, even when it's the one already underneath. */
function goTo(hash) {
  if (location.hash === hash) setNowPlaying(false); else location.hash = hash;
}

const stillOn = token => () => token === ui.routeToken;

function toggleChristmas() {
  setChristmas(!christmasIsOn());
  redrawMixes();
}

const actions = {
  'play-christmas': () => {
    const mix = app.mixes.christmas;
    if (mix) app.player.play(mix.songs, { source: { kind: 'mix', id: mix.id, title: mix.title, coverArt: mix.songs[0]?.coverArt } });
  },
  theme: el => setTheme(el.dataset.theme),
  'toggle-sidebar': () => document.querySelector('.window').classList.toggle('show-sidebar'),
  back: () => history.back(),
  forward: () => history.forward(),
  refresh: () => renderView(ui.routeToken, { reload: true }),
  retry: () => (ui.view.redrawMixes && ui.view.title === 'Made for You' ? app.mixes.refresh() : renderView()),
  'server-menu': el => menuFrom(el, [
    { label: app.session.username ? `Signed in as ${app.session.username}` : 'Signed in with an API key', run() {}, disabled: true },
    '-',
    { label: 'Playback Settings…', run: showSettings },
    ...(christmasAvailable() ? [{ label: christmasIsOn() ? 'Take Down the Christmas Decorations' : 'Put Up the Christmas Decorations', run: toggleChristmas }] : []),
    ...(website || testflight ? ['-'] : []),
    ...(website ? [{ label: 'SoAm Audio Website…', run: () => window.open(website.href, '_blank', 'noopener') }] : []),
    ...(testflight ? [{ label: 'Get the Apps on TestFlight…', run: () => window.open(testflight.href, '_blank', 'noopener') }] : []),
    '-',
    { label: 'Source Code (AGPL-3.0)…', run: () => window.open(sourceCode, '_blank', 'noopener') },
    { label: 'Sign Out', run: () => signOut() },
  ]),
  love: el => {
    const kind = el.dataset.kind;
    const id = el.dataset.id;
    // What the heart shows is what's being changed (only songs have their details to hand).
    app.favourites.toggle(kind, { ...findItem(kind, id), starred: el.classList.contains('on') });
  },
  'shelf-scroll': el => {
    const scroller = el.closest('.shelf').querySelector('.shelf-scroller');
    scroller.scrollBy({ left: Number(el.dataset.dir) * scroller.clientWidth * 0.8, behavior: 'smooth' });
  },
  'list-play': el => {
    const { songs, source } = songsFrom(el);
    app.player.play(songs, { startAt: Number(el.dataset.index || 0), source });
  },
  'list-shuffle': el => {
    const { songs, source } = songsFrom(el);
    app.player.play(songs, { shuffle: true, source });
  },
  'list-menu': el => {
    const { songs } = songsFrom(el);
    const disabled = !songs.length;
    menuFrom(el, [
      { label: 'Play Next', disabled, run: () => app.player.playNext(songs) },
      { label: 'Add to Queue', disabled, run: () => app.player.addToQueue(songs) },
      { label: 'Add to Playlist…', disabled, run: () => addToPlaylist(songs) },
      '-',
      ...(ui.view.menuItems?.(redrawPage()) || []),
    ]);
  },
  'row-play': el => {
    const row = el.closest('.track');
    if (row.classList.contains('current') && app.player.current?.id === row.dataset.song) return app.player.resume();
    const { songs, source } = songsFrom(row);
    selectRow(row);
    app.player.play(songs, { startAt: Number(row.dataset.index), source });
  },
  'row-menu': (el, event) => {
    const rect = el.getBoundingClientRect();
    songMenu(el.closest('.track'), rect.left, rect.bottom + 4);
    event.stopPropagation();
  },
  pause: () => app.player.pause(),
  resume: el => resume(el.dataset.kind, el.dataset.id),
  'quick-picks': el => { el.disabled = true; ui.view.refreshQuickPicks?.(page(), stillOn(ui.routeToken)); },
  rediscover: el => { el.disabled = true; ui.view.shuffleRediscover?.(page(), stillOn(ui.routeToken)); },
  'artist-shuffle': el => ui.view.shuffle?.(el),
  'artist-radio': el => ui.view.radio?.(el),
  'jump-letter': (el, event) => {
    event.preventDefault();
    page().querySelector(`.list-section[data-letter="${CSS.escape(el.dataset.letter)}"]`)?.scrollIntoView({ behavior: 'smooth' });
  },
  'show-now-playing': () => setNowPlaying(true),
  'hide-now-playing': () => setNowPlaying(false),
  'np-side': el => {
    const side = el.dataset.side;
    if (ui.npShowsSide && ui.npSide === side) ui.npShowsSide = false;
    else { ui.npSide = side; ui.npShowsSide = true; }
    localStorage.setItem('soam.np.side', ui.npSide);
    localStorage.setItem('soam.np.showsSide', ui.npShowsSide);
    renderNowPlaying();
    const body = document.querySelector('.np-body');
    if (ui.npShowsSide && getComputedStyle(body).flexDirection === 'column') {
      body.scrollTo({ top: body.querySelector('.np-side').offsetTop - 60, behavior: 'smooth' });
    }
  },
  'np-menu': el => {
    const song = app.player.current;
    if (!song) return;
    menuFrom(el, [
      { label: 'Add to Playlist…', run: () => addToPlaylist([song]) },
      { label: 'Add the Whole Queue to a Playlist…', run: () => addToPlaylist(app.player.items.map(i => i.song)) },
      '-',
      ...(song.albumId ? [{ label: 'Go to Album', run: () => goTo(`#/album/${encodeURIComponent(song.albumId)}`) }] : []),
      ...(song.artistId ? [{ label: 'Go to Artist', run: () => goTo(`#/artist/${encodeURIComponent(song.artistId)}`) }] : []),
    ]);
  },
  'new-playlist': async () => {
    const playlist = await newPlaylist();
    if (playlist?.id) location.hash = `#/playlist/${encodeURIComponent(playlist.id)}`;
  },
  'genre-shuffle': el => ui.view.shuffleGenre?.(el),
  'shuffle-all': el => ui.view.shuffleAll?.(el),
  biography: el => {
    el.textContent = el.closest('.biography').classList.toggle('open') ? 'Less' : 'More';
  },
  'sleep-menu': el => menuFrom(el, [
    ...[15, 30, 45, 60].map(min => ({ label: `${min} Minutes`, run: () => setSleepTimer(min) })),
    { label: 'End of Song', run: () => setSleepTimer('end') },
    ...(ui.sleepTimer ? ['-', { label: 'Turn Off Sleep Timer', run: () => setSleepTimer(null) }] : []),
  ]),
  'toggle-play': () => app.player.togglePlayPause(),
  previous: () => app.player.previous(),
  next: () => app.player.next(),
  shuffle: () => app.player.toggleShuffle(),
  repeat: () => app.player.cycleRepeat(),
  panel: el => setPanel(el.dataset.panel),
  'keep-playing': () => app.player.setKeepPlaying(!app.player.keepPlaying),
  'queue-clear': () => app.player.clearUpNext(),
  'queue-remove': (el, event) => { event.stopPropagation(); app.player.removeItems([Number(el.closest('.queue-row').dataset.item)]); },
  'lyric-seek': el => app.player.seek(Number(el.dataset.time)),
};

function findItem(kind, id) {
  if (kind === 'song') {
    if (app.player.current?.id === id) return app.player.current;
    const row = document.querySelector(`[data-song="${CSS.escape(id)}"][data-list]`);
    if (row) {
      const song = songsFrom(row).songs[Number(row.dataset.index)];
      if (song) return song;
    }
    const queued = app.player.items.find(i => i.song.id === id);
    if (queued) return queued.song;
  }
  return { id, starred: false };
}

document.addEventListener('click', event => {
  if (menuIsOpen() && !event.target.closest('.menu')) closeMenu();
  // On a phone the sidebar covers the page: a tap beside it puts it away.
  const shell = document.querySelector('.window.show-sidebar');
  if (shell && !event.target.closest('.sidebar, [data-action="toggle-sidebar"]')) return shell.classList.remove('show-sidebar');
  // A link in Now Playing to the page already underneath: just go back to it.
  const link = event.target.closest('.now-playing a[href^="#"]');
  if (link && link.hash === location.hash) { event.preventDefault(); return setNowPlaying(false); }
  const el = event.target.closest('[data-action]');
  if (el && !el.disabled && actions[el.dataset.action]) {
    if (el.tagName === 'A') event.preventDefault();
    actions[el.dataset.action](el, event);
    return;
  }
  const row = event.target.closest('.track');
  // Touch screens have no double-click: one tap plays.
  if (touchOnly.matches) {
    const queued = event.target.closest('.queue-row:not(.current-song)');
    if (row && row.dataset.song === app.player.current?.id) app.player.togglePlayPause();
    else if (row) playRow(row);
    if (queued) app.player.jump(Number(queued.dataset.item));
    return;
  }
  if (row) {
    if (event.metaKey || event.ctrlKey) row.classList.toggle('selected');
    else if (event.shiftKey) extendSelection(row);
    else selectRow(row);
    row.focus({ preventScroll: true });
  } else if (!event.target.closest('.menu')) {
    document.querySelectorAll('.track.selected').forEach(r => r.classList.remove('selected'));
  }
  const queueRow = event.target.closest('.queue-row:not(.current-song)');
  document.querySelectorAll('.queue-row.selected').forEach(r => r !== queueRow && r.classList.remove('selected'));
  queueRow?.classList.add('selected');
});

const touchOnly = matchMedia('(hover: none) and (pointer: coarse)');

function playRow(row) {
  const { songs, source } = songsFrom(row);
  app.player.play(songs, { startAt: Number(row.dataset.index), source });
}

let anchorRow = null;
function selectRow(row) {
  row.closest('.track-list').querySelectorAll('.track.selected').forEach(r => r.classList.remove('selected'));
  row.classList.add('selected');
  anchorRow = row;
}

function extendSelection(row) {
  const list = row.closest('.track-list');
  if (!anchorRow || anchorRow.closest('.track-list') !== list) return selectRow(row);
  const rows = [...list.querySelectorAll('.track')];
  const [a, b] = [rows.indexOf(anchorRow), rows.indexOf(row)].sort((x, y) => x - y);
  rows.forEach((r, i) => r.classList.toggle('selected', i >= a && i <= b));
}

document.addEventListener('dblclick', event => {
  if (event.target.closest('button, a, input')) return;
  const row = event.target.closest('.track');
  if (touchOnly.matches) return;  // the first tap already played it
  if (row) return playRow(row);
  const queueRow = event.target.closest('.queue-row:not(.current-song)');
  if (queueRow) app.player.jump(Number(queueRow.dataset.item));
});

document.addEventListener('contextmenu', event => {
  const row = event.target.closest('.track');
  if (row) {
    event.preventDefault();
    if (!row.classList.contains('selected')) selectRow(row);
    return songMenu(row, event.clientX, event.clientY);
  }
  const pick = event.target.closest('.quick-pick');
  if (pick) {
    event.preventDefault();
    const { songs } = songsFrom(pick);
    const song = songs[Number(pick.dataset.index)];
    return showMenu(event.clientX, event.clientY, [
      { label: 'Play Next', run: () => app.player.playNext([song]) },
      { label: 'Add to Queue', run: () => app.player.addToQueue([song]) },
      { label: 'Add to Playlist…', run: () => addToPlaylist([song]) },
    ]);
  }
  const card = event.target.closest('[data-menu]');
  if (card?.dataset.menu === 'album') { event.preventDefault(); return albumMenu(card.dataset.id, event.clientX, event.clientY); }
  if (card?.dataset.menu === 'mix') { event.preventDefault(); return mixMenu(card.dataset.id, event.clientX, event.clientY); }
  const queueRow = event.target.closest('.queue-row:not(.current-song)');
  if (queueRow) {
    event.preventDefault();
    const id = Number(queueRow.dataset.item);
    return showMenu(event.clientX, event.clientY, [
      { label: 'Play Now', run: () => app.player.jump(id) },
      { label: 'Add to Playlist…', run: () => addToPlaylist(app.player.items.filter(i => i.id === id).map(i => i.song)) },
      { label: 'Remove from Up Next', run: () => app.player.removeItems([id]) },
    ]);
  }
});

document.addEventListener('change', event => {
  if (event.target.matches('[data-change="album-sort"]')) {
    localStorage.setItem('soam.albumSort', event.target.value);
    renderView();
  }
});

// Scrubbing and volume.
document.addEventListener('input', event => {
  const t = event.target;
  if (t.matches('[data-search]')) searchSoon(t.value, '#/search');
  if (t.matches('.seek')) {
    scrubbing = t;
    const s = t.closest('.scrubber');
    s.querySelector('.elapsed').textContent = format.playbackTime(Number(t.value));
    t.style.setProperty('--fill', `${(Number(t.value) / Number(t.max)) * 100}%`);
  }
  if (t.matches('.volume-slider')) {
    app.player.audio.volume = Number(t.value);
    app.player.audio.muted = false;
    t.style.setProperty('--fill', `${Number(t.value) * 100}%`);
  }
});
document.addEventListener('change', event => {
  if (event.target.matches('.seek')) {
    app.player.seek(Number(event.target.value));
    scrubbing = null;
    event.target.blur();
  }
});

// Reordering Up Next by dragging.
let dragging = null;
let draggedSong = null;  // or a song in one of your playlists, by its row
const dropMarks = () => document.querySelectorAll('.drop-before, .drop-after').forEach(r => r.classList.remove('drop-before', 'drop-after'));
document.addEventListener('dragstart', event => {
  draggedSong = event.target.closest?.('.track[draggable="true"]') || null;
  if (draggedSong) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', draggedSong.querySelector('.title').textContent);
    draggedSong.classList.add('dragging');
    return;
  }
  const row = event.target.closest?.('.queue-row:not(.current-song)');
  if (!row) return;
  dragging = Number(row.dataset.item);
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', String(dragging));
  row.classList.add('dragging');
});
document.addEventListener('dragover', event => {
  const over = draggedSong && event.target.closest('.track');
  if (over && over.parentElement === draggedSong.parentElement) {
    event.preventDefault();
    dropMarks();
    const rect = over.getBoundingClientRect();
    over.classList.add(event.clientY < rect.top + rect.height / 2 ? 'drop-before' : 'drop-after');
  }
  if (dragging == null) return;
  const row = event.target.closest('.queue-row:not(.current-song)');
  const list = event.target.closest('.queue-list');
  if (!list) return;
  event.preventDefault();
  document.querySelectorAll('.queue-row.drop-before, .queue-row.drop-after').forEach(r => r.classList.remove('drop-before', 'drop-after'));
  if (row) {
    const rect = row.getBoundingClientRect();
    row.classList.add(event.clientY < rect.top + rect.height / 2 ? 'drop-before' : 'drop-after');
  }
});
document.addEventListener('drop', event => {
  const onto = draggedSong && document.querySelector('.track.drop-before, .track.drop-after');
  if (onto) {
    event.preventDefault();
    const before = onto.classList.contains('drop-before') ? onto : onto.nextElementSibling;
    ui.view.moveSong?.(Number(draggedSong.dataset.index), before ? Number(before.dataset.index) : null, redrawPage());
    return;
  }
  if (dragging == null) return;
  event.preventDefault();
  const target = document.querySelector('.queue-row.drop-before, .queue-row.drop-after');
  let before = null;
  if (target) {
    if (target.classList.contains('drop-before')) before = Number(target.dataset.item);
    else before = target.nextElementSibling?.dataset.item ? Number(target.nextElementSibling.dataset.item) : null;
  }
  const moving = dragging;
  dragging = null;
  if (before !== moving) app.player.moveItem(moving, before);
});
document.addEventListener('dragend', () => {
  dragging = null;
  draggedSong = null;
  document.querySelectorAll('.dragging, .drop-before, .drop-after').forEach(r => r.classList.remove('dragging', 'drop-before', 'drop-after'));
});

// ── Keys ──────────────────────────────────────────────────

document.addEventListener('keydown', event => {
  if (!app.player || document.querySelector('dialog[open]')) return;
  const typing = event.target.closest?.('input, select, textarea') && !event.target.matches('[type=range]');
  if (event.key === 'Escape') {
    if (menuIsOpen()) return closeMenu();
    if (ui.nowPlaying) return setNowPlaying(false);
    document.querySelectorAll('.track.selected').forEach(r => r.classList.remove('selected'));
  }
  if (typing) return;
  const mod = event.metaKey || event.ctrlKey;
  if (event.key === ' ' && !event.target.closest('button')) {
    event.preventDefault();
    app.player.togglePlayPause();
  } else if (mod && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    document.getElementById('search').focus();
  } else if (mod && event.key.toLowerCase() === 'r' && !event.shiftKey) {
    event.preventDefault();
    actions.refresh();
  } else if (mod && event.key === 'ArrowRight') {
    event.preventDefault(); app.player.next();
  } else if (mod && event.key === 'ArrowLeft') {
    event.preventDefault(); app.player.previous();
  } else if (event.key === 'Enter' && event.target.matches('.track')) {
    playRow(event.target);  // (not from a button in the row, which Enter presses)
  } else if (event.key === 'Enter' && event.target.matches('.queue-row:not(.current-song)')) {
    app.player.jump(Number(event.target.dataset.item));
  } else if ((event.key === 'Delete' || event.key === 'Backspace') && event.target.closest('.queue-row')) {
    const ids = [...document.querySelectorAll('.queue-row.selected')].map(r => Number(r.dataset.item));
    if (ids.length) app.player.removeItems(ids);
  }
});

// ── Settings ──────────────────────────────────────────────

async function showSettings() {
  const p = app.player;
  const rates = [[0, 'Original'], [320, '320 kbps'], [256, '256 kbps'], [192, '192 kbps'], [128, '128 kbps'], [96, '96 kbps']];
  const form = await sheet(`<h2>Playback Settings</h2>
    <label class="form-row"><span>Quality</span><select name="rate">${rates.map(([v, l]) =>
      `<option value="${v}" ${v === p.maxBitRate ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="footnote">Original plays the files as they are on your server. Lower qualities are converted to MP3 by the server, which uses less data.</p>
    <label class="form-row"><span>Gapless</span><input type="checkbox" name="gapless" ${p.gapless ? 'checked' : ''}></label>
    <p class="footnote">Gets the next song ready early, so albums made to run together aren't interrupted.</p>
    <div class="form-actions"><button class="button" type="button" data-cancel>Cancel</button><button class="button prominent" value="ok">Done</button></div>`);
  if (!form) return;
  const rate = Number(form.get('rate'));
  if (rate !== p.maxBitRate) toast('The new quality applies from the next song.');
  p.setMaxBitRate(rate);
  p.setGapless(form.has('gapless'));
}

// ── Start (last, so everything above is defined) ──────────

startChristmas();
const saved = Session.restore();
if (saved) start(saved);
else {
  showSignIn(sessionStorage.getItem('soam.signInError') || '');
  sessionStorage.removeItem('soam.signInError');
}
