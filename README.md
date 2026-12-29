# <img src="public/favicon.png" alt="" width="34" height="34"> Five-a-side

[![Build](https://github.com/gc292/five-a-side/actions/workflows/build.yml/badge.svg)](https://github.com/gc292/five-a-side/actions/workflows/build.yml)
![PHP 8.2+](https://img.shields.io/badge/PHP-8.2%2B-515A91)
![MariaDB](https://img.shields.io/badge/MariaDB-InnoDB-176557)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F0D85C?labelColor=343941)

**Pick balanced teams for a weekly football game and track how the group plays over time.**

[**Open Five-a-side ↗**](https://web.tecnico.ulisboa.pt/ist1102715/futebol/) · [Local setup](#run-locally) · [Team search](#team-balancing) · [Rating model](#player-ratings)

With 12 players available for 10 places, there are **8,316 distinct matchups**. Five-a-side finds the three closest by average rating. Each option shows both teams and who sits out, so the organizer can account for positions and rotate substitutes.

[![Matchday screen with a fictional roster showing 12 selected players, their ratings and two substitute places](docs/images/matchday.png)](https://web.tecnico.ulisboa.pt/ist1102715/futebol/)

## How it works

1. **Matchday.** Select the players who can attend. Compare three lineups and choose **Log result** to save one with its current ratings.
2. **Games.** Review the score before confirming it, or enter a game manually. Each result keeps the teams and ratings from kick-off.
3. **Players.** Compare [profiles and partnerships](docs/profiles.md), track recent form and [collect votes](docs/voting.md) to rate a new player.

## Run locally

With Docker Compose v2 and OpenSSL installed, run this from a fresh checkout.

```sh
./scripts/setup.sh
```

Open [localhost:8080](http://127.0.0.1:8080) and select any 12 of the 22 fictional players. Switch between options to see who changes teams or moves to the bench. Attendance survives a page refresh.

The script creates a private `.env` file if needed and starts PHP 8.2 and MariaDB 11.4. Use `FOOTBALL_ADMIN_PASSWORD` from that file to edit players or record results. Run `docker compose down` to stop the app and retain the database.

### Optional season demo

Before saving any lineups, load 13 fictional matches into a fresh local database.

```sh
docker compose exec -T web php < tools/demo.php
```

Refresh the page. In **Games**, compare the two 2026 rating periods. In **Players**, select 2027 to see how the last eight results affected opening ratings. The demo opens the 2027 season, so earlier dates are closed for new results. Skip this step to start with an empty match history.

## Architecture

The [JavaScript client](public/app.js) stores attendance locally and sends player IDs to the PHP API. The server reads current ratings from MariaDB, so a stale browser tab cannot supply outdated ratings to the solver. The same API serves the roster, voting links and match history.

```mermaid
flowchart TB
    browser(["Browser · Web UI"])
    api["PHP API<br/>Validate and dispatch"]
    search["Team search<br/>Rank disjoint lineups"]
    games["Match records<br/>Save teams and results"]
    season["Season engine<br/>Apply rating changes"]
    db[("MariaDB · InnoDB")]
    browser <-->|"HTTP · JSON"| api
    api <-->|"Lineups and scores"| games
    api <-->|"Ratings and splits"| search
    api <-->|"Season and progress"| season
    games <-->|"Players and snapshots"| db
    season <-->|"Results and versions"| db
    classDef boundary fill:#172b38,color:#ffffff,stroke:#73919b
    classDef module fill:#faf7ef,color:#172b38,stroke:#a5361e
    class browser,db boundary
    class api,search,games,season module
```

The [PHP modules](private/) run in a single request, with no background worker. A database advisory lock serializes API transactions, so two simultaneous confirmations cannot close the same cycle twice. This keeps coordination simple on shared hosting, at the cost of making other requests wait during an expensive search.

The server recomputes the selected lineup before saving it. If the selected players or their ratings differ from the preview, the organizer must choose again. Repeating a confirmed request returns the same match ID. [See the request sequence and database model](docs/architecture.md).

## Team balancing

The [solver](private/teams.php) minimizes the gap between the teams’ average ratings. For 32 attendees there are over **8 billion** distinct matchups, but only **201,376** five-player subsets.

1. **Encode** each five-player subset as a rating sum and a membership bitmask.
2. **Sort** by sum. For each subset, scan forward and reject overlapping teams with a bitwise AND.
3. **Prune** once the gap reaches the third-best valid gap. For a fixed first team, the gap cannot shrink as the scan advances.

For $M=\binom{n}{5}$ subsets, storage is $O(M)$ and sorting costs $O(M\log M)$. The scan is $O(M^2)$ in the worst case. The search can skip tied alternatives once it has three equally good or better splits.

Balanced generation supports **10–32 attendees**. The objective treats ratings as additive and ignores positions, chemistry and bench rotation. Offering alternatives leaves those decisions with the organizer. [Search design and verification](docs/team-balance.md)

## Player ratings

From the 2027 season onward, every ten confirmed games trigger a shared rating update. A draw counts as half a win. Participation matters. Three wins from three appearances earn **+0.27** before normalization, while ten wins from ten earn **+3.00**.

The [rating engine](private/ratings.php) keeps ratings between 0 and 100 and preserves the total across players. Inactive players keep their ratings. Corrections replay results in registration order without rewriting the original lineup snapshots.

[Rating formulas and worked examples](docs/ratings.md) · [Season migration and rollback](docs/seasons.md)

## Verification

The [team tests](tests/teams_test.php) compare the three ranked gaps against an independent exhaustive search across 60 seeded pools. The [rating tests](tests/ratings_test.php) cover participation, bounds and conservation of the rating total.

```sh
bash tests/compose.sh
```

This runs the HTTP tests against a disposable database on port 18648 and verifies that a saved result survives web container recreation. It requires Bash, Python 3, curl, OpenSSL and Docker Compose.

[Full test suite and browser checks](docs/testing.md) · [Deployment guide](docs/sigma.md)
