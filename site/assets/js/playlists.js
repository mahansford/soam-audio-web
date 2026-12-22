// SPDX-License-Identifier: AGPL-3.0-or-later
// Playlists: the list in the sidebar, and making, filling, renaming and deleting them.

import { icon } from './icons.js';
import { app, artwork, esc, format, sheet, toast } from './ui.js';

const sameSongs = (a, b) => a.length === b.length && a.every((song, i) => song.id === b[i].id);

export class Playlists extends EventTarget {
  constructor(session) {
    super();
    this.session = session;
    this.list = [];
  }

  async load() {
    this.list = await this.session.getPlaylists();
    this.dispatchEvent(new Event('change'));
    return this.list;
  }

  /** Someone else's playlists, and ones the server fills by itself, can't be changed. */
  canEdit(playlist) {
    const me = this.session.username.toLowerCase();
    return !playlist.readonly && (!playlist.owner || !me || playlist.owner.toLowerCase() === me);
  }

  /** The list again, quietly: the change itself has already been made. */
  refresh() { return this.load().catch(() => {}); }

  async create(name, songs = []) {
    const playlist = await this.session.createPlaylist(name, songs.map(s => s.id));
    await this.refresh();
    return playlist;
  }

  async add(playlist, songs) {
    await this.session.addToPlaylist(playlist.id, songs.map(s => s.id));
    await this.refresh();
  }

  async edit(id, details) {
    await this.session.editPlaylist(id, details);
    await this.refresh();
  }

  async remove(id) {
    await this.session.deletePlaylist(id);
    await this.refresh();
  }

  /** Changes go by position, so first check it's still the playlist that was on screen. */
  async checkUnchanged(id, songs) {
    const now = await this.session.getPlaylist(id);
    if (!sameSongs(now.entry, songs)) throw new Error('This playlist was changed somewhere else. Here it is now: please try again.');
  }

  async removeSongs(id, songs, indexes) {
    await this.checkUnchanged(id, songs);
    await this.session.removeFromPlaylist(id, indexes);
    await this.refresh();
  }

  async reorder(id, songs, reordered) {
    await this.checkUnchanged(id, songs);
    await this.session.replacePlaylistSongs(id, reordered.map(s => s.id));
    await this.refresh();
  }
}

const actionsRow = ok => `<div class="form-actions"><button class="button" type="button" data-cancel>Cancel</button>
  <button class="button prominent" value="ok">${esc(ok)}</button></div>`;

export async function newPlaylist(songs = []) {
  const form = await sheet(`<h2>New Playlist</h2>
    ${songs.length ? `<p class="footnote">With ${esc(format.songCount(songs.length))} to start it off.</p>` : ''}
    <label class="form-row"><span>Name</span><input name="name" required maxlength="200" autocomplete="off" placeholder="My Playlist"></label>
    ${actionsRow('Create')}`);
  const name = form?.get('name').trim();
  if (!name) return null;
  try {
    const playlist = await app.playlists.create(name, songs);
    toast(`Made “${name}”.`);
    return playlist;
  } catch (error) {
    toast(error.message);
    return null;
  }
}

/** Edits the name and description; gives back whether anything was saved. */
export async function editPlaylist(playlist) {
  const form = await sheet(`<h2>Edit Playlist</h2>
    <label class="form-row"><span>Name</span><input name="name" required maxlength="200" autocomplete="off" value="${esc(playlist.name)}"></label>
    <label class="form-row"><span>Description</span><input name="comment" maxlength="500" autocomplete="off" value="${esc(playlist.comment || '')}"></label>
    ${actionsRow('Save')}`);
  const name = form?.get('name').trim();
  if (!name) return false;
  try {
    await app.playlists.edit(playlist.id, { name, comment: form.get('comment').trim() });
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  }
}

export async function deletePlaylist(playlist) {
  const form = await sheet(`<h2>Delete “${esc(playlist.name)}”?</h2>
    <p class="footnote">It goes from your server and every app that uses it. The songs stay in your library. This can't be undone.</p>
    ${actionsRow('Delete')}`);
  if (!form) return false;
  try {
    await app.playlists.remove(playlist.id);
    toast(`Deleted “${playlist.name}”.`);
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  }
}

/** "Add to Playlist…": pick one of yours, or start a new one. */
export async function addToPlaylist(songs) {
  if (!songs.length) return;
  try { await app.playlists.load(); } catch (error) { return toast(error.message); }
  const mine = app.playlists.list.filter(p => app.playlists.canEdit(p));
  const form = await sheet(`<h2>Add to Playlist</h2>
    <p class="footnote">${songs.length === 1 ? `“${esc(songs[0].title)}”` : esc(format.songCount(songs.length))}</p>
    <div class="playlist-picker">
      <button class="playlist-choice" value="new"><span class="new-art">${icon('plus')}</span><span class="text"><span class="title">New Playlist…</span></span></button>
      ${mine.map((p, i) => `<button class="playlist-choice" value="${i}">
        ${artwork(p.coverArt, { size: 80, cls: 'thumb', placeholder: 'list' })}
        <span class="text"><span class="title">${esc(p.name)}</span><span class="sub">${esc(format.songCount(p.songCount || 0))}</span></span></button>`).join('')}
    </div>
    <div class="form-actions"><button class="button" type="button" data-cancel>Cancel</button></div>`);
  if (!form) return;
  if (form.choice === 'new') return newPlaylist(songs);
  const playlist = mine[Number(form.choice)];
  try {
    await app.playlists.add(playlist, songs);
    toast(`Added ${songs.length === 1 ? `“${songs[0].title}”` : format.songCount(songs.length)} to “${playlist.name}”.`);
  } catch (error) {
    toast(error.message);
  }
}
