<?php
declare(strict_types=1);
// Run through stdin in the local Compose container. Never package with the site.
if (PHP_SAPI !== 'cli' || getenv('FOOTBALL_CONFIG') !== '/app/tools/local-config.php') exit(1);
require '/app/private/bootstrap.php';

transaction(function () {
    $players = activePlayers();
    if (count($players) !== 22 || seasonState() || row('SELECT id FROM divisions LIMIT 1')) {
        throw new RuntimeException('The demo needs a fresh local roster with no saved lineups.');
    }

    // Reproduce the two sets of ratings expected by the 2026 season importer.
    $legacy = [];
    foreach ($players as $i => $player) {
        sql('INSERT INTO player_rating_baselines VALUES(?,?,?)', [gid(), $player['id'], $player['rating']]);
        if ($i < 21) {
            $legacy[] = ['guild_id' => gid(), 'id' => $player['id'], 'rating' => $player['rating'] + ($i % 2 ? 2 : -2)];
        }
    }

    $dates = ['10-04', '10-11', '10-18', '10-25', '11-01',
              '11-15', '11-18', '11-22', '11-29', '12-06', '12-13', '12-16', '12-20'];
    foreach ($dates as $week => $day) {
        $date = "2026-{$day}T12:00:00.000000000Z";
        $pool = $week < 5 ? $legacy : $players;
        sql("INSERT INTO divisions(guild_id,channel_id,created_by,created_at,source,mode,team_size)
             VALUES(?,'demo','demo',?,'MANUAL','MANUAL',5)", [gid(), $date]);
        $division = db()->lastInsertId();
        for ($i = 0; $i < 10; $i++) {
            $player = $pool[($week * 5 + $i) % count($pool)];
            sql('INSERT INTO division_players VALUES(?,?,?,?,?)',
                [gid(), $division, $player['id'], $i % 2 ? 'B' : 'A', intdiv($i, 2)]);
        }
        sql("INSERT INTO matches(guild_id,division_id,goals_a,goals_b,played_at,recorded_at,recorded_by)
             VALUES(?,?,?,?,?,?,'demo')", [gid(), $division, 1 + $week % 4, 3 - $week % 3, $date, $date]);
        if ($week === 4) {
            sql('INSERT INTO match_rating_scope VALUES(?,?,0)', [gid(), db()->lastInsertId()]);
        }
    }
    importSeason($legacy);
    rollover(max(2027, seasonYear(now())));
});
echo "Loaded 13 fictional matches and calculated the opening ratings.\n";
