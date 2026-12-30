---
"@procedures/fs": patch
"@procedures/store": patch
"@procedures/geo": patch
"@procedures/archive": patch
"@procedures/s3": patch
"@procedures/browser": patch
"@procedures/sqlite": patch
"@procedures/node": patch
"@procedures/server": patch
"@procedures/snapshot": patch
---

The atomic write of a file has one home, the entry `./atomic` of `@mark1russell7/files`.

- `@procedures/fs/files` exports `writeFileAtomic()` and `writeFileAtomicSync()` from the home. The names and the options are the same.
- A close of the temporary file that fails does not close the same descriptor two times.
- The file stores of `@procedures/store` and the kept tiles of `@procedures/geo` use the function of the home. The program store now flushes its file to the disk before the rename.
- An archive, a download of S3, a shot of a page and a copy of a database try the last rename again while Windows holds the target.
