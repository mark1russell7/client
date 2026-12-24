---
"@procedures/media": patch
---

A second copy of a media store. The new entry `@procedures/media/copy` copies each complete file and each document to a second blob store of `@mark1russell7/backup` (`copyMedia`). It checks the SHA-256 of each file in both copies (`verifyMedia`), and it writes a lost or bad file from the other copy (`repairMedia`). `createMediaCopyModule` gives the procedures `media.copy`, `media.verify` and `media.repair`, and `mediaCopyLoop` gives the scheduled run. A round fails while one copy has a lost or bad file. Each step has a span, a point of `procedures.media.copy.duration` and a log record of a failure.

A patch: a feature before 1.0.0.
