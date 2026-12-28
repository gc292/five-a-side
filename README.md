# Five-a-side

[![Build](https://github.com/gc292/five-a-side/actions/workflows/build.yml/badge.svg)](https://github.com/gc292/five-a-side/actions/workflows/build.yml)

Pick the attendees, generate three balanced 5v5 lineups, share a voting link
or log a result. The PHP website uses MariaDB for players, teams, games and
rating history. The frontend is plain HTML, CSS and JavaScript.

![Attendance selection](docs/images/attendance.png)

## Run locally

Install Docker Compose and create a private `.env` in the project root.
Choose separate values for `DB_PASSWORD` and `FOOTBALL_ADMIN_PASSWORD`
(at least eight characters). For example, on a fresh checkout run

```sh
(umask 077; set -C; printf 'DB_PASSWORD=%s\nFOOTBALL_ADMIN_PASSWORD=%s\n' \
  "$(openssl rand -hex 24)" "$(openssl rand -hex 16)" > .env)
docker compose up --build --wait
```

Open [localhost:8080](http://127.0.0.1:8080). Set WEB_PORT in .env to change
the port. Use the management password from .env for edits and results.
Rebuild after source changes. `docker compose down` keeps the database volume.

A fresh database starts with the sample roster. Historical season management
requires the verified 2026 records. Use an isolated restore to rehearse it.
The old SQLite exporter and Java website are archived at `pre-php-only`.

## Maintenance

- [Deploy to Sigma](docs/sigma.md) and [manage seasons or roll back](docs/seasons.md)
- [Run tests](docs/testing.md)
- [Team balance](docs/team-balance.md) and [voting](docs/voting.md)

Serve only `public/`. Keep configuration, exports, database backups and
`private/` outside the document root.
