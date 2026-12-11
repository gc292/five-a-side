# Five-a-side

[![Build](https://github.com/gc292/five-a-side/actions/workflows/build.yml/badge.svg)](https://github.com/gc292/five-a-side/actions/workflows/build.yml)

A small app for organizing football games with friends: pick who's playing,
split balanced 5v5 teams, collect player ratings and keep match results in one
place. It started as a Discord bot and now includes a website, with Java and PHP
backends that can share the same MariaDB database.

![Attendance selection in the local Java website](docs/images/attendance.png)

[View generated teams](docs/images/teams.png). Captured locally with the default
player catalogue and an isolated database.

## Teams, ratings and results

Select attendees and generate the three most balanced team options, or shuffle
randomly. The balanced search minimizes the difference in average player rating.
It is exact for pools of 10 to 32 attendees; players outside a selected lineup
become substitutes. The [algorithm notes](docs/team-balance.md) explain the search
bound and its checks against an independent exhaustive solver.

Ratings can be set manually or collected through shareable voting links. Friends
vote without accounts, with one editable vote per browser. Closing a poll stores
its final average and deletes individual votes. Match results update statistics
without changing player ratings.

Player management, closing polls and saving or deleting games require a management
password. Browsing, voting and making teams do not require a login.

## Run the website locally

Use **JDK 17**. The Gradle wrapper downloads the build tool. No Discord token,
PHP installation or Node build is needed for the Java website.

```bash
git clone git@github.com:gc292/five-a-side.git
cd five-a-side
export FOOTBALL_GUILD_ID=local
export FOOTBALL_ADMIN_PASSWORD='choose-a-private-password'
./gradlew runWeb
```

Open **http://127.0.0.1:8080**. For a local-only installation, `local` selects a
separate database namespace. To share data with the bot, use its actual Discord
server ID and the same database configuration. Startup seeds the default player
catalogue; ratings and results are stored in SQLite by default.

On Windows PowerShell:

```powershell
$env:FOOTBALL_GUILD_ID = 'local'
$env:FOOTBALL_ADMIN_PASSWORD = 'choose-a-private-password'
.\gradlew.bat runWeb
```

The app reads process environment variables when run directly. The `.env` file is
for Docker Compose. See [website setup](docs/website.md) for database paths, Docker,
LAN access and management settings.

## Deployments

| Setup | Runtime | Storage | Guide |
| --- | --- | --- | --- |
| Local website or home server | Java HTTP API | SQLite or MariaDB | [Website](docs/website.md) |
| Discord bot | Java, JDA | Same database as the website | [Discord](docs/discord.md) |
| Técnico Sigma | PHP 8.2+ | MariaDB | [Hosting and migration](docs/sigma.md) |

The frontend is plain HTML, CSS and JavaScript. Both backends serve the same UI
and implement the voting and team-generation flows. The Java bot and website can
share SQLite on one host or MariaDB across deployments. A guild ID keeps each
group's data separate.

```mermaid
flowchart LR
    Browser --> Frontend[Shared web frontend]
    Frontend --> Java[Java HTTP API]
    Frontend --> PHP[PHP API on Sigma]
    Discord --> Bot[Java Discord bot]
    Java --> DB[(SQLite / MariaDB)]
    PHP --> MariaDB[(MariaDB)]
    Bot --> DB
    Bot -. optional shared database .-> MariaDB
```

## Tests

```bash
./gradlew test installDist
python3 -m unittest discover -s tools -p 'test_*.py'
php sigma/tests/cookie_test.php
php sigma/tests/teams_test.php
```

The Java suite covers persistence, voting, player management, match results,
Discord command handling and HTTP endpoints. Both team generators are compared
with exhaustive results on small pools and analytical cases at 25 and 32 players.

GitHub Actions also starts isolated MariaDB databases for Java and PHP integration
checks, tests the packaged PHP API over HTTP, builds the Docker image and checks
SQLite persistence across container recreation. Tests use temporary data and do
not need a Discord token. See [testing](docs/testing.md) for the full setup.

## Repository

| Path | Contents |
| --- | --- |
| `src/main/java/` | Bot, HTTP API, persistence and team generation |
| `src/main/resources/web/` | Shared frontend |
| `src/test/java/` | Java unit and integration tests |
| `sigma/` | PHP backend, installer and regression checks |
| `tools/` | Deployment packaging and SQLite export |
| `docs/` | Hosting, voting, bot and algorithm guides |

## Limits and data

Balance uses player ratings only; it does not account for positions, chemistry or
fair bench rotation. More than 32 attendees is rejected by balanced generation.
Browser attendance is separate from the bot's in-memory attendance session.
Use HTTPS for public hosting and keep database credentials and the management
password outside Git. Existing Docker volume names and the `/futebol/` Sigma path
are retained for compatibility with deployed installations.

Originally published as `futebol-bot`. Contributor history is preserved in
[Git](https://github.com/gc292/five-a-side/graphs/contributors).
