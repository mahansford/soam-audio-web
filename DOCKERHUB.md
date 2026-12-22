<p align="center">
  <img src="https://raw.githubusercontent.com/mahansford/soam-audio-web/main/site/assets/img/icon-512.png" width="128" height="128" alt="SoAm Audio icon">
</p>

<h1 align="center">SoAm Audio for the web</h1>

<p align="center">
  <b>Your Navidrome music library in the browser, with the look of the SoAm Audio Mac app.</b><br>
  Set your server once in the container, and sign in with just a username and password.
</p>

<p align="center">
  <a href="https://audio.soam.uk">Website</a> ·
  <a href="https://testflight.apple.com/join/PgDv5aXB">iPhone, iPad &amp; Apple TV beta (TestFlight)</a> ·
  <a href="https://github.com/mahansford/soam-audio-web">Source on GitHub</a> ·
  <a href="https://github.com/mahansford/soam-audio-web/issues">Issues</a>
</p>

![The SoAm Audio web player: Home](https://raw.githubusercontent.com/mahansford/soam-audio-web/main/docs/home.png)

## What it is

A web music player for **Navidrome** (or any Subsonic-compatible server), in one small,
unprivileged nginx container. No build step, no tracking, nothing loaded from other sites.

- **Home**: Jump Back In, Made for You, Quick Picks, Recently Played and Added, Most Played, Loved
- **Made for You**: daily mixes from your whole library — decades, genres, Heavy Rotation, Discovery
- **Albums, Artists, Songs, Genres, Favourites** and search as you type
- **Playlists**: make, fill, reorder, rename and delete them
- **Gapless playback** (Safari still leaves a short gap)
- **Queue** with shuffle, repeat, drag to reorder and **Keep Playing**
- **Synced lyrics**, full-window **Now Playing**, sleep timer, media keys
- Light and dark appearance (automatic, or pick one); works on phones too
- At Christmas: snow, fairy lights, a countdown and a Christmas Mix from your own library

| | |
|---|---|
| ![An album](https://raw.githubusercontent.com/mahansford/soam-audio-web/main/docs/album.png) | ![Now Playing](https://raw.githubusercontent.com/mahansford/soam-audio-web/main/docs/now-playing.png) |
| ![Made for You mixes](https://raw.githubusercontent.com/mahansford/soam-audio-web/main/docs/mixes.png) | ![Dark appearance](https://raw.githubusercontent.com/mahansford/soam-audio-web/main/docs/home-dark.png) |

## Quick start

```bash
docker run -d --name soam-audio-web --restart unless-stopped \
  -p 8090:8080 --read-only --tmpfs /tmp \
  -e SERVER_URL="http://192.168.1.20:4533" \
  -e SERVER_NAME="Home Music" \
  hansford909/soam-audio-web:latest
```

Open `http://<your-server>:8090` and sign in with your Navidrome username and password.

### Docker Compose, next to Navidrome

```yaml
services:
  navidrome:
    image: deluan/navidrome:latest
    # … your usual Navidrome settings …

  soam-audio-web:
    image: hansford909/soam-audio-web:latest
    container_name: soam-audio-web
    restart: unless-stopped
    ports:
      - "8090:8080"
    environment:
      SERVER_URL: "http://navidrome:4533"
      SERVER_NAME: "Home Music"
    read_only: true
    tmpfs:
      - /tmp
    security_opt:
      - no-new-privileges:true
```

The browser only talks to this container; nginx passes the Subsonic API through to your
server, so Navidrome doesn't need to be reachable from outside.

## Settings

| Variable | Default | What it does |
|---|---|---|
| `SERVER_URL` | *(empty)* | Your Navidrome / Subsonic server **as this container reaches it** (`http://navidrome:4533`, `http://192.168.1.20:4533`, `https://music.example.com`). Empty: the sign-in page asks for an address, and the browser connects to it directly. |
| `SERVER_NAME` | *(empty)* | A friendly name shown on the sign-in page and in the sidebar. |
| `WEBSITE_URL` | `https://audio.soam.uk` | The SoAm Audio website, linked from the sign-in page. Empty hides it. |
| `TESTFLIGHT_URL` | the SoAm Audio beta | The apps' TestFlight link, shown on the sign-in page. Empty hides it. |
| `SOURCE_URL` | this project on GitHub | Where your copy's source is (AGPL). Set it to your fork if you change the code. |
| `CHRISTMAS` | `auto` | Decorations and a Christmas Mix: `auto` (1 December to 6 January), `on` or `off`. |

- Port **8080** inside the container. Health check: `GET /healthz`.
- Runs as an unprivileged user with a read-only filesystem: give it `--tmpfs /tmp`.
- Behind a reverse proxy, serve it at the root of a (sub)domain over HTTPS, with
  response buffering off for streaming.

## Signing in

Sign in with your **Navidrome account** — there are no separate users. The password never
leaves the browser and is never stored: each request carries a salted token made from it.
API keys (Navidrome 0.65+) and encoded passwords (for LDAP) are supported too.

## Tags

- `latest` — the newest release
- `x.y.z` — a specific version

Images are built for `linux/amd64` and `linux/arm64`.

## Licence

Free software under the **GNU Affero General Public License v3.0 or later**. The source, full
documentation and issue tracker are on [GitHub](https://github.com/mahansford/soam-audio-web).

SoAm Audio is also on iPhone, iPad, CarPlay and Apple TV:
[audio.soam.uk](https://audio.soam.uk) · [join the TestFlight beta](https://testflight.apple.com/join/PgDv5aXB).
