---
"@procedures/eventlog": patch
---

The new entry `@procedures/eventlog/thread` has `openLogThread` and `openEventlogThreadHost`: the log on one SQLite file, with its connection in a worker thread. An append of `openLog` holds the event loop until the disk has the commit, which is up to three syncs. With the log in a thread, the event loop turns while the disk writes, and the durability and the file stay the same. `archiveStep` and `sweepLoop` now also take a log whose functions give promises.
