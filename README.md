# Five-a-side

[![Build](https://github.com/gc292/five-a-side/actions/workflows/build.yml/badge.svg)](https://github.com/gc292/five-a-side/actions/workflows/build.yml)
![PHP 8.2+](https://img.shields.io/badge/PHP-8.2%2B-515A91)
![MariaDB](https://img.shields.io/badge/MariaDB-InnoDB-176557)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F0D85C?labelColor=343941)

A web app for organizing recurring five-a-side football games. Pick who's playing, compare three balanced lineups, and record the score. As the group plays, results feed back into the ratings used for the next team selection.

**[Open the live website ↗](https://web.tecnico.ulisboa.pt/ist1102715/futebol/)** · [Run locally](#run-locally) · [Team balancing](#team-balancing) · [Player ratings](#player-ratings)

[![Matchday screen with a fictional roster showing 12 selected players, their ratings and two substitute places](docs/images/matchday.png)](https://web.tecnico.ulisboa.pt/ist1102715/futebol/)

## Matchday

With 12 people available for 10 places, choosing who starts is part of balancing the teams. Five-a-side considers **8,316 distinct matchups** for that group. The organizer can compare the three closest splits and see who would sit out in each one.

| View | What you can do |
| --- | --- |
| **Matchday** | Select attendees and compare three automatic previews, including changes to the starting teams and bench. |
| **Players** | Set an initial rating, collect [votes by link](docs/voting.md), and compare rating histories, recent form and shared results. All Time is the default view. |
| **Games** | Log a saved lineup or enter teams manually. Review the score before confirming, then revisit the ratings each team played with. |

## Architecture

The browser stores attendance locally and sends player IDs to the PHP API. The server reads current ratings from MariaDB, so a stale browser tab cannot supply outdated scores to the solver. The same API serves the roster, voting links and match history.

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
    classDef boundary fill:#18483d,color:#ffffff,stroke:#539680
    classDef module fill:#edf6f1,color:#183d33,stroke:#609982
    class browser,db boundary
    class api,search,games,season module
```

The [PHP modules](private/) run in a single request, with no background worker. A database advisory lock serializes API transactions, so two simultaneous confirmations cannot close the same cycle twice. This keeps coordination simple on shared hosting, at the cost of making other requests wait during an expensive search.

### From lineup to result

Attendance changes trigger previews without writing lineups to the database. When the organizer selects **Log result**, the server recomputes the options and checks the chosen players and ratings before saving the lineup. Its ID and rating snapshot remain available for later result entry.

```mermaid
sequenceDiagram
    participant UI as Browser
    participant API as PHP API
    participant R as Rating engine
    participant DB as MariaDB
    UI->>API: Send attendee IDs
    API->>DB: Load active ratings
    API-->>UI: Return three previews
    UI->>API: Choose a lineup to log
    API->>API: Recompute and verify the selection
    API->>DB: Save chosen lineup and rating snapshot
    API-->>UI: Return lineup ID
    UI->>API: Submit lineup ID, date and score
    API->>DB: Store draft
    API-->>UI: Return draft for review
    UI->>API: Confirm draft and revision
    rect rgba(100, 145, 130, 0.10)
        Note over API,DB: One transaction for a new result
        API->>DB: Save match and confirm draft
        API->>R: Advance cycle
        alt Tenth completed game
            R->>DB: Read cycle results
            R->>DB: Apply ratings and reset count
        else Games one through nine
            R->>DB: Save progress
        end
        API->>DB: Commit
    end
    API-->>UI: Return match ID
```

Retrying a confirmed draft returns the existing match ID. The tenth game retains its original lineup snapshot, while the next team search uses the updated ratings.

## Team balancing

For disjoint five-player teams $A$ and $B$, the [solver](private/teams.php) minimizes the absolute difference in mean rating. Both teams have the same size, so comparing sums gives the same ordering.

$$
\min_{\substack{|A|=|B|=5 \\ A\cap B=\varnothing}}
\frac{1}{5}\left|\sum_{i\in A} r_i-\sum_{j\in B} r_j\right|
$$

Choose ten starters from $n$ attendees, choose five of them for one team, then divide by two because swapping sides gives the same matchup.

$$
N(n)=\binom{n}{10}\frac{\binom{10}{5}}{2}=126\binom{n}{10}
$$

| Attendees | Five-player subsets | Distinct matchups |
| ---: | ---: | ---: |
| 10 | 252 | 126 |
| 12 | 792 | 8,316 |
| 16 | 4,368 | 1,009,008 |
| 32 | 201,376 | 8,128,542,240 |

The ranked search stores only the subsets and its three best pairs.

1. **Encode** each five-player subset as a rating sum and a membership bitmask.
2. **Sort** by sum. For each subset, scan forward and reject overlapping teams with a bitwise AND.
3. **Prune** once the gap reaches the third-best valid gap. For a fixed first team, the gap cannot shrink as the scan advances.

For $M=\binom{n}{5}$ subsets, storage is $O(M)$ and sorting costs $O(M\log M)$. The scan is $O(M^2)$ in the worst case. The search can skip tied alternatives once it has three equally good or better splits.

Balanced generation supports **10–32 attendees**. The objective treats ratings as additive and ignores positions, chemistry and bench rotation. Offering alternatives leaves those decisions with the organizer. [Search design and verification](docs/team-balance.md)

## Player ratings

Every ten confirmed games across the group form one update cycle. Only results from that cycle count. For a player with $J$ appearances, $W$ wins, $D$ draws and $L$ losses, the public win rate is $W/J$. The rating calculation gives half credit for a draw and weights the result by participation.

$$
p_i=\frac{W_i+0.5D_i}{J_i},\qquad
c_i=\left(\frac{J_i}{10}\right)^2
$$

$$
a_i=6(p_i-0.5)c_i=0.03J_i(W_i-L_i)
$$

Quadratic weighting makes a short winning streak count less than sustained participation. Three wins from three games earn **+0.27** before normalization. Ten wins from ten earn **+3.00**. An inactive player gets zero weight and zero adjustment. Winning margins have no effect.

### Keeping the rating pool stable

Each game has as many winners as losers, but those players may have played different numbers of games. Weighting by participation can therefore make the raw adjustments sum to a nonzero value. The [rating engine](private/ratings.php) subtracts a share of the imbalance from each raw adjustment, proportional to participation weight.

$$
\lambda=\frac{\sum_j a_j}{\sum_j c_j},\quad
\Delta_i=a_i-c_i\lambda
$$

The next rating is $r_i'=r_i+\Delta_i$. If any rating would fall outside 0–100, the engine adjusts $\lambda$ by bisection so the bounded changes still sum to zero. With no participation, ratings stay unchanged. Rounding happens only for display.

## Seasons and historical integrity

Past games answer a different question from the live roster. A player may be rated 75 today and have played at 71 last season. Each lineup stores individual ratings and team averages alongside stable player IDs, so later changes leave the original team sheet intact.

```mermaid
erDiagram
    PLAYERS ||--o{ SEASON_RATINGS : tracks
    PLAYERS ||--o{ DIVISION_PLAYERS : joins
    DIVISIONS ||--|{ DIVISION_PLAYERS : contains
    DIVISION_PLAYERS ||--o| DIVISION_RATINGS : snapshots
    DIVISIONS ||--o| MATCHES : produces
    RATING_CYCLES o|..o{ DIVISION_RATINGS : versions
```

A **division** is a saved lineup. The dotted line represents a version reference stored without a foreign key in the [schema](private/schema.sql).

Each rating event records its origin, predecessor and associated match IDs. Automatic events also preserve the calculation inputs and adjustments. Corrections replay results in registration order and retain the superseded events.

- **2026 transition.** Five games used legacy ratings and eight used the updated voting ratings. Only the latter eight determined the opening adjustment for 2027. Both groups remain independently filterable. Unknown historical ratings appear as a dash.
- **Year-end rollover.** The first successful API request of each new year in Europe/Lisbon closes any partial cycle. Three appearances in a three-game closing cycle still carry a weight of 0.09. The 2027 season was opened early after the final 2026 game.
- **Historical views.** Seasonal changes use the previous closing rating when available. All Time uses the earliest known baseline. Changing the view never changes the ratings used to generate teams.

## Run locally

Requires Docker Compose v2 and OpenSSL. From a fresh checkout, create local credentials and start the PHP 8.2 and MariaDB 11.4 containers.

```sh
(umask 077; set -C; printf 'DB_PASSWORD=%s\nFOOTBALL_ADMIN_PASSWORD=%s\n' \
  "$(openssl rand -hex 24)" "$(openssl rand -hex 16)" > .env)
docker compose up --build --wait
```

Open [localhost:8080](http://127.0.0.1:8080). Use the management password from `.env` for edits and result entry. A fresh database includes a sample roster. The historical filters and automatic cycles require [season initialization from verified history](docs/seasons.md). Stop with `docker compose down` to retain the database volume.

| Directory | Responsibility |
| --- | --- |
| [public/](public/) | Browser UI, voting page and API entry point |
| [private/](private/) | PHP application, MariaDB schema, installer and migration CLI |
| [tests/](tests/) | Algorithm, HTTP, persistence, browser and restore checks |
| [tools/](tools/) | Local configuration and deployment packaging |

## Verification

The [team tests](tests/teams_test.php) compare all three ranked gaps with an independent exhaustive solver across 60 seeded pools. The [rating tests](tests/ratings_test.php) check participation, precision, bounds and zero-sum behavior. The Compose test runs against a disposable database and verifies that a saved match survives container recreation.

```sh
php tests/teams_test.php
php tests/ratings_test.php
bash tests/compose.sh
```

These checks use PHP 8.2+, Bash, Python 3, curl, OpenSSL and Docker Compose. See [testing](docs/testing.md) for the full suite, [deployment](docs/sigma.md) for packaging and [season operations](docs/seasons.md) for migration and rollback.
