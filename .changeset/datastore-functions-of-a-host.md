---
"@procedures/datastore": patch
---

A host with pages over its stores needs fewer functions of its own.

- The new entry `./sqlite-file` has a SQLite file as a full store with tables, keys, documents and files. `withSqliteFile` opens it for one work. `testSqliteFile` tells in one reason if a file is good, and `entryEnds` gives the end times of entries.
- The new entry `./entries` has the save and the delete of documents, keys and files. `saveEntries` and `deleteEntries` check each entry before the first write, and a refusal has words for a person. A change of a time limit needs the right of a delete.
- `checkDraft` of `./migrate` checks the changes of a define form against the rights of a person, before a plan and with no open store.
- `capabilityRows`, `capabilityLine`, `linesWithout` and `readOnlyList` of `./contract` give the capability list of a store as the rows of a page.
- `describedTables` and `storedFields` of `./define` give the tables of a catalog and the fields of its containers.
- The telemetry has the new operations `open`, `save-entries` and `delete-entries`. An open datastore has the method `observed` for the last two.
- `folderAdapter` has the new option `busyTimeoutMs`, the time that a call waits for a second process.
- The capability list has the graph lines `graph-swap` and `graph-ends` as writes.
