---
"@procedures/eventlog": patch
---

The second part of the log of durable events.

- `log.sweep` and `sweepLoop` remove old events by the retention rule of their type, and `log.redact` removes the body of one event. The head does not go down. An append in a removed range is refused with `PRUNED_RANGE`.
- `followEvents` follows a topic as a stream, with a doorbell (`createDoorbell`) and `SLOW_CONSUMER`.
- `consumeStep`, `openProcessed`, `openOutbox` and `outboxLoop` give delivery at least once, and `log.deadLetters` keeps each failure as data.
- The new entry `@procedures/eventlog/procedures` has the procedures `eventlog.*`.
- Two answers have new values: an append can give `redacted`, and `followStep` can give a reset with `CURSOR_PRUNED`. A read can have the field `pruned`. A refused or conflicting event leaves a dead letter.
- The package moves to `@mark1russell7/sqlite` 0.10.1. The open of a log adds its new columns and tables.

SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
