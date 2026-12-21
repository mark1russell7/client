---
"@procedures/eventlog": patch
---

Each event type has switches for its delivery, and the log can be on two hosts.

- A catalog entry can have `options`: 14 switches, for example `delivery`, `order`, `durability`, `retention` and `retry`. A rule refuses a contradiction. `optionsId` gives one id for each set, and `promisesOf` tells what a set holds. An entry with no `options` keeps its behaviour.
- `openSubscription` is a consumer that obeys the switches: credit, leases, retries, lanes, groups, delays, expiry and old versions. Each outcome is a point of the counter `procedures.eventlog.deliveries`.
- `EventBackend` is the interface of a log. `openMemoryLog` is a log in memory. `openReplicatedLog` and `openReplica` are a primary and a replica, with epochs, so that an old primary can append no more after a failover.
- `simulate` and `promiseBreaks` are the conformance suite for each backend.
- `archiveStep` and `archiveLoop` move old events to a backup store.
- The new entry `@procedures/eventlog/options` has no Node import, so a page can use it. `eventOptionsProcedures` and `replicaProcedures` are new procedures. A host of `openEventlogHost` also has `eventlog.options.*`.

A patch: the rule for 0.x gives a PATCH for a new feature. No export goes away. `eventlogProcedures` and `followEvents` accept each backend, and the log of `openLog` is one.
