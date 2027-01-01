---
"@procedures/fs": patch
---

Small faults of the file procedures and the file helpers:

- `fs.read.json` removes a byte order mark at the start of the file. A file that is not JSON gives the code `ERR_FS_INVALID_JSON` with the path and the position, and the error shows no content.
- The error of `fs.read`, `fs.hash`, `fs.write` and `fs.write.json` has the path of the call, also for an open file and for the temporary file of an atomic write.
- Of the calls of `fs.mkdir` that start together for one path, only one gives `created: true`.
- `fs.rm` removes a symlink whose path ends with a slash, and keeps its target. With a root, it can remove a symlink that goes out of the root. With a root, a file whose path ends with `/`, `/.` or `/..` stays and gives `ENOTDIR`, as it does with no root.
- `fs.watch` with a root gives no change of a place outside the root that a symlink goes to. With `recursive`, it also does not tell that such a symlink is new.
- `fs.readdir` sorts the entries of each folder by name, and it reads the stats of 16 entries together. An entry that goes away during the call, or a symlink with no target, has no stats. Before, the call failed.
- `fs.read` takes a buffer of the size of the part to read. Before, each read took 1 MiB for each piece.
- The exported functions `read`, `write`, `mkdir`, `rm`, `readdir`, `copy`, `move` and `glob` have the defaults of the schemas.
- On macOS, two spellings of one path have one lock in `editFile()`.
- The hold of a root stays until the last nested call ends. A lock with many waiters gives each turn in the same time.
- `entryInRoot()` of `@procedures/fs/root` has the option `leadsOut`.
- Deprecated: `confineFsProcedures()` (use `confineToRoot()`), `FileTypeInputSchema`, `FileTypeInput` and `FileTypeOutput` (use the types of `fs.stat`).
