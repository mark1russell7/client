---
"@procedures/store": minor
"@procedures/shell": patch
"@procedures/schedule": patch
---

The program store keeps each saved program, also with a bad record, a slow writer or a second host.

- **Break:** `put()` of a `ProgramStore` gives the stored record. A store of another package must return it. `programs.save` gives this record, and not the record of a later writer.
- **Break:** `procedure.sync` writes a program only over the version that the registry loaded or wrote. A newer program of another host stays, and it is in `conflicts`. A program with no change is not written.
- **Break:** `list()` leaves out a bad record. Before, one bad record stopped each read and each write of all programs. The new `badRecords()` names it, `get()` of its key gives `BadProgramRecordError`, and `put()` and `delete()` of its key work.
- `FileProgramStore` uses the lock of `@procedures/shell`. A slow writer renews its lock, and a writer that lost its lock writes nothing (the code `LOCKED`). The new option is `staleMs`.
- A load, a sync and `procedure.store` keep the name and the description of a program.
- All copies of the package in one process see the same attached stores.
- The first example of the README runs, and a test runs it.
- `@procedures/shell/lock` has the new function `ownsLock()`. `FileScheduleStore` uses it in place of its own copy.

What to do after the update:

- Return the stored record from `put()` of a `ProgramStore` of your own.
- Read `conflicts` of the answer of `procedure.sync`, and load the newer program before the next write.
- Call `badRecords()` to find the records that `list()` leaves out.

MINOR for `@procedures/store`: a break, before 1.0.0. PATCH for the other two: a new export, and a change with no effect on the API.
