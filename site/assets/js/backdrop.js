// SPDX-License-Identifier: AGPL-3.0-or-later
// The soft wash of a cover's colours behind album pages and Now Playing.
//
// A big CSS blur is drawn by browsers in tiles, and the edges of the tiles show as blocks.
// So the cover is shrunk to a few pixels and grown back a step at a time, smoothing at each
// step. That only draws (never reads pixels), so it works for covers from another site too.

const newest = new WeakMap();  // the box -> the cover it should be showing

function canvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}

/** The picture at a new size, averaged with itself nudged a little each way. */
function soften(source, width, height, nudge) {
  const [c, ctx] = canvas(width, height);
  const around = [[0, 0], [nudge, 0], [-nudge, 0], [0, nudge], [0, -nudge]];
  around.forEach(([x, y], i) => {
    ctx.globalAlpha = 1 / (i + 1);
    ctx.drawImage(source, x, y, width, height);
  });
  return c;
}

function wash(image) {
  let width = 16, height = 10;
  let c = soften(image, width, height, 0);
  for (let i = 0; i < 3; i++) c = soften(c, width, height, 1);
  while (width < 512) {
    width *= 2;
    height *= 2;
    c = soften(c, width, height, 1);
    c = soften(c, width, height, 1);
  }
  return c;
}

/** Fades the box to a cover's colours, or to nothing when there's no address. */
export function showBackdrop(box, url) {
  if (!box || (newest.get(box) || '') === (url || '')) return;
  newest.set(box, url || '');
  const old = [...box.children];
  const removeOld = () => {
    old.forEach(c => c.classList.add('leaving'));
    setTimeout(() => old.forEach(c => c.remove()), 700);
  };
  if (!url) return removeOld();
  const image = new Image();
  image.onload = () => {
    if (newest.get(box) !== url) return;
    const c = wash(image);
    box.append(c);
    c.getBoundingClientRect();  // so the fade starts from nothing
    c.classList.add('shown');
    removeOld();
  };
  image.onerror = () => { if (newest.get(box) === url) removeOld(); };
  image.src = url;
}
