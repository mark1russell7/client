---
"@procedures/fs": minor
---

`fs.copy` and `fs.move` give the same tree, or they change nothing.

- **Breaking:** with `overwrite`, a folder replaces a folder as a whole. Files that are only in the old folder are **removed**. Before, `fs.copy` kept them, and `fs.move` failed on one disk and kept them on a second disk.
- **Breaking:** a copy into the root itself is refused with `FORBIDDEN`, because a copy replaces its destination.
- **Breaking:** a copy keeps the times of each entry. Before, the copy had the time of the call.
- **Breaking:** a symlink stays a symlink with the same target text. Before, a copy changed a relative target into an absolute path in the source. With `recursive: false`, it copied the file behind the symlink.
- **Breaking:** a symlink at the destination of a copy is replaced, and its target does not change. The destination of a copy refuses a device.
- **Breaking:** the error codes are the same for the two procedures: `EEXIST` for an existing destination, `EISDIR` and `ENOTDIR` for a file and a folder, and `EINVAL` for a folder in itself.
- New: `merge` of `fs.copy`. With `overwrite`, it keeps the files that are only in the old folder.
- Fixed: without `overwrite`, two calls at the same time do not write over each other. The system refuses the second name.
- Fixed: a copy or a move that fails or stops leaves no part, and the destination is as it was. Thus the same call can start again.
- Fixed: a move to a second disk keeps the relative symlinks and the times. It deletes the source only after the whole copy has its name.

Migration:

1. Does your call of `fs.copy` with `overwrite: true` add files to a folder? Add `merge: true`.
2. To copy into the root, copy each entry of the source to its own destination.
3. To copy the file behind a symlink, give the path of that file.
