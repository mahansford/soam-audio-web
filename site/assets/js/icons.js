// SPDX-License-Identifier: AGPL-3.0-or-later
// Line icons drawn for this app on a 24-point grid (stroke icons use currentColor).

const stroke = body => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const fill = body => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;

export const icons = {
  home: stroke('<path d="M3.5 10.5 12 3.8l8.5 6.7"/><path d="M5.5 9v11h4.5v-6h4v6h4.5V9"/>'),
  sparkles: stroke('<path d="M10 3.5c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6Z"/><path d="M18 14.5c.3 1.8 1.2 2.7 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.3 2.7-1.2 3-3Z"/>'),
  clock: stroke('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  stack: stroke('<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M6 5h12M8 2.5h8"/>'),
  mic: stroke('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
  list: stroke('<path d="M4 6h11M4 11h11M4 16h7"/><circle cx="17.5" cy="17" r="2.5"/><path d="M20 17V8.5l-2.5.8"/>'),
  heart: stroke('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z"/>'),
  heartFill: fill('<path d="M12 20.6c-.2 0-.4 0-.5-.1C11.1 20.2 3.7 15.7 3.7 9.8a5 5 0 0 1 8.3-3.6 5 5 0 0 1 8.3 3.6c0 5.9-7.4 10.4-7.8 10.7-.1.1-.3.1-.5.1Z"/>'),
  plus: stroke('<path d="M12 5v14M5 12h14"/>'),
  tag: stroke('<path d="M4 4.5h7.5l8 8a1.8 1.8 0 0 1 0 2.500l-5 5a1.8 1.8 0 0 1-2.500 0l-8-8Z"/><circle cx="8.500" cy="9" r="1.300"/>'),
  menu: stroke('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  play: fill('<path d="M7.5 4.6v14.8c0 .8.9 1.3 1.6.9l12-7.4c.6-.4.6-1.4 0-1.8l-12-7.4c-.7-.4-1.6.1-1.6.9Z"/>'),
  pause: fill('<rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/>'),
  back: fill('<path d="M11.5 6.2v11.6c0 .7-.8 1.1-1.4.7L2.9 12.7a.85.85 0 0 1 0-1.4l7.2-5.8c.6-.4 1.4 0 1.4.7Z"/><path d="M21.5 6.2v11.6c0 .7-.8 1.1-1.4.7l-7.2-5.8a.85.85 0 0 1 0-1.4l7.2-5.8c.6-.4 1.4 0 1.4.7Z"/>'),
  forward: fill('<path d="M2.5 6.2v11.6c0 .7.8 1.1 1.4.7l7.2-5.8a.85.85 0 0 0 0-1.4L3.9 5.5c-.6-.4-1.4 0-1.4.7Z"/><path d="M12.5 6.2v11.6c0 .7.8 1.1 1.4.7l7.2-5.8a.85.85 0 0 0 0-1.4l-7.2-5.8c-.6-.4-1.4 0-1.4.7Z"/>'),
  shuffle: stroke('<path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M3 17h3.5c1.8 0 3-1.6 4.1-3.6M13.4 9.6C14.5 8.2 15.7 7 17.5 7H21"/><path d="m18.5 4.5 2.5 2.5-2.5 2.5M18.5 14.5l2.5 2.5-2.5 2.5"/>'),
  repeat: stroke('<path d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7H20M17 4l3 3-3 3M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5H4M7 20l-3-3 3-3"/>'),
  repeatOne: stroke('<path d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7H20M17 4l3 3-3 3M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5H4M7 20l-3-3 3-3"/><path d="M11.2 10.6 12.6 10v4.4" stroke-width="1.5"/>'),
  quote: stroke('<path d="M4 5.5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z"/><path d="M9 9.5v2.5M9 9.5h-.5M15 9.5v2.5M15 9.5h-.5" stroke-width="2.2"/>'),
  upNext: stroke('<path d="M8.5 6h12M8.5 12h12M8.5 18h12"/><circle cx="4" cy="6" r=".6" fill="currentColor"/><circle cx="4" cy="12" r=".6" fill="currentColor"/><circle cx="4" cy="18" r=".6" fill="currentColor"/>'),
  server: stroke('<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M7.5 7.5h.01M7.5 16.5h.01" stroke-width="2.4"/>'),
  search: stroke('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>'),
  chevronLeft: stroke('<path d="m14.5 5-7 7 7 7"/>'),
  chevronRight: stroke('<path d="m9.5 5 7 7-7 7"/>'),
  chevronDown: stroke('<path d="m5 9 7 7 7-7"/>'),
  ellipsis: fill('<circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/>'),
  refresh: stroke('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.5H15"/>'),
  expand: stroke('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>'),
  waveform: stroke('<path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/>'),
  infinity: stroke('<path d="M12 12c-2-2.7-3.6-4-5.5-4a4 4 0 0 0 0 8c1.9 0 3.5-1.3 5.5-4Zm0 0c2 2.7 3.6 4 5.5 4a4 4 0 0 0 0-8c-1.9 0-3.5 1.3-5.5 4Z"/>'),
  sun: stroke('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  auto: stroke('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor"/>'),
  snowflake: stroke('<path d="M12 2.5v19M3.8 7.25l16.400 9.500M20.200 7.250 3.800 16.750M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500M4 11l3.400-.9-.9-3.400M20 13l-3.400.9.9 3.400M20 11l-3.400-.9.9-3.400M4 13l3.400.9-.9 3.400"/>'),
  moon: stroke('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>'),
  radio: stroke('<circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M5.3 5.3a9.5 9.5 0 0 0 0 13.4M18.7 5.3a9.5 9.5 0 0 1 0 13.4"/>'),
  note: stroke('<path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  disc: stroke('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/>'),
  volume: stroke('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  volumeOff: stroke('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
  close: stroke('<path d="M6 6l12 12M18 6 6 18"/>'),
  signOut: stroke('<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16.5 5.5 12 10 7.5M5.5 12H15"/>'),
  settings: stroke('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2 1.2M17.8 15.3l2 1.2M4.2 16.5l2-1.2M17.8 8.7l2-1.2"/><circle cx="12" cy="12" r="6.8"/>'),
  warning: stroke('<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.5M12 17.2v.1"/>'),
  lock: stroke('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'),
};

export const icon = (name, cls = '') => `<span class="icon ${cls}">${icons[name] || ''}</span>`;
