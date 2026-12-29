<?php
declare(strict_types=1);

/** Yield five distinct roster indices in ascending order. */
function fivePlayerSubsets(int $count): Generator {
    for ($a = 0; $a < $count - 4; $a++) {
        for ($b = $a + 1; $b < $count - 3; $b++) {
            for ($c = $b + 1; $c < $count - 2; $c++) {
                for ($d = $c + 1; $d < $count - 1; $d++) {
                    for ($e = $d + 1; $e < $count; $e++) {
                        yield [$a, $b, $c, $d, $e];
                    }
                }
            }
        }
    }
}

function balancedTen(array $players): array {
    $best = INF;
    foreach (fivePlayerSubsets(10) as $indices) {
        // With no substitutes, fixing the first player on A avoids swapped teams.
        if ($indices[0] !== 0) break;
        $teamA = array_intersect_key($players, array_flip($indices));
        $teamB = array_diff_key($players, $teamA);
        $gap = abs(array_sum(array_column($teamA, 'rating')) - array_sum(array_column($teamB, 'rating')));
        if ($gap < $best) {
            $best = $gap;
            $chosen = [array_values($teamA), array_values($teamB), $best];
            if ($best == 0) break;
        }
    }
    return $chosen;
}

function makeTeams(array $players, bool $random): array {
    $count = count($players);
    if ($count < 10) fail('Select at least 10 rated players.');
    shuffle($players);
    if ($random) {
        return [array_slice($players, 0, 5), array_slice($players, 5, 5), array_slice($players, 10)];
    }
    if ($count === 10) {
        [$teamA, $teamB] = balancedTen($players);
        return [$teamA, $teamB, []];
    }
    return rankedTeamOptions($players)[0];
}

/** Three distinct splits. Each unordered pair of five-player subsets appears once. */
function rankedTeamOptions(array $players): array {
    $count = count($players);
    if ($count < 10) fail('Select at least 10 rated players.');
    if ($count > 32) fail('Select at most 32 players for balanced teams.');
    if (count(array_unique(array_column($players, 'id'))) !== $count) fail('Choose different players.');
    foreach ($players as $player) {
        if (!is_finite((float)$player['rating'])) fail('Every player needs a finite rating.');
    }

    usort($players, fn($a, $b) => strcmp($a['name'], $b['name']));
    $ratings = array_column($players, 'rating');
    $choices = [];
    foreach (fivePlayerSubsets($count) as [$a, $b, $c, $d, $e]) {
        $mask = (1 << $a) | (1 << $b) | (1 << $c) | (1 << $d) | (1 << $e);
        $sum = $ratings[$a] + $ratings[$b] + $ratings[$c] + $ratings[$d] + $ratings[$e];
        $choices[] = [$mask, $sum];
    }
    usort($choices, fn($a, $b) => ($a[1] <=> $b[1]) ?: ($a[0] <=> $b[0]));

    $size = count($choices);
    $best = [];
    foreach ($choices as $i => [$maskA, $sumA]) {
        for ($j = $i + 1; $j < $size; $j++) {
            [$maskB, $sumB] = $choices[$j];
            $gap = $sumB - $sumA;
            // Later sums cannot improve the third-best gap for this first team.
            if (count($best) === 3 && $gap >= $best[2][2]) break;
            if (($maskA & $maskB) !== 0) continue;

            $best[] = [$maskA, $maskB, $gap];
            usort($best, fn($a, $b) => $a[2] <=> $b[2]);
            if (count($best) > 3) array_pop($best);
        }
    }

    $result = [];
    foreach ($best as [$maskA, $maskB]) {
        $teamA = $teamB = $subs = [];
        foreach ($players as $index => $player) {
            $bit = 1 << $index;
            if ($maskA & $bit) $teamA[] = $player;
            elseif ($maskB & $bit) $teamB[] = $player;
            else $subs[] = $player;
        }
        $result[] = [$teamA, $teamB, $subs];
    }
    return $result;
}
