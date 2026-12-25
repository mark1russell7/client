---
"@procedures/media": patch
---

The new entry `@procedures/media/shelf` keeps the open uploads of a page that sends the files itself, for example in parts to a cloud store.

`uploadShelf({ database })` keeps each upload with its files and the ETag of each part in IndexedDB. A new page then sends only the missing parts, and a second tab waits for the lock of the upload.
