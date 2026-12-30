---
"@procedures/fs": minor
---

The file procedures under a root stay in the root for more kinds of path. Each refusal has the code `FORBIDDEN` and the reason `outside-root`.

- **Breaking:** `fs.rm` and `fs.move` refuse the root itself, and `fs.write.json` refuses it as its file.
- **Breaking:** `fs.rm`, `fs.move` and the destination of `fs.copy` refuse a symlink that is outside the root, also when it goes into the root.
- **Breaking:** `confineToRoot()` refuses a name when a program reads another path than the check. This occurs for a `..` after a symlink.
- `fs.glob` opens no folder outside the root. A wildcard or a brace group does not enter a symlink to a folder. The names before the first wildcard still can go through a symlink in the root.
- One symlink that has no real path does not stop a search. `fs.glob` leaves it out.
- `@procedures/fs/root` has the new functions `entryInRoot()` and `isSamePath()`.

Migration for a host with a root:

1. To empty the root, remove each of its entries, not the root itself.
2. To replace the root folder, use the host process, not a procedure.
3. Give each name without a `..` after a symlink.
4. For the files behind a symlink in the root, give the names of the symlink: `link/**`, not `*/**`.
