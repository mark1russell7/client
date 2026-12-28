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

**The timed runs.** With slow places, the p95 of each case is at most 1.5 times the p95 of the case with no slow partition. With one queue, the p95 is at least 10 times as long with 32 slow partitions, and at least 30 times with 100.
