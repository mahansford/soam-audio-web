// SPDX-License-Identifier: AGPL-3.0-or-later
// Applies the saved appearance (Automatic, Light or Dark) before the page draws, so it
// doesn't flash the other one first. Loaded as a plain script in <head>; main.js changes it.
(function () {
  var theme = null;
  try { theme = localStorage.getItem('soam.theme'); } catch (e) { /* private mode */ }
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
})();
