#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

if [ ! -e .env ]; then
    umask 077
    set -C
    db=$(openssl rand -hex 24)
    admin=$(openssl rand -hex 16)
    printf 'DB_PASSWORD=%s\nFOOTBALL_ADMIN_PASSWORD=%s\n' "$db" "$admin" > .env
fi

docker compose up --build --wait
