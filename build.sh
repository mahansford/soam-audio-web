#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-or-later
# Build the web player image for Unraid (x86-64) and save it as a file you can copy over.
#   ./build.sh            -> soam-audio-web.tar.gz
#   ./build.sh --local    -> build for this Mac only and run it on http://localhost:8090
#                            (SERVER_URL=http://host.docker.internal:4533 ./build.sh --local)
set -eu
cd "$(dirname "$0")"
IMAGE=soam-audio-web:latest

if [ "${1:-}" = "--local" ]; then
  docker build -t "$IMAGE" .
  docker rm -f soam-audio-web >/dev/null 2>&1 || true
  docker run -d --name soam-audio-web -p 8090:8080 --read-only --tmpfs /tmp \
    -e SERVER_URL="${SERVER_URL:-}" -e SERVER_NAME="${SERVER_NAME:-}" "$IMAGE"
  echo "Running at http://localhost:8090"
  exit 0
fi

docker buildx build --platform linux/amd64 -t "$IMAGE" --load .
docker save "$IMAGE" | gzip > soam-audio-web.tar.gz
echo "Saved soam-audio-web.tar.gz ($(du -h soam-audio-web.tar.gz | cut -f1)). Copy it to Unraid and run:"
echo "  docker load -i soam-audio-web.tar.gz"
