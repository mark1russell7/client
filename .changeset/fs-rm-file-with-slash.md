---
"@procedures/fs": minor
---

This release has breaking changes. With a root, `fs.rm` of a file whose path ends with `/` or `/.` gives the code `ENOTDIR`, and the file stays. Before, the procedure removed the file. With no root, it gave `ENOTDIR` before too. This is the rule of Linux and macOS. On Windows, the system decides, as it does with no root.

Migration: give the path of a file with no slash at its end. A path of a folder or a symlink can still end with a slash.

Consumers: no package of this repository gives `fs.rm` the path of a file with a slash at its end. A host with `createFsModule({ root })` or `confineToRoot()` that does this needs the migration.
