<p align="center">
  <img src="site/assets/img/icon-512.png" width="128" height="128" alt="SoAm Audio icon">
</p>

<h1 align="center">SoAm Audio for the web</h1>

<p align="center">
  <b>Your Navidrome music library in the browser, with the look of the SoAm Audio Mac app.</b><br>
  One small Docker container. Set your server once, and sign in with just a username and password.
</p>

<p align="center">
  <a href="https://hub.docker.com/r/hansford909/soam-audio-web"><img alt="Docker Hub" src="https://img.shields.io/docker/v/hansford909/soam-audio-web?label=docker%20hub&sort=semver"></a>
  <a href="https://hub.docker.com/r/hansford909/soam-audio-web"><img alt="Docker pulls" src="https://img.shields.io/docker/pulls/hansford909/soam-audio-web"></a>
  <a href="LICENSE"><img alt="Licence: AGPL v3" src="https://img.shields.io/badge/licence-AGPL--3.0-blue"></a>
</p>

<p align="center">
  <a href="https://audio.soam.uk">Website</a> ·
  <a href="https://testflight.apple.com/join/PgDv5aXB">iPhone, iPad &amp; Apple TV beta (TestFlight)</a> ·
  <a href="https://hub.docker.com/r/hansford909/soam-audio-web">Docker Hub</a>
</p>

![The SoAm Audio web player: Home](docs/home.png)

A web music player for your self-hosted **Navidrome** server (or any Subsonic-compatible
server), with the look and feel of the SoAm Audio Mac app: a translucent sidebar, album
shelves, track tables, a floating glass player bar, an Up Next and Lyrics panel, and a
full-window Now Playing with blurred artwork.

| | |
|---|---|
| ![An album](docs/album.png) | ![Now Playing](docs/now-playing.png) |
| ![Made for You mixes](docs/mixes.png) | ![Dark appearance](docs/home-dark.png) |

- No build step, no frameworks, no web fonts, no analytics, nothing loaded from other sites
- Plain HTML, CSS and JavaScript modules: what the container serves *is* the source
- Free software under the [GNU Affero General Public License v3](#licence)

SoAm Audio is also on **iPhone, iPad, CarPlay and Apple TV**: see
[audio.soam.uk](https://audio.soam.uk), or [join the TestFlight beta](https://testflight.apple.com/join/PgDv5aXB).

---

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Settings](#settings)
- [How signing in works](#how-signing-in-works)
- [Putting it on Unraid](#putting-it-on-unraid)
- [Behind a reverse proxy (HTTPS)](#behind-a-reverse-proxy-https)
- [Without SERVER_URL: connecting to any server](#without-server_url-connecting-to-any-server)
- [Using it](#using-it)
- [Privacy and security](#privacy-and-security)
- [Development](#development)
- [Project layout](#project-layout)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [Licence](#licence)

---

## Features

**Library**
- **Home**: Jump Back In (carry on where you stopped), Made for You, Quick Picks, Recently
  Played, Recently Added, Most Played, Loved Albums and Rediscover
- **Made for You**: daily mixes made in your browser from your whole library: decades
  (with genre sub-mixes like "80s Pop"), Heavy Rotation, Favourites, Discovery, Recently Added
  and your top genres. Seeded by the date, so a day's mixes stay the same until tomorrow.
- **Albums** (sort by title, artist, recently added, recently played, most played or random,
  loading more as you scroll), **Artists**, **Songs**, **Genres**, **Recently Added**, and
  **Favourites** with your loved songs, albums and artists
- **Playlists**: make them, add songs, albums or the whole queue, drag to reorder, rename and
  delete. Yours are listed in the sidebar
- **Search** as you type, across artists, albums and songs
- Album pages washed in the cover's colours, with more by the same artist
- Artist pages with a biography, top songs and similar artists, when your server has them
- **Artist Radio**: an artist and others in the same genres

**Playing**
- Queue with Play Next, Add to Queue, shuffle, repeat (all / one), and drag to reorder Up Next
- **Gapless playback**: the next song is loaded early and starts as the last one ends (Safari
  still leaves a short gap)
- **Keep Playing**: when the queue ends, more music like it (similar songs from your server)
- **Lyrics**: synced lyrics that follow the song (click a line to jump to it) when your
  server has them (OpenSubsonic `getLyricsBySongId`), plain lyrics otherwise
- Full-window **Now Playing** with a sleep timer and the file's format and bit rate
- Love songs, albums and artists (stars on the server)
- Scrobbles plays to your server, so Recently Played and Most Played stay up to date
- Media keys and the system's Now Playing controls (Media Session API)
- Streaming quality: original files, or converted to MP3 at 96 – 320 kbps by the server
- Remembers the queue and position between visits

**Looks**
- Light and dark appearance: follows the system, or pick Light or Dark with the switch at the bottom of the sidebar (remembered in this browser)
- At Christmas: snow, fairy lights, a countdown, and a Christmas Mix made from your library. Each person can take the decorations down in the server menu, and there's no snow if your system asks for reduced motion
- Made for phones too: tabs along the bottom, big buttons, and Add to Home Screen

---

## Quick start

The image is on Docker Hub as
[`hansford909/soam-audio-web`](https://hub.docker.com/r/hansford909/soam-audio-web)
(`linux/amd64` and `linux/arm64`):

```bash
docker run -d --name soam-audio-web --restart unless-stopped -p 8090:8080 --read-only --tmpfs /tmp -e SERVER_URL="http://192.168.1.20:4533" hansford909/soam-audio-web:latest
```

Or with Docker Compose:

```yaml
services:
  soam-audio-web:
    image: hansford909/soam-audio-web:latest
    container_name: soam-audio-web
    restart: unless-stopped
    ports:
      - "8090:8080"
    environment:
      SERVER_URL: "http://192.168.1.20:4533"   # your Navidrome, as the container reaches it
      SERVER_NAME: "Home Music"                 # optional
    read_only: true
    tmpfs:
      - /tmp
    security_opt:
      - no-new-privileges:true
```

then:

```bash
docker compose up -d
```

and open <http://localhost:8090>.

To build the image yourself instead, use `build: .` in place of `image:` (this folder's
`docker-compose.yml` does), or `docker build -t soam-audio-web .`.

### Running next to Navidrome

If Navidrome runs in Docker on the same machine, put both on one network and use the
container's name as the address:

```yaml
services:
  navidrome:
    image: deluan/navidrome:latest
    # … your usual Navidrome settings …

  soam-audio-web:
    image: hansford909/soam-audio-web:latest
    ports:
      - "8090:8080"
    environment:
      SERVER_URL: "http://navidrome:4533"
    read_only: true
    tmpfs:
      - /tmp
```

Navidrome itself then doesn't need to be reachable from outside at all: the web player
passes requests through to it.

---

## Settings

Environment variables (Unraid template fields, `-e`, or compose). No rebuild needed: restart
the container after changing them.

| Variable | What it does |
|---|---|
| `SERVER_URL` | Your Navidrome or Subsonic server, **as this container reaches it**: a LAN address (`http://192.168.1.20:4533`), a container name on the same Docker network (`http://navidrome:4533`), or a public address (`https://music.example.com`). A path is fine (`https://example.com/navidrome`); a trailing `/rest` is ignored. Set it, and the sign-in page asks only for a username and password. Leave it empty, and the sign-in page asks for a server address too (see [below](#without-server_url-connecting-to-any-server)). |
| `SERVER_NAME` | Optional. A friendly name for the server, shown on the sign-in page and at the bottom of the sidebar. Without it, the sidebar shows the site's address. |
| `WEBSITE_URL` | The SoAm Audio website, linked from the sign-in page and the server menu. Defaults to <https://audio.soam.uk>; empty hides it. |
| `TESTFLIGHT_URL` | The SoAm Audio apps' TestFlight beta, linked from the sign-in page and the server menu. Defaults to the public beta link; empty hides it. |
| `SOURCE_URL` | Where people can get the source of the copy you run. Linked from the sign-in page and the server menu. Defaults to this project on GitHub; if you run a modified copy, set it to your fork. See [Licence](#licence). |
| `CHRISTMAS` | Christmas decorations and the Christmas Mix: `auto` (the default, 1 December to 6 January), `on` (all year) or `off`. |
| `APP_VERSION` | Optional. The version shown on the sign-in page. |

The container listens on port **8080** inside; map it to whatever you like outside.
It runs as an unprivileged user and works with a read-only filesystem (it writes its
generated settings to `/tmp`, so give it a `tmpfs` there as above).

Health check: `GET /healthz` answers `ok`.

---

## How signing in works

With `SERVER_URL` set:

1. The browser only ever talks to this container. nginx passes everything under `/rest/`
   (the Subsonic API: library, streaming, cover art) through to your server.
2. You sign in with your **Navidrome username and password**, the same ones you use for
   Navidrome itself. There are no separate accounts: whoever can sign in to your server can
   use the web player, and sees their own favourites, playlists and play counts.
3. The password never leaves the browser and is never stored. The browser makes a random
   salt and sends `md5(password + salt)` as a token, as the Subsonic API asks; that token and
   salt are what's kept (in local storage with **Keep me signed in**, otherwise only until the
   tab closes).
4. **Sign Out** (click the server name at the bottom of the sidebar) forgets them.

**Sign In With** offers the same choices as the apps:

| Choice | When to use it |
|---|---|
| Password (Secure Token) | Recommended, and the default. |
| API Key | Navidrome 0.65 or later. Create a key under your user menu → *Players & API keys*. No password needed, and you can revoke the key at any time. |
| Password (Sent Encoded) | For servers or proxies that can't check tokens, such as accounts that sign in through LDAP. The password is hex-encoded, not encrypted, so only use it over HTTPS. |

If the password is changed on the server, the next visit goes back to the sign-in page.

---

## Putting it on Unraid

Once it's listed in **Community Apps**, search the Apps tab for *SoAm Audio*, click
Install, fill in **Music Server** (`SERVER_URL`), and you're done. Until then:

### A. From Docker Hub (simplest)

Docker → **Add Container**, Repository `hansford909/soam-audio-web:latest`, map port 8080 to
the port you want, add the variable `SERVER_URL`, and under *Extra Parameters* put
`--read-only --tmpfs /tmp`. Or use the template in `templates/soam-audio-web.xml`, which has all
of this filled in.

### B. Compose Manager (build it yourself)

1. Install **Compose Manager** from Community Applications.
2. Copy this folder to the server, e.g. `/mnt/user/appdata/soam-audio-web`.
3. Docker tab → **Add New Stack** → name it `soam-audio-web` → set the stack folder to that path.
4. Set `SERVER_URL` (and `SERVER_NAME`) in `docker-compose.yml`, then **Compose Up**.

To update, copy the new files over and **Compose Up** again (it rebuilds).

### C. Build on another computer, load the image on Unraid

```bash
./build.sh
```

This builds for Unraid's x86-64 processor and writes `soam-audio-web.tar.gz`. Copy it to the
server (e.g. into `/mnt/user/appdata/`), then in the Unraid terminal:

```bash
docker load -i /mnt/user/appdata/soam-audio-web.tar.gz
```

Then copy `templates/soam-audio-web.xml` to
`/boot/config/plugins/dockerMan/templates-user/my-soam-audio-web.xml` and add it from
Docker → **Add Container** → Template. Fill in **Music Server** (`SERVER_URL`).

---

## Behind a reverse proxy (HTTPS)

Put the web player behind your usual reverse proxy (SWAG, Nginx Proxy Manager, Traefik,
Caddy, Cloudflare Tunnel) like any other web app, pointing at port 8080 of the container.
Use HTTPS for anything reachable from outside your home: passwords become tokens, but the
tokens still travel with every request.

A few things to know:

- **Serve it at the root of a (sub)domain**, e.g. `https://music.example.com/`. It isn't
  built to live under a path like `https://example.com/music/`.
- **Don't buffer or time out streams.** In nginx-based proxies, for the web player's location:
  `proxy_buffering off;` and a long `proxy_read_timeout` (an hour is plenty).
- If your proxy adds its own `Content-Security-Policy`, let the container's through instead.
- Single sign-on in front of the web player (Authelia, Authentik, Cloudflare Access) works for
  getting *to* the page; people then still sign in with their Navidrome account.

---

## Without SERVER_URL: connecting to any server

Leave `SERVER_URL` empty and the sign-in page asks for a **Server Address** as well, so one
copy can be used with any server. In this mode the browser talks to the music server
directly, so:

- The server must be reachable from the browser (not just from the container).
- The server must allow requests from the web player's address (CORS). Many servers,
  Navidrome included, allow this for the Subsonic API; if yours doesn't, use `SERVER_URL`.
- A page served over HTTPS can't use a server on plain `http://` (browsers block "mixed
  content"), apart from `localhost`.

The Content-Security-Policy is looser in this mode (it has to allow any server's address);
with `SERVER_URL` set, the page can only talk to its own origin.

---

## Using it

### Mouse

- Click a song to select it; **double-click** (or press Return) to play from there.
  ⌘/Ctrl-click and Shift-click select several. Right-click or ⋯ for Play Next, Add to Queue,
  Love, Go to Album and Go to Artist (on several selected songs, they apply to all of them).
- Hover a song for its play button and heart.
- Right-click an album or mix cover for Play, Shuffle, Play Next and Add to Queue.
- Click the artwork in the player bar for full-window Now Playing.
- In Up Next: double-click to play, drag to reorder, hover for ✕ to remove,
  ∞ turns Keep Playing on and off.

### Keyboard

| Key | Does |
|---|---|
| Space | Play / pause |
| ⌘/Ctrl → and ← | Next / previous song |
| ⌘/Ctrl F | Search |
| ⌘/Ctrl R | Refresh the page you're on |
| Return | Play the selected song |
| Delete | Remove the selected songs from Up Next |
| Esc | Close Now Playing or a menu; clear the selection |

Media keys on your keyboard, headphones and the system's Now Playing controls work too.

### Browser support

Current Safari, Chrome, Edge and Firefox on macOS, Windows, Linux, iOS and Android. What a
browser can play depends on the browser: FLAC and Opus play in all current ones; if some files
don't, choose a streaming quality other than *Original* (server menu → Playback Settings) and
your server converts them to MP3.

Browsers only start sound after you click something on the page, so a queue remembered from
last time waits for you to press Play.

---

## Privacy and security

- Nothing is sent anywhere but your music server: no analytics, no fonts or scripts from
  other sites, no error reporting.
- What's kept in the browser: the sign-in token and salt (or API key), your queue, Jump Back
  In, today's mixes, and a few preferences, all in local storage for this site.
  **Sign Out** removes the sign-in; clearing the site's data removes the rest.
- The container sends `X-Content-Type-Options`, `Referrer-Policy: no-referrer`,
  `X-Frame-Options: DENY`, a `Permissions-Policy` and a `Content-Security-Policy`
  (`script-src 'self'`, and with `SERVER_URL` set, everything else `'self'` too).
- nginx drops the music server's cookies and CORS headers on the way through.
- The container runs as an unprivileged user, works read-only, and needs no volumes.

Found a security problem? Please report it privately (see the repository's security
policy or contact the maintainers) rather than in a public issue.

---

## Development

There's no build step. Edit the files in `site/` and reload.

The quickest way to work on it is to serve `site/` with any static server and use the
sign-in page's **Server Address** field (`site/config.js` is the "no SERVER_URL" default):

```bash
python3 -m http.server 8090 --directory site
```

Then open <http://localhost:8090> and connect to your server (it has to allow CORS, as
above). To work exactly as the container does, build and run it locally:

```bash
SERVER_URL=http://192.168.1.20:4533 ./build.sh --local
```

which serves on <http://localhost:8090>.

When the image is built, the CSS and JavaScript links are stamped with a hash of their
contents (`app.css?v=…`), so browsers fetch new versions straight away while caching
assets for a long time otherwise.

### Code tour

- `api.js`: the Subsonic / OpenSubsonic API and the signed-in session
- `md5.js`: MD5 for the Subsonic token (browsers' Web Crypto has no MD5)
- `player.js`: the queue, two `<audio>` players for gapless, Keep Playing, scrobbling, Jump Back In, media keys
- `mixes.js`: Made for You and Artist Radio, and the poster covers' wording
- `views.js`: the pages
- `playlists.js`: making, filling and changing playlists
- `backdrop.js`: the wash of colour behind album pages and Now Playing
- `ui.js`: shared pieces (artwork, cards, shelves, the track table, menus, sheets)
- `main.js`: sign-in, the window, routing, the player bar, Up Next, Lyrics, Now Playing,
  clicks and keys
- `icons.js`: the line icons, drawn for this project

Pages are built as HTML strings, with every value from the server escaped by `esc()`; clicks
are handled once for the whole page through `data-action` attributes.

---

## Project layout

```
site/                   The web app (served as-is)
  index.html
  config.js             Default settings when served without Docker
  assets/app.css        All the styles
  assets/js/            The app, as JavaScript modules (see Code tour)
  assets/img/           App icon and favicons
nginx/default.conf      nginx: security headers, caching, /healthz, the app's routes
docker/40-soam-config.sh
                        Runs at container start: writes config.js, the /rest/ proxy and the
                        Content-Security-Policy from the environment variables
templates/              Unraid container template (Community Apps)
ca_profile.xml          Unraid Community Apps profile
docs/                   Screenshots
DOCKERHUB.md            The description shown on Docker Hub
.github/workflows/      Publishes the image and description to Docker Hub
Dockerfile, docker-compose.yml, build.sh
LICENSE                 GNU AGPL v3
```

---

## Troubleshooting

**"The music server isn't answering"** – nginx can't reach `SERVER_URL`. Check the address
from inside the container:

```bash
docker exec soam-audio-web wget -qO- "http://192.168.1.20:4533/rest/ping?f=json"
```

Container names only resolve when both containers share a Docker network. The container's
log shows which address it's using:

```bash
docker logs soam-audio-web
```

**"Wrong username or password"** – the same details you use for Navidrome's own web page.
For LDAP accounts choose *Password (Sent Encoded)*.

**Songs won't play, or stop partway** – try a streaming quality other than *Original* (the
browser may not play that file type); behind a reverse proxy, turn off buffering and raise
the read timeout (see above).

**No Made for You mixes** – mixes need a library with enough songs with years, genres and
play counts. The first visit each day reads the whole library to make them, which can take a
moment on very large libraries.

**No lyrics** – lyrics come from your server: embedded in the files, or `.lrc` files next to
them, as Navidrome supports.

---

## Contributing

Issues and pull requests are welcome. Please keep to the spirit of the project:

- No build step and no runtime dependencies; plain HTML, CSS and JavaScript modules.
- Nothing loaded from other sites, and no tracking of any kind.
- Match the existing look: the Mac app is the reference.
- Contributions are accepted under the same licence (AGPL-3.0-or-later).

---

## Licence

Copyright © 2026 the SoAm Audio for the web contributors.

This program is free software: you can redistribute it and/or modify it under the terms of
the **GNU Affero General Public License** as published by the Free Software Foundation,
either version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but **without any warranty**;
without even the implied warranty of merchantability or fitness for a particular purpose. See
the GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License along with this
program, in [`LICENSE`](./LICENSE). If not, see <https://www.gnu.org/licenses/>.

The source is at <https://github.com/mahansford/soam-audio-web>.

**If you run a modified copy for other people to use over a network**, the AGPL asks you to
offer them its source. Set `SOURCE_URL` to where your version lives, and the sign-in page and
server menu will link to it.

The names "SoAm" and "SoAm Audio" and the app icon identify the original project and aren't
licensed for use by forks under the AGPL; if you publish a modified version, please give it
your own name and icon.

Navidrome and Subsonic are the trademarks of their respective owners; this project isn't
affiliated with either.
