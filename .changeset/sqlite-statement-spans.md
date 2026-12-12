---
"@procedures/eventlog": patch
"@procedures/ios-backup": patch
---

The two packages move to `@mark1russell7/sqlite` 0.9.0. A connection with the trace of `@mark1russell7/sqlite/otel` gives a CLIENT span to each statement, under the active span.

- `@procedures/ios-backup` opens each database with `sqliteTrace`. The name of the database in the spans is `Manifest.db` or `messages`. It is not the path of the file, because a path can hold the name of a person.
- `@procedures/eventlog` prepares each statement when a function first uses it, not at the open. A statement that is prepared before the SDK starts gets no span at any time. Thus a log that opens before the SDK starts gives spans after the start. The event log of `@mark1russell7/sqlite` prepares its append statements at the open, so open the log after the SDK starts.

SemVer: PATCH. Before 1.0.0, a new feature raises PATCH. The public API does not change.
