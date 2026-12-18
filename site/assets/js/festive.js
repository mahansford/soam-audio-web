// SPDX-License-Identifier: AGPL-3.0-or-later
// Christmas: from 1 December to Twelfth Night (6 January) the player puts its decorations
// up by itself, with snow, fairy lights, a countdown and a Christmas Mix made from the
// library. Each person can turn it off in the server menu; CHRISTMAS on the container
// turns it off ("off") or keeps it up all year ("on") for everyone.

import { config } from './api.js';

const STORE_KEY = 'soam.christmas';

export function inSeason(day = new Date()) {
  const month = day.getMonth() + 1;
  return month === 12 || (month === 1 && day.getDate() <= 6);
}

/** Whether there's anything to turn on or off today. */
export function christmasAvailable(day = new Date()) {
  if (config.christmas === 'off') return false;
  return config.christmas === 'on' || inSeason(day);
}

export function christmasIsOn(day = new Date()) {
  if (!christmasAvailable(day)) return false;
  try { return localStorage.getItem(STORE_KEY) !== 'off'; } catch { return true; }
}

export function setChristmas(on) {
  try {
    if (on) localStorage.removeItem(STORE_KEY); else localStorage.setItem(STORE_KEY, 'off');
  } catch { /* private mode: lasts until the page closes */ }
  applyChristmas();
}

/** Nights until Christmas Day (0 on the day itself), counting to the next one. */
export function sleepsUntilChristmas(day = new Date()) {
  const today = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
  let christmas = Date.UTC(day.getFullYear(), 11, 25);
  if (today > christmas) christmas = Date.UTC(day.getFullYear() + 1, 11, 25);
  return Math.round((christmas - today) / 86_400_000);
}

export function greeting(day = new Date()) {
  const month = day.getMonth() + 1, date = day.getDate();
  if (month === 1 && date <= 6) return 'Happy New Year';
  if (month === 12 && date >= 25) return date === 31 ? "Happy New Year's Eve" : 'Merry Christmas';
  const sleeps = sleepsUntilChristmas(day);
  return sleeps === 1 ? "It's Christmas Eve" : `${sleeps} Sleeps Until Christmas`;
}

// Whole phrases, so Noel Gallagher and Holiday by Green Day don't end up in the mix.
const CHRISTMAS = new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${[
  'christmas(?:sy|time)?', 'x-?mas', 'noël', 'the first noel', 'navidad', 'weihnacht\\p{L}*', 'yule(?:tide)?',
  'santa claus', 'santa baby', 'santa tell me', 'father christmas', 'rudolph', 'jingle bells?', 'jingle bell rock', 'mistletoe',
  'sleigh ride', 'frosty the snowman', 'let it snow', 'winter wonderland', 'silent night', 'o holy night', 'deck the halls?',
  'little drummer boy', 'carol of the bells', 'ding dong merrily', 'away in a manger', 'hark the herald', 'o come all ye faithful',
  'once in royal david', 'good king wenceslas', 'we three kings', 'god rest ye', 'fairytale of new york', 'stop the cavalry',
  'auld lang syne', 'nutcracker',
].join('|')})(?![\\p{L}\\p{N}])`, 'iu');

export function isChristmasSong(song) {
  const text = [song.title, song.album, song.genre].filter(Boolean).join(' | ').replace(/[’']/g, '').replace(/,/g, '');
  return CHRISTMAS.test(text);
}

// ── Pictures (drawn for this app) ─────────────────────────

export const santaHat = `<svg class="santa-hat" viewBox="0 0 64 48" aria-hidden="true">
  <path d="M9 36C11 17 24 5 39 8c9 2 15 10 17 22-5-7-9-10-14-11 5 5 7 10 8 17Z" fill="#d3202f"/>
  <path d="M39 8c9 2 15 10 17 22-5-7-9-10-14-11Z" fill="#a81524"/>
  <rect x="4" y="33" width="51" height="11" rx="5.5" fill="#fff"/><circle cx="57" cy="32" r="6" fill="#fff"/></svg>`;

const tree = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}">
  <path d="M0-60 15-36H8l15 22h-9L30 8H-30l16-22h-9L-8-36h-7Z"/><rect x="-4" y="8" width="8" height="9"/></g>`;

const trees = `<svg class="festive-scene" viewBox="0 0 360 120" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
  <circle cx="304" cy="30" r="13" fill="#fdf3d0" opacity=".9"/>
  <path d="M0 104Q90 74 190 96T360 84V120H0Z" fill="#fff" opacity=".16"/>
  ${tree(150, 92, 0.6, '#0e5a3c')}${tree(196, 92, 0.85, '#0b4f34')}${tree(262, 90, 1.05, '#0e5a3c')}${tree(322, 92, 0.75, '#0b4f34')}
  <path d="M262-27l2.6 5.600 6 .7-4.500 4.100 1.300 6-5.400-3.100-5.400 3.100 1.300-6-4.500-4.100 6-.7Z" transform="translate(0 52)" fill="#ffd45e"/>
  ${[[252, 70, '#ffd45e'], [271, 76, '#ff6b6b'], [259, 87, '#7cc7ff'], [278, 92, '#ffd45e'], [190, 74, '#ff6b6b'], [203, 85, '#ffd45e'], [317, 80, '#7cc7ff'], [328, 90, '#ff6b6b'], [146, 82, '#ffd45e'], [155, 91, '#7cc7ff']]
    .map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.300" fill="${c}"/>`).join('')}
  <path d="M0 112Q110 92 220 106T360 100V120H0Z" fill="#fff" opacity=".92"/></svg>`;

/** The countdown at the top of Home. `mix` is the Christmas Mix, if the library has one. */
export function christmasBanner({ mix, loading, esc, icon }) {
  const count = mix ? mix.librarySize : 0;
  const text = mix ? `${count} Christmas ${count === 1 ? 'song' : 'songs'} in your library, mixed fresh every day.`
    : loading ? 'Looking for Christmas songs in your library…'
      : 'Add some Christmas music to your server and a Christmas Mix will appear here.';
  return `<section class="festive-banner">${trees}
    <div class="festive-text"><h2>${esc(greeting())}</h2><p>${esc(text)}</p>
      ${mix ? `<div class="festive-actions">
        <button class="button" data-action="play-christmas">${icon('play')}<span>Play Christmas</span></button>
        <a class="button clear" href="#/mix/${encodeURIComponent(mix.id)}">See the Mix</a></div>` : ''}</div></section>`;
}

// ── Snow ──────────────────────────────────────────────────

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let canvas = null;
let frame = 0;
let flakes = [];

function newFlake(width, height, anywhere) {
  const depth = Math.random();  // near flakes are bigger and fall faster
  return { x: Math.random() * width, y: anywhere ? Math.random() * height : -6, r: 0.9 + depth * 2.1,
    fall: 14 + depth * 30, sway: 6 + Math.random() * 14, phase: Math.random() * 6.28, alpha: 0.35 + depth * 0.5 };
}

function resizeSnow() {
  if (!canvas) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  canvas.getContext('2d').setTransform(scale, 0, 0, scale, 0, 0);
  const count = Math.round(Math.min(90, (innerWidth * innerHeight) / 16_000));
  flakes = Array.from({ length: count }, () => newFlake(innerWidth, innerHeight, true));
}

function startSnow() {
  if (canvas || calm.matches || document.hidden) return;
  canvas = document.createElement('canvas');
  canvas.className = 'snow';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  resizeSnow();
  const context = canvas.getContext('2d');
  let last = performance.now();
  const draw = now => {
    frame = requestAnimationFrame(draw);
    if (now - last < 30) return;  // about 30 a second is plenty for snow
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    context.clearRect(0, 0, innerWidth, innerHeight);
    context.fillStyle = getComputedStyle(canvas).color;
    for (const f of flakes) {
      f.y += f.fall * dt;
      f.phase += dt * 0.8;
      if (f.y > innerHeight + 6) Object.assign(f, newFlake(innerWidth, innerHeight, false));
      context.globalAlpha = f.alpha;
      context.beginPath();
      context.arc(f.x + Math.sin(f.phase) * f.sway, f.y, f.r, 0, 6.2832);
      context.fill();
    }
  };
  frame = requestAnimationFrame(draw);
}

function stopSnow() {
  cancelAnimationFrame(frame);
  canvas?.remove();
  canvas = null;
}

/** Puts the decorations up or takes them down, to match the date and the setting. */
export function applyChristmas() {
  const on = christmasIsOn();
  document.documentElement.classList.toggle('christmas', on);
  if (on && !document.hidden && !calm.matches) startSnow(); else stopSnow();
}

export function startChristmas() {
  applyChristmas();
  addEventListener('resize', resizeSnow);
  document.addEventListener('visibilitychange', applyChristmas);
  calm.addEventListener('change', applyChristmas);
}
