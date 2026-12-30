# SPDX-License-Identifier: AGPL-3.0-or-later
# SoAm Audio for the web: the player as static files, served by unprivileged nginx, which
# also passes /rest/ through to your Navidrome (or Subsonic) server set in SERVER_URL.
FROM nginxinc/nginx-unprivileged:1.27-alpine

LABEL org.opencontainers.image.title="SoAm Audio Web" \
      org.opencontainers.image.description="Web player for Navidrome and Subsonic servers, in the style of the SoAm Audio Mac app"

# The version shown on the sign-in page; the publish workflow sets it from the git tag.
ARG APP_VERSION=dev

# Settings the Unraid template (or `docker run -e`) can change. No rebuild needed.
ENV SERVER_URL="" \
    SERVER_NAME="" \
    WEBSITE_URL="https://audio.soam.uk" \
    TESTFLIGHT_URL="https://testflight.apple.com/join/PgDv5aXB" \
    SOURCE_URL="https://github.com/mahansford/soam-audio-web" \
    CHRISTMAS="auto" \
    APP_VERSION="${APP_VERSION}"

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker/40-soam-config.sh /docker-entrypoint.d/40-soam-config.sh
COPY site/ /usr/share/nginx/html/
COPY LICENSE /usr/share/nginx/html/LICENSE

USER root

# Stamp CSS, JS and image links with a hash of their contents (app.css?v=1a2b3c4d), so browsers fetch
# the new file the moment it changes, however long they cache assets. Modules import each
# other by relative path, so they're stamped with one hash of the whole folder.
RUN cd /usr/share/nginx/html \
 && find assets/img -type f | while read -r img; do \
      v=$(md5sum "$img" | cut -c1-10); \
      sed -i "s#/$img\"#/$img?v=$v\"#g" index.html assets/manifest.json assets/js/*.js; \
    done \
 && css=$(md5sum assets/app.css | cut -c1-10) \
 && js=$(cat assets/js/*.js | md5sum | cut -c1-10) \
 && sed -i -e "s#/assets/app.css\"#/assets/app.css?v=$css\"#" \
           -e "s#/assets/js/main.js\"#/assets/js/main.js?v=$js\"#" \
           -e "s#/assets/js/theme.js\"#/assets/js/theme.js?v=$js\"#" index.html \
 && sed -i -E "s#from '\./([a-z0-9]+)\.js'#from './\1.js?v=$js'#g" assets/js/*.js

RUN chmod 0755 /docker-entrypoint.d/40-soam-config.sh
USER nginx

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
