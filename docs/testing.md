# Testing

Run these checks with PHP 8.2+ and Python 3.

```sh
php tests/cookie_test.php
php tests/ratings_test.php
php tests/teams_test.php
python3 -m unittest discover -s tools
```

With Docker Compose installed, run `bash tests/compose.sh` to build an isolated
local stack. The suite checks that the image serves the fonts and favicons,
previews leave saved lineups unchanged, stale selections are rejected and
confirmed results survive container recreation. This test reserves port 18648
and removes only its disposable
project at exit. Never run the HTTP fixtures against a live site.

For testing season transitions on a restored database, see
[the rehearsal instructions](seasons.md#rehearsal).

## Browser checks with fictional data

Start with a fresh local database. Use Node.js and install Playwright in a
temporary directory so the test leaves no dependencies or screenshots in the
checkout. Run these commands from the repository root in the same shell.

```sh
./scripts/setup.sh
work=$(mktemp -d)
npm install --prefix "$work" playwright-core@1.66.0
"$work/node_modules/.bin/playwright-core" install chromium
export NODE_PATH="$work/node_modules"
test_file="$PWD/tests/seasons_browser.cjs"
url=http://127.0.0.1:8080/
node "$test_file" "$url" --fresh
docker compose exec -T web php < tools/demo.php
(cd "$work" && node "$test_file" "$url")
```

The first run selects 12 players, reloads the page and checks navigation and
layout at 1366 and 390 pixels. The second run uses the 13 fictional matches
to exercise season filters, profiles, partnerships and rating changes. It saves
screenshots in `$work`. The demo changes the local database and refuses to
load over saved lineups. Use a separate Compose project for this test if you
already have local matches.
