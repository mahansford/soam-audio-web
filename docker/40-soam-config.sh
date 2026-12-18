#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-or-later
# Runs at container start. Writes, into /tmp (so the container can be read-only):
#   /tmp/soam/config.js   settings for the web app (server name, whether a server is set)
#   /tmp/soam/proxy.conf  nginx: pass /rest/ through to SERVER_URL, so people only sign in
#                         with a username and password, and the browser never needs to reach
#                         the music server itself (it can stay on your LAN or docker network)
set -eu

js_string() {
  # Escape backslashes, double quotes and angle brackets for a JS string literal.
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/</\\u003c/g' -e 's/>/\\u003e/g'
}

mkdir -p /tmp/soam
: > /tmp/soam/proxy.conf

server_url=$(printf '%s' "${SERVER_URL:-}" | tr -d '[:space:]' | sed -e 's#/*$##' -e 's#/rest$##')
proxied=false

if [ -n "$server_url" ]; then
  case "$server_url" in
    http://*|https://*) ;;
    *) server_url="http://$server_url" ;;
  esac
  # Split into scheme://host[:port] and an optional path, e.g. https://example.com/navidrome
  origin=$(printf '%s' "$server_url" | sed -E 's#^(https?://[^/]+).*$#\1#')
  prefix=$(printf '%s' "$server_url" | sed -E 's#^https?://[^/]+##')
  case "$origin" in
    *[\;\{\}\"\'\ \$]*) echo "soam: SERVER_URL has characters it can't contain: $SERVER_URL" >&2; exit 1 ;;
  esac
  case "$prefix" in
    *[\;\{\}\"\'\ \$]*) echo "soam: SERVER_URL has characters it can't contain: $SERVER_URL" >&2; exit 1 ;;
  esac

  # Look the server up when a request comes in, not once at start-up, so nginx still starts
  # while the music server's container is down, and follows it if its address changes.
  resolver=$(awk '/^nameserver/ { print $2; exit }' /etc/resolv.conf 2>/dev/null || true)
  case "$resolver" in
    "") resolver="127.0.0.11" ;;
    *:*) resolver="[$resolver]" ;;
  esac

  cat > /tmp/soam/proxy.conf <<PROXY
# Generated at container start from SERVER_URL.
location /rest/ {
    resolver $resolver valid=30s;
    set \$soam_upstream "$origin";
    rewrite ^/rest/(.*)\$ $prefix/rest/\$1 break;
    proxy_pass \$soam_upstream;

    # Requests carry the sign-in token, so keep them out of the container's log.
    access_log off;

    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_ssl_server_name on;

    # Stream audio as it arrives, allow seeking, and don't cut long songs off.
    proxy_buffering off;
    proxy_request_buffering off;
    proxy_read_timeout 1h;
    proxy_send_timeout 1h;

    # The server's own cookies and headers stay with the server.
    proxy_hide_header Set-Cookie;
    proxy_hide_header Access-Control-Allow-Origin;
}
PROXY
  proxied=true
fi

# Christmas decorations: "auto" (1 December to 6 January), "on" (all year) or "off".
case "$(printf '%s' "${CHRISTMAS:-auto}" | tr '[:upper:]' '[:lower:]')" in
  off|false|no|0) christmas=off ;;
  on|true|yes|1) christmas=on ;;
  *) christmas=auto ;;
esac

# The browser only talks to this container when it's passing requests through; otherwise
# it has to reach whichever server someone types in.
if [ "$proxied" = true ]; then
  remote="'self'"
else
  remote="'self' https: http:"
fi
cat > /tmp/soam/headers.conf <<HEADERS
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src $remote data: blob:; media-src $remote blob:; connect-src $remote; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" always;
HEADERS

cat > /tmp/soam/config.js <<CONFIG
/* Generated at container start from environment variables. */
window.SOAM_CONFIG = {
  proxied: $proxied,
  serverName: "$(js_string "${SERVER_NAME:-}")",
  sourceUrl: "$(js_string "${SOURCE_URL:-}")",
  websiteUrl: "$(js_string "${WEBSITE_URL:-}")",
  testflightUrl: "$(js_string "${TESTFLIGHT_URL:-}")",
  christmas: "$christmas",
  version: "$(js_string "${APP_VERSION:-}")"
};
CONFIG

if [ "$proxied" = true ]; then
  echo "soam: passing /rest/ through to $origin$prefix"
else
  echo "soam: SERVER_URL not set, so the sign-in page asks for a server address"
fi
