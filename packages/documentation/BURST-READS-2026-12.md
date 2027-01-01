# A burst of change reads at a short round trip

This record tells what a burst of change reads costs the other queries of a server, and who can start such a burst.

## The question

The store `MongoDocumentStorage` has a limit of change reads at one time: one twelfth of the pool, thus 8 reads on the default pool. Its objective is the p95 of the other queries of the pool, in round trips. That objective holds at a round trip of 20 ms.

At a short round trip, the work of the server sets the p95 of each client. So the measure here is the p95 of a probe query over its quiet p95. The probe is a query of the same pool, or a query of another client. The quiet p95 comes from the same job and case, with one read at a time.

## What the limit gains

Each number is the p95 with no limit over the p95 with the limit. A range has the lowest and the highest case. Each burst has 1,000 reads.

| Round trip | Same pool | Other client | Jobs | Run |
| --- | --- | --- | --- | --- |
| 0.5 ms | 2.0 to 7.8 | 2.5 to 4.1 | 3 | [42042004506](https://github.com/mark1russell7/client/actions/runs/42042004506) |
| 1.6 ms | 2.5 to 9.0 | 2.8 to 4.4 | 3 | [42064156945](https://github.com/mark1russell7/client/actions/runs/42064156945) |
| 5 ms | 3.9 to 8.9 | 2.2 to 5.4 | 6 | [42152997654](https://github.com/mark1russell7/client/actions/runs/42152997654) |

The limit helps at each short round trip, and in each job. It makes the burst 1.05 to 1.14 times shorter at 0.5 ms and 1.6 ms. At 5 ms, the burst is 1.1 to 2.1 times longer.

## What stays

With the limit, the other client still waits longer than in a quiet time:

| Round trip | p95 of the other client over its quiet p95 |
| --- | --- |
| 0.5 ms | 6.3 to 10.1 |
| 1.6 ms | 3.3 to 7.5 |
| 5 ms | 1.1 to 2.3 |

In the run at 5 ms, the p95 of the same pool is 7.7 ms to 15.5 ms. That is 1.3 to 2.7 times its quiet p95. With no limit it is 57 ms to 121 ms.

## Who can start a burst

- **One write of a value.** By default, a change event has ids and no values. So each live `HybridStorage` of that topic pulls the changes after the event. A topic with 1,000 live clients gives up to 1,000 change reads for one write. The pull after an event has no random delay.
- **A start of the server.** Each client subscribes again and pulls. The delay of the retries has a random part, so these reads are not all at the same time.

One write on a topic with at most 8 live clients stays within the limit of the default pool.

## The result

The limit stays as it is. No record of a run of an application shows a burst of this size at a short round trip. The numbers are from a bench with 1,000 reads. The path above shows that a topic with many live clients can make one.

There is no bound yet. A bound needs five jobs at each round trip, and the runs at 0.5 ms and 1.6 ms have three. The suite `read-bound` of `stream-cost.yml` gives them with `mongo_delay_ms` 0.5, 1.6 and 5, and with `base_arm` `after`.

A lower limit is not the repair. The work of the server sets the p95 here, and a lower limit only divides it over more time. Clients at the same version ask for the same changes. So one read can serve all of them, and that form has no measure yet.
