// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared pieces: escaping and formatting, artwork, cards, the track table, menus and
// the empty / loading / error states. Views build HTML strings from these; clicks are
// handled once, for the whole page, by `data-action` (see main.js).

import { icon } from './icons.js';
import { featuredArtist, leadingArtists, mixHeadline, mixHue, mixKicker } from './mixes.js';

export const app = {};  // filled in by main.js: session, player, mixes, favourites, go()

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ── Formatting ────────────────────────────────────────────

const clock = whole => {
  const h = Math.floor(whole / 3600), m = Math.floor((whole % 3600) / 60), s = whole % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

export const format = {
  trackDuration: seconds => (seconds > 0 ? clock(Math.floor(seconds)) : '–:––'),
  playbackTime: seconds => clock(Math.floor(Math.max(seconds || 0, 0))),
  albumCount: count => (count == null ? '' : count === 1 ? '1 album' : `${count} albums`),
  songCount: count => (count === 1 ? '1 song' : `${count} songs`),
  albumSummary(songs) {
    const total = songs.reduce((sum, s) => sum + (s.duration || 0), 0);
    const count = format.songCount(songs.length);
    if (!total) return count;
    const minutes = Math.round(total / 60);
    const h = Math.floor(minutes / 60), m = minutes % 60;
    const parts = [];
    if (h) parts.push(h === 1 ? '1 hour' : `${h} hours`);
    if (m || !h) parts.push(m === 1 ? '1 minute' : `${m} minutes`);
    return `${count}, ${parts.join(', ')}`;
  },
};

// ── Favourites (love), as the server has them plus changes made here ──

export class Favourites {
  constructor(session) {
    this.session = session;
    this.overrides = new Map();
  }

  isStarred(kind, item) {
    const key = `${kind}:${item.id}`;
    return this.overrides.has(key) ? this.overrides.get(key) : !!item.starred;
  }

  async toggle(kind, item) {
    const key = `${kind}:${item.id}`;
    const now = !this.isStarred(kind, item);
    this.overrides.set(key, now);
    refreshHearts(kind, item.id, now);
    try {
      await this.session.setStarred(now, kind, item.id);
    } catch (error) {
      this.overrides.set(key, !now);
      refreshHearts(kind, item.id, !now);
      toast(error.message);
    }
  }
}

function refreshHearts(kind, id, on) {
  document.querySelectorAll(`[data-heart="${kind}:${CSS.escape(id)}"]`).forEach(el => {
    el.classList.toggle('on', on);
    el.innerHTML = icon(on ? 'heartFill' : 'heart');
    el.title = on ? 'Unlove' : 'Love';
    el.setAttribute('aria-pressed', on);
  });
  app.onHeartChanged?.();
}

export function heartButton(kind, item, cls = '') {
  const on = app.favourites.isStarred(kind, item);
  return `<button class="heart ${cls} ${on ? 'on' : ''}" data-action="love" data-kind="${kind}" data-id="${esc(item.id)}"
    data-heart="${kind}:${esc(item.id)}" title="${on ? 'Unlove' : 'Love'}" aria-pressed="${on}">${icon(on ? 'heartFill' : 'heart')}</button>`;
}

// ── Artwork ───────────────────────────────────────────────

const placeholderIcons = { note: 'note', mic: 'mic', list: 'list', sparkles: 'sparkles', radio: 'radio' };

/** A cover, with a placeholder underneath that shows if there's none or it fails. */
export function artwork(coverArt, { size = 300, cls = '', placeholder = 'note', fallback = null } = {}) {
  const src = coverArt ? app.session.coverURL(coverArt, size) : '';
  const fallbackSrc = fallback ? app.session.coverURL(fallback, size) : '';
  return `<div class="art ${cls}">
    <div class="art-placeholder">${icon(placeholderIcons[placeholder] || 'note')}</div>
    ${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" ${fallbackSrc ? `data-fallback="${esc(fallbackSrc)}"` : ''}>` : ''}
  </div>`;
}

// Hide covers that fail (or swap in their fallback), so the placeholder shows.
document.addEventListener('error', event => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement) || !img.closest('.art, .mix-cover')) return;
  if (img.dataset.fallback) {
    img.src = img.dataset.fallback;
    delete img.dataset.fallback;
  } else {
    img.remove();
  }
}, true);

/** The poster cover for a daily mix: a black-and-white photo, a coloured headline block. */
export function mixCover(mix, { compact = false } = {}) {
  const hue = mixHue(mix);
  const featured = featuredArtist(mix.songs || []);
  const artists = leadingArtists(mix.songs || []);
  const photo = featured ? app.session.coverURL(`ar-${featured.artistID}`, 300) : '';
  const fallback = featured?.fallbackCover ? app.session.coverURL(featured.fallbackCover, 300) : '';
  // Long words shrink to fit, as the apps do, rather than breaking mid-word.
  const headline = mixHeadline(mix);
  const longest = Math.max(...headline.split(/\s+/).map(w => w.length));
  const fit = Math.min(1, compact ? 6 / Math.max(headline.length, 1) : 7.5 / Math.max(longest, 1));
  return `<div class="mix-cover ${compact ? 'compact' : ''}" style="--hue:${hue};--fit:${fit.toFixed(3)}">
    <div class="mix-symbol">${icon(mix.kind === 'heavyRotation' ? 'waveform' : mix.kind === 'favourites' ? 'heartFill' : mix.kind === 'christmas' ? 'snowflake' : mix.kind === 'artistRadio' ? 'radio' : mix.kind.startsWith('decade') ? 'clock' : 'sparkles')}</div>
    ${photo ? `<img src="${esc(photo)}" alt="" loading="lazy" ${fallback ? `data-fallback="${esc(fallback)}"` : ''}>` : ''}
    <div class="mix-shade"></div>
    <div class="mix-poster">
      <div class="mix-kicker">${icon('play')}<span>${esc(mixKicker(mix))}</span></div>
      <div class="mix-headline">${esc(headline)}</div>
      ${artists.length ? `<div class="mix-artists">${esc(artists.join(' · ').toUpperCase())}</div>` : ''}
    </div>
  </div>`;
}

// ── Cards ─────────────────────────────────────────────────

export function albumCard(album, { subtitle } = {}) {
  return `<a class="card" href="#/album/${encodeURIComponent(album.id)}" data-menu="album" data-id="${esc(album.id)}" draggable="false">
    ${artwork(album.coverArt, { cls: 'shadow' })}
    <div class="card-title">${esc(album.name || album.title)}</div>
    <div class="card-subtitle">${esc(subtitle ?? album.artist ?? 'Unknown Artist')}</div>
  </a>`;
}

export function coverCard({ href, title, subtitle, coverArt, placeholder = 'note', circle = false, fallback }) {
  return `<a class="card ${circle ? 'circle' : ''}" href="${esc(href)}" draggable="false">
    ${artwork(coverArt, { cls: 'shadow', placeholder, fallback })}
    <div class="card-title">${esc(title)}</div>
    ${subtitle ? `<div class="card-subtitle">${esc(subtitle)}</div>` : ''}
  </a>`;
}

export function mixCard(mix) {
  return `<a class="card mix-card" href="#/mix/${encodeURIComponent(mix.id)}" data-menu="mix" data-id="${esc(mix.id)}" aria-label="${esc(mix.title)}" draggable="false">
    <div class="art shadow">${mixCover(mix)}</div>
    <div class="card-subtitle two-lines">${esc(mix.subtitle)}</div>
  </a>`;
}

// ── Shelves ───────────────────────────────────────────────

export function shelf({ title, subtitle, action, body, cls = '' }) {
  return `<section class="shelf ${cls}">
    <header class="shelf-header">
      <div><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
      <div class="shelf-tools">
        ${action ? `<button class="link-button" data-action="${esc(action.action)}">${icon(action.icon)}<span>${esc(action.title)}</span></button>` : ''}
        <button class="round-small" data-action="shelf-scroll" data-dir="-1" title="Back">${icon('chevronLeft')}</button>
        <button class="round-small" data-action="shelf-scroll" data-dir="1" title="More">${icon('chevronRight')}</button>
      </div>
    </header>
    <div class="shelf-scroller">${body}</div>
  </section>`;
}

// ── Song lists ────────────────────────────────────────────
// Each list on a page is registered, so a row's buttons and menus can find its songs.

const lists = new Map();
let nextListID = 1;

export function registerList(songs, source = null) {
  const id = `l${nextListID++}`;
  lists.set(id, { songs, source });
  if (lists.size > 60) lists.delete(lists.keys().next().value);
  return id;
}

export const getList = id => lists.get(id);

/** The track table, as in the Mac app: album style (track numbers) or collection style (artwork). */
export function trackList(songs, { source = null, albumArtist = null, album = false, movable = false } = {}) {
  const list = registerList(songs, source);
  const showsArtwork = !album;
  return `<div class="track-list ${showsArtwork ? 'with-art' : ''}" data-list="${list}">
    <div class="track-header">
      <div class="track-leading">#</div>
      <div class="track-title">Title</div>
      ${showsArtwork ? '<div class="track-album">Album</div>' : ''}
      <div class="track-heart-space"></div>
      <div class="track-duration">${icon('clock')}</div>
      <div class="track-more-space"></div>
    </div>
    ${trackRows(songs, list, { albumArtist, album, movable })}
  </div>`;
}

/** Rows for songs[from...] of a registered list (so a long list can grow as it's scrolled). */
export function trackRows(songs, list, { albumArtist = null, album = false, movable = false, from = 0 } = {}) {
  const showsArtwork = !album;
  const discs = new Set(songs.map(s => s.discNumber).filter(Boolean));
  const groupDiscs = album && discs.size > 1;
  let lastDisc = null;
  return songs.slice(from).map((song, n) => {
    const index = from + n;
    let disc = '';
    if (groupDiscs && song.discNumber !== lastDisc) {
      lastDisc = song.discNumber;
      disc = `<div class="disc-label ${index === 0 ? 'first' : ''}">${icon('disc')}Disc ${esc(song.discNumber)}</div>`;
    }
    const artist = song.artist && (showsArtwork || song.artist !== albumArtist) ? song.artist : '';
    const number = album ? (song.track || index + 1) : index + 1;
    return `${disc}<div class="track ${showsArtwork ? 'with-art' : ''}" data-list="${list}" data-index="${index}" data-song="${esc(song.id)}" tabindex="-1" ${movable ? 'draggable="true"' : ''}>
      <div class="track-leading">
        ${showsArtwork ? artwork(song.coverArt, { size: 80, cls: 'thumb' }) : `<span class="track-number">${esc(number)}</span>`}
        <button class="track-play" data-action="row-play" title="Play">${icon('play')}</button>
        <button class="track-pause" data-action="pause" title="Pause">${icon('pause')}</button>
        <span class="track-playing">${icon('waveform')}</span>
      </div>
      <div class="track-title"><div class="title">${esc(song.title)}</div>${artist ? `<div class="sub">${esc(artist)}</div>` : ''}</div>
      ${showsArtwork ? `<div class="track-album">${esc(song.album || '')}</div>` : ''}
      ${heartButton('song', song, 'track-heart')}
      <div class="track-duration">${format.trackDuration(song.duration)}</div>
      <button class="track-more" data-action="row-menu" title="More">${icon('ellipsis')}</button>
    </div>`;
  }).join('');
}

/** Marks the playing song in every list on the page. */
export function markCurrentSong() {
  const current = app.player?.current?.id;
  const playing = app.player?.isPlaying;
  document.querySelectorAll('.track.current, .queue-row.current-song').forEach(row => {
    if (row.dataset.song !== current) row.classList.remove('current', 'current-song');
  });
  document.body.classList.toggle('is-playing', !!playing);
  if (!current) return;
  document.querySelectorAll(`.track[data-song="${CSS.escape(current)}"]`).forEach(row => row.classList.add('current'));
}

// ── States ────────────────────────────────────────────────

export const loading = () => '<div class="state"><div class="spinner"></div></div>';

export function unavailable({ title, message, symbol = 'note', retry = false }) {
  return `<div class="state">
    <div class="state-icon">${icon(symbol)}</div>
    <h3>${esc(title)}</h3>
    ${message ? `<p>${esc(message)}</p>` : ''}
    ${retry ? '<button class="button" data-action="retry">Try Again</button>' : ''}
  </div>`;
}

export const failed = error => unavailable({
  title: "Couldn't Load", message: error?.message || 'Something went wrong.', symbol: 'warning', retry: true,
});

// ── Menus ─────────────────────────────────────────────────

let openMenu = null;

/** A context menu at (x, y). items: [{ label, run, disabled }] or '-' for a divider. */
export function showMenu(x, y, items) {
  closeMenu();
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');
  const clean = items.filter((item, i, all) => item !== '-' || (i > 0 && all[i - 1] !== '-' && i < all.length - 1));
  for (const item of clean) {
    if (item === '-') {
      menu.insertAdjacentHTML('beforeend', '<div class="menu-divider"></div>');
      continue;
    }
    const button = document.createElement('button');
    button.className = 'menu-item';
    button.setAttribute('role', 'menuitem');
    button.textContent = item.label;
    button.disabled = !!item.disabled;
    button.addEventListener('click', event => {
      event.stopPropagation();
      closeMenu();
      item.run();
    });
    menu.append(button);
  }
  document.body.append(menu);
  const rect = menu.getBoundingClientRect();
  menu.style.left = `${Math.min(x, innerWidth - rect.width - 8)}px`;
  menu.style.top = `${y + rect.height > innerHeight - 8 ? Math.max(8, y - rect.height) : y}px`;
  openMenu = menu;
  menu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}

export function closeMenu() {
  openMenu?.remove();
  openMenu = null;
}

export const menuIsOpen = () => !!openMenu;

/** A menu under a button. */
export function menuFrom(button, items) {
  const rect = button.getBoundingClientRect();
  showMenu(rect.left, rect.bottom + 4, items);
}

// ── Sheets ────────────────────────────────────────────────

/** A small form over the page. Gives back what was filled in (and `choice`, the button
    pressed), or null if it was cancelled. */
export function sheet(html) {
  const dialog = document.createElement('dialog');
  dialog.className = 'sheet';
  dialog.innerHTML = `<form method="dialog">${html}</form>`;
  document.body.append(dialog);
  dialog.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close(''));
  // A click outside it cancels, as Esc does.
  dialog.addEventListener('mousedown', event => {
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close('');
  });
  dialog.showModal();
  dialog.querySelector('input')?.select();
  return new Promise(resolve => dialog.addEventListener('close', () => {
    const data = dialog.returnValue ? new FormData(dialog.querySelector('form')) : null;
    if (data) data.choice = dialog.returnValue;
    dialog.remove();
    resolve(data);
  }));
}

// ── Toasts ────────────────────────────────────────────────

export function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('shown'));
  setTimeout(() => {
    el.classList.remove('shown');
    setTimeout(() => el.remove(), 300);
  }, 3200);
}
