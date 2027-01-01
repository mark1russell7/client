---
"@procedures/fs": patch
---

Small faults of the file procedures and the file helpers:

- `fs.read.json` removes a byte order mark at the start of the file. A file that is not JSON gives the code `ERR_FS_INVALID_JSON` with the path and the position, and the error shows no content.
- The error of `fs.read`, `fs.hash`, `fs.write` and `fs.write.json` has the path of the call, also for an open file and for the temporary file of an atomic write.
- Of the calls of `fs.mkdir` that start together for one path, only one gives `created: true`.
- `fs.rm` removes a symlink whose path ends with a slash, and keeps its target. With a root, it can remove a symlink that goes out of the root.
- `fs.watch` with a root gives no change of a place outside the root that a symlink goes to. With `recursive`, it also does not tell that such a symlink is new.
- `fs.readdir` sorts the entries of each folder by name, and it reads the stats of 16 entries together. An entry that goes away during the call, or a symlink with no target, has no stats. A subfolder that goes away during the call has no entries. Before, the call failed.
- `fs.read` takes a buffer of the size of the part to read. Before, each read took 1 MiB for each piece.
- The exported functions `read`, `write`, `mkdir`, `rm`, `readdir`, `copy`, `move` and `glob` have the defaults of the schemas.
- On macOS, two spellings of one path have one lock in `editFile()`.
- The hold of a root stays until the last nested call ends. A lock with many waiters gives each turn in the same time.
- `entryInRoot()` of `@procedures/fs/root` has the option `leadsOut`.
- Deprecated: `confineFsProcedures()`. Use `confineToRoot()`.
- Deprecated behaviour, which this release does not change. A later MINOR changes each one:
  - `fs.readdir` gives the type `other` for a symlink. The new type is `symlink`.
  - `editFile()` accepts an edit of the same file that its transform starts and does not wait for. Later, it is an error. Start that edit after the end of the outer edit.
  - `healNdjsonTail()` gives the exact length of a long line in `lineBytes`, and a line that starts the file can have one byte more than `maxLineBytes`. Later, `lineBytes` is a lower bound and not a limit to use, and each line has the same limit.
  - With a root, `fs.rm` removes a file whose path ends with a slash. Remove the slash.
