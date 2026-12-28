# Sigma seasons

The PHP API is the only writer on the season-managed MariaDB installation.
Keep the existing guild ID and private config. The Java website remains an
independent local application. Stop any previously deployed bot.

The 2027 season was opened early on 28 December 2026 after the last game.
The opening version remains dated January 1 for season accounting. New games
still use their Lisbon calendar year. Seasonal changes compare with the prior
year’s closing rating, falling back to the opening rating for newcomers.
All Time continues to use the earliest known rating.

## How it works

The site takes its usual database lock before handling a request. The first
successful request in a new Lisbon year closes the previous year. No cron job
is required. The installer creates tables separately because MariaDB commits
DDL implicitly. The CLI imports data in one transaction. Preview rolls back.

- `players.rating` remains the active team generator input. The public win rate
  counts wins only. Statistics and pagination use the same period predicate.
- `division_ratings` stores each lineup's fixed values, version and averages.
  A dash denotes unavailable evidence. The 2026 generation dates represent
  the first observed games, not the exact time someone changed a rating.
- `rating_cycles` is append-only. A version has an origin, a previous ID and
  an effective time. Algorithm 1 uses scale 3, 10 games and quadratic weights.
  Each automatic entry contains the unrounded per-player audit and game IDs.
- `season_state` identifies the active chain, selected 2026 games, player
  edits and progress. `season_ratings` holds derived opening and closing values.
  Corrections rebuild in order of registration. Unchanged batches reuse the
  same recorded event. Original team sheets never change. The opening 2027
  adjustment uses the eight reviewed IDs, with a denominator of ten.
- Edit a score privately using `php migrate.php --correct ID VERSION GOALS_A GOALS_B`
  from the private directory. Read the current version from match history.
  Stale versions fail. Deleting a game also archives its original result and
  rebuilds affected cycles. New results must belong to the active year.

## Rehearsal

Use a fresh isolated database and a private test config outside the website.
Follow the backup's RESTORE.txt and check every original table before proceeding.
Set FOOTBALL_CONFIG to that test config. In the repository run

```sh
php sigma/private/install.php
php sigma/private/migrate.php --preview "$BACKUP/football-export.json"
ISOLATED_RESTORE=yes php sigma/tests/restored_test.php "$BACKUP/football-export.json"
php sigma/private/migrate.php --apply "$BACKUP/football-export.json"
php sigma/private/migrate.php --apply "$BACKUP/football-export.json"
```

The restored test needs a fresh pre-transition copy. It rolls back inserted
fixtures, although MariaDB may advance auto-increment counters. Never run on
production. For browser tests only, advance the isolated copy with
`php -r 'require "sigma/private/bootstrap.php"; transaction(fn()=>rollover(2027));'`.
Build the Sigma package, serve its web folder locally with the isolated config,
and run `node sigma/tests/seasons_browser.cjs http://127.0.0.1:8082/futebol/`
with playwright-core available and CHROMIUM set to the browser binary.
Screenshots are written to the working directory. Keep them outside Git.

## Existing production installation

Requires explicit approval. Schedule a write freeze, stop old writers, and
verify the current backup again before changing data. If anything could have
changed, repeat the native dump, download, restore and table comparison.
Rehearse with the fresh copy. A mismatch in the 2026 cohort requires review.
Use the private backup directory from that run as BACKUP. Never upload an
export, config or SQL file under web. Preserve existing AFS directory ACLs.

Build locally into a new directory and stage outside the document root.

```sh
python3 tools/build_sigma.py sigma-deploy
ssh -o BatchMode=yes futebol 'mkdir -m 700 ~/football-stage'
scp -r sigma-deploy/football-private sigma-deploy/web futebol:football-stage/
```

On Sigma, set BACKUP to the verified absolute directory and run with the
site closed. Archive application code only, leaving config.php in place.

```sh
set -eu
umask 077
cd "$HOME"
test -f "$BACKUP/production.sql"
(cd "$BACKUP" && sha256sum -c SHA256SUMS)
tar --exclude=football-private/config.php --exclude=football-private/football-export.json \
  -czf "$BACKUP/site-before.tar.gz" football-private web/futebol
mv web/futebol/api.php football-stage/api-before.php
cp football-stage/football-private/*.php football-stage/football-private/schema.sql football-private/
php football-private/install.php
php football-private/migrate.php --preview "$BACKUP/football-export.json"
```

Compare the preview to the approved rehearsal. Stop on any unexplained
difference. Only after approval of the preview run

```sh
php football-private/migrate.php --apply "$BACKUP/football-export.json"
cp football-stage/web/futebol/*.{css,js,html} web/futebol/
cp football-stage/web/futebol/api.php web/futebol/
```

Check the read-only roster and history endpoints, both 2026 filters,
pagination, totals and original snapshot values. Before January 2027 the
active year must still be 2026. After rollover confirm the audited opening
version, zero variation and 0/10 before accepting the first result.

## Rollback during the freeze

Take the API offline again. Confirm no writes since the backup. If writes
occurred, preserve a second dump and reconcile on a copy before restoring.
Never discard new games. Verify the backup checksums. Restore only to the same
database that supplied the dump. In a verified MariaDB client session on that
database, use the following SQL, substituting the absolute dump path.
These four tables must have been absent from the pre-deployment manifest.

```sql
DROP TABLE IF EXISTS division_ratings, rating_cycles, season_ratings, season_state;
SOURCE /absolute/private/backup/production.sql
```

Use a client supporting the dump sandbox directive. For an older client use
the filter in RESTORE.txt. Compare the output of verify.sql in batch mode
against production.tsv. Restore the code in the original directories on Sigma.

```sh
cd "$HOME"
mv football-private/ratings.php football-stage/ratings-disabled.php
mv football-private/migrate.php football-stage/migrate-disabled.php
tar -xzf "$BACKUP/site-before.tar.gz" --exclude=web/futebol/api.php
cp football-stage/api-before.php web/futebol/api.php
```

Check the original public views and database totals before lifting the freeze.
