---
"@procedures/media": patch
"@procedures/store": patch
---

An upload goes on after a reload of the page or a lost network. The new entry `@procedures/media/resume` keeps each open upload in IndexedDB (`uploadKept`, `indexedDbUploadJournal`), and `keepUploadsGoing` goes on with it at the load of the page and when the network is back. It sends only the chunks that the store does not have. `uploadMedia` has the new options `start`, `onStored` and `network`: a try with no network does not count. Each upload has a span, a duration, a count of its bytes and a log record of a failure.

`@procedures/store/indexeddb` exports `IdbStoreConnection`, one object store in its own database for a package with its own records.

A patch: a feature before 1.0.0.
