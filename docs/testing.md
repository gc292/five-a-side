# Testing

Run these checks with PHP 8.2+ and Python 3.

```sh
php tests/cookie_test.php
php tests/ratings_test.php
php tests/teams_test.php
python3 -m unittest discover -s tools
```

With Docker Compose installed, run `bash tests/compose.sh` to build an isolated
local stack, exercise the HTTP API and verify that results survive container
recreation. This test reserves port 18648 and removes only its disposable
project at exit. Never run the HTTP fixtures against a live site.

For testing season transitions on a restored database, see
[the rehearsal instructions](seasons.md#rehearsal).
