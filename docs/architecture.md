# From lineup to result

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

## Seasons and historical integrity

Each lineup stores individual ratings and team averages alongside stable player IDs, so later changes leave the original team sheet intact.

```mermaid
erDiagram
    PLAYERS ||--o{ SEASON_RATINGS : tracks
    PLAYERS ||--o{ DIVISION_PLAYERS : joins
    DIVISIONS ||--|{ DIVISION_PLAYERS : contains
    DIVISION_PLAYERS ||--o| DIVISION_RATINGS : snapshots
    DIVISIONS ||--o| MATCHES : produces
    RATING_CYCLES o|..o{ DIVISION_RATINGS : versions
```

A **division** is a saved lineup. The dotted line represents a version reference stored without a foreign key in the [schema](../private/schema.sql).

Each rating event records its origin, predecessor and associated match IDs. Automatic events also preserve the calculation inputs and adjustments. Corrections replay results in registration order and retain the superseded events.

- **2026 transition.** Five games used legacy ratings and eight used the updated voting ratings. Only the latter eight determined the opening adjustment for 2027. Both groups remain independently filterable. Unknown historical ratings appear as a dash.
- **Year-end rollover.** The first successful API request of each new year in Europe/Lisbon closes any partial cycle. Three appearances in a three-game closing cycle still carry a weight of 0.09. The 2027 season was opened early after the final 2026 game.
- **Historical views.** Seasonal changes use the previous closing rating when available. All Time uses the earliest known baseline. Changing the view never changes the ratings used to generate teams.
