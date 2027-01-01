# The passes of slow views beside the passes of the other partitions

This record compares the forms of the places of the passes of `ViewMaterializer`, and it gives their numbers.

## The question

All partitions share the places of the passes: 32 on the default pool. A pass keeps its place until its views end. So partitions with slow views can hold each place, and the other partitions wait.

The measure is the time from a change in a normal partition to the end of its pass. There are 1,000 partitions, and 0, 1, 32 or 100 of them are slow.

## The forms

- **One queue.** Each pass waits in one queue for one of the 32 places. This form is the state before version 0.74.0 of the package.
- **Slow places.** A partition whose view had a last run over 1 s takes one of 16 slow places first. This form is on the main branch.
- **Give back.** A pass that holds its place for more than 1 s gives it back before its next view. Then it waits in the same queue again.
- **Both.** A pass that holds a normal place for more than 1 s gives it back before its next view. Then it waits for a slow place.
- **Limited.** The form "Both", and a run of a view on a normal place has a limit of 1 s. The server stops a run at that limit. The pass then waits for a slow place, and it runs the view again with the full time limit.

A fixed share of the places for each partition is not a form of its own. The work of one partition runs one pass at a time, so each partition has at most one place already.

## The two measures

- **The virtual clock.** The real `ViewMaterializer` runs on a fake database and a fake clock. A run of a view is a wait on that clock, so the numbers are exact and the same on each computer. They show the order of the passes, and they have no cost of a server.
- **The timed runs.** The suite `slow` of `stream-cost.yml` runs the same cases on a real MongoDB in CI. Only these runs can give a limit of time.

## The prediction

This text was written before the first run. A normal change is sent each 500 ms, for 20 s. A normal view takes 20 ms, and the debounce is 100 ms. So a pass with no wait ends 120 ms after its change.

**Known slow views.** Each slow partition has one view of 5 s, and the materializer knows the time from the start.

| Form | p95 with 32 slow | Worst with 32 slow | p95 with 100 slow | Worst with 100 slow |
| --- | --- | --- | --- | --- |
| One queue | 4.6 s | 5.1 s | 14 s | 15.1 s |
| Slow places | 120 ms | 120 ms | 120 ms | 120 ms |
| Give back | 4.6 s | 5.1 s | 14 s | 15.1 s |
| Both | 120 ms | 120 ms | 120 ms | 120 ms |

**Many short views.** Each slow partition has 10 views of 900 ms. No view is over 1 s, but the pass takes 9 s.

| Form | p95 with 100 slow | Worst with 100 slow |
| --- | --- | --- |
| One queue | 26 s | 27 s |
| Slow places | 26 s | 27 s |
| Give back | 5.5 s | 7 s |
| Both | 4.5 s | 5.5 s |

**New slow views.** Each slow partition has one view that was fast in each earlier pass. Its next pass takes 5 s. No form knows it before that pass. Each form gives the numbers of one queue: a worst time of 15.1 s with 100 slow partitions.

**New slow views, with the form "Limited".** This text was written after the results of the other four forms, and before the first run of this form. Each new slow view holds a normal place for 1 s and not for 5 s.

| Slow | p95 | Worst | Slow end |
| --- | --- | --- | --- |
| 32 | 145 ms | 1.1 s | 11.1 s |
| 100 | 2.1 s | 3.1 s | 38.1 s |

The known slow views and the many short views have the numbers of "Both". Each new slow view loses at most 1 s of work, one time.

**The timed runs.** With slow places, the p95 of each case is at most 1.5 times the p95 of the case with no slow partition. With one queue, the p95 is at least 10 times as long with 32 slow partitions, and at least 30 times with 100.

## The results on the virtual clock

The script is `packages/client-mongo/bench/slow-clock-report.ts`. The times are in milliseconds. "Slow end" is the time until the passes of all slow partitions end. With 0 slow partitions and with 1, each form gives a worst time of 120 ms for each kind of view.

| Views | Slow | Form | p50 | p95 | p99 | Worst | Slow end |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Known slow | 32 | One queue | 120 | 4145 | 4925 | 5120 | 5100 |
| Known slow | 32 | Slow places | 120 | 120 | 120 | 120 | 10100 |
| Known slow | 32 | Give back | 120 | 4145 | 4925 | 5120 | 5100 |
| Known slow | 32 | Both | 120 | 120 | 120 | 120 | 10100 |
| Known slow | 100 | One queue | 5370 | 14145 | 14925 | 15120 | 20100 |
| Known slow | 100 | Slow places | 120 | 120 | 120 | 120 | 35100 |
| Known slow | 100 | Give back | 5370 | 14145 | 14925 | 15120 | 20100 |
| Known slow | 100 | Both | 120 | 120 | 120 | 120 | 35100 |
| Many short | 32 | One queue | 120 | 8145 | 8925 | 9120 | 9100 |
| Many short | 32 | Slow places | 120 | 8145 | 8925 | 9120 | 9100 |
| Many short | 32 | Give back | 120 | 1725 | 1881 | 1920 | 9120 |
| Many short | 32 | Both | 120 | 945 | 1725 | 1920 | 16300 |
| Many short | 100 | One queue | 17370 | 26145 | 26925 | 27120 | 36100 |
| Many short | 100 | Slow places | 17370 | 26145 | 26925 | 27120 | 36100 |
| Many short | 100 | Give back | 4580 | 5421 | 5489 | 5520 | 28920 |
| Many short | 100 | Both | 120 | 4545 | 5325 | 5520 | 55900 |
| New slow | 32 | Each other form | 120 | 4145 | 4925 | 5120 | 5100 |
| New slow | 32 | Limited | 120 | 145 | 925 | 1120 | 11100 |
| New slow | 100 | Each other form | 5370 | 14145 | 14925 | 15120 | 20100 |
| New slow | 100 | Limited | 120 | 2145 | 2925 | 3120 | 38100 |

For the known slow views and the many short views, "Limited" has the numbers of "Both" in each cell.

Two predictions were wrong. The p95 of one queue with 32 slow partitions is 4.1 s, not 4.6 s. The worst time of "Give back" with 100 sets of short views is 5.5 s, not 7 s. The other predictions of the virtual clock were right, and each number of "Limited" was right.

## The choice

The package uses the form "Limited". It has the short waits of "Both". It is also the only form with a short wait beside views that become slow at the same time.

A view that became slow is normal again only after a run of at most 500 ms. So a view with runs near 1 s does not change its kind at each run, and it does not lose work at each run.

**The case against it.**

- The slow partitions pay. With 100 new slow partitions, their last pass ends after 38.1 s, and after 20.1 s with one queue. With 100 known slow partitions, their last pass ends after 35.1 s, and after 20.1 s with one queue. With 100 sets of short views, it ends after 55.9 s, and after 36.1 s with one queue.
- One half of the places can stay empty while slow passes wait. "Give back" alone has no empty place, and its worst time for many short views is the same.
- A set of 100 partitions with many short views still makes a normal change wait for 5.5 s in the worst case.
- A view that becomes slow loses the work of its stopped run, at most 1 s. It loses it again only after a run of at most 500 ms made it normal.
- With 100 new slow partitions, a normal change still waits for 3.1 s in the worst case.
- MongoDB looks at the time limit only between documents. One slow step on one document, for example a long `$function`, does not stop at the limit. Such a run holds its normal place until the step ends.
- The writes and the removals of a run stop only between two groups of 1000 rows. So a run can hold its place for one group longer than 1 s.

## The limits

- **On the virtual clock.** `slow-clock.test.ts` runs in each test run. A normal partition has no wait beside known slow views. Beside 32 sets of short views, it waits for at most 2 s, and beside 100 sets for at most 6 s. Beside 32 new slow views, the worst time is at most 1.12 s, and beside 100 at most 3.12 s.
- **On a real MongoDB, as a count.** `materializer.test.ts` counts the slow runs that end before the normal pass. The limit is 2 of 5 known slow views, 17 of 24 short views, and 1 of 5 new slow views. These limits come from the order of the passes, and not from CI runs. The same test runs the form without the rule, which must break the limit.
- **On a real MongoDB, as a time.** There is no limit yet. It needs five CI runs of the suite `slow`, with the parent of commit `20898a908` as the base. That base has one queue.

Each of the five runs uses `runs` 5, `rounds` 1 and `cap_seconds` 240. The start of `slow-100` runs 100 slow views one at a time, for 1.2 s each. So the default cap of 90 s is too short. One round of all cases is approximately 25 minutes by this arithmetic, and a job has 60 minutes. The bench refuses other rounds and a shorter cap. The patch [`stream-cost-slow-inputs.patch`](../../notes/stream-cost-slow-inputs.patch) adds the same check to the first job of the workflow. Apply it before the first run.

`slow-limits-freeze.ts` makes the file `slow-limits.json` from the five reports. The limit of a case is the mean of the runs plus 3 standard deviations. The script refuses fewer than five runs. It also refuses a limit that the base does not break in each run. After the freeze, `slow-report.ts` fails a run that is beyond a limit.

The timed runs have the known slow views (`slow-*`) and the new slow views (`new-*`). The many short views have the virtual clock and the count on a real server.
