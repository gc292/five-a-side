# Verifying the team search

The objective is `abs(average(A) - average(B))` with exactly five distinct players per team. Since both teams have five players, this is `abs(sum(A) - sum(B)) / 5`. Sorting by total difference and sorting by average difference therefore give exactly the same ranking. Player ratings are not rounded to the one decimal place shown in the interface before searching.

## Counting matchups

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

## Exact search

For ten attendees there are 126 distinct splits after treating a swap of A and B as the same split. For larger pools, the solver creates every five-player subset, records its sum and membership, and sorts the subsets by sum. It examines disjoint pairs and retains the three smallest differences. Extra attendees become substitutes for that particular option.

For a fixed first subset, later sorted subsets have nondecreasing differences. Once the difference reaches the current third-best difference, none of the later pairs can improve the top three. This is a valid bound regardless of which players overlap. Every valid pair is either checked or ruled out by that bound. Equally balanced splits may occupy more than one option; swapping the two sides is never a new option.

The [solver](../private/teams.php) accepts 10–32 attendees. The upper limit bounds memory use on shared hosting. Each option can have different substitutes because the objective only measures the gap between the two starting teams.

## Alternatives considered

- Greedy assignment to the currently weaker team is fast but can miss a better split. The regression fixture `[89,87,77,67,62,32,24,21,16,14]` has an optimal average difference of 0.2.
- Randomly sampling lineups cannot certify that an unseen lineup is worse.
- Exhaustive enumeration of every pair is useful as an independent test oracle, but does unnecessary work in production. The sorted-subset bound retains exactness while pruning pairs that cannot improve the answer.

## Reproducible checks

Run `php tests/teams_test.php`.

The test suite compares all three results with a separate, unpruned integer-arithmetic oracle across 60 seeded pools of 10-14 attendees. Coverage includes fractional scores, equal ratings, duplicates under A/B swapping, input-order invariance and preservation of attendees/substitutes.

For 25 and 32 attendees, a powers-of-two fixture has analytically known top-three sum differences of 31, 47 and 47 scaled units. These cases cannot exit on a zero difference and exercise pruning near the size limit. The tests also check that the balanced search rejects larger pools.
