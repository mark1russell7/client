---
"@procedures/fs": patch
---

The file procedures tell what they read and wrote:

- `fs.read` and `fs.read.json` have the option `allowMissing`: a missing file gives `null`, with no time between a check and the read.
- `fs.write` replaces a file in one step. A file of another owner or group gets its bytes in place, so it keeps its owner. On Windows, a file that a program holds open also gets its bytes in place. The new mode `create` refuses an existing file. `fs.write.json` has the same mode.
- `fs.write` gives the code `ERR_FS_BAD_CONTENT` for a content that is not correct hex or base64. Before, it wrote the part before the first bad character.
- `fs.readdir` with stats gives an entry with no stats for a symlink that leads nowhere or a refused access, and continues.
- `fs.watch` of a file continues after another file takes its name, and it ends with `ERR_FS_WATCH_GONE` when its folder goes away.
- `editFile()` refuses a file that is not UTF-8 text, and it holds one lock for all names of a file.

These points are deprecated, and a later version changes each of them:

- `fs.exists` gives `false` for a path that the system does not let it examine. A later version gives the error of the system.
- `fs.glob` takes groups such as `@(a|b)`, ranges such as `{1..3}` and classes such as `[[:lower:]]`. A later version refuses them.
- An input drops a field that it does not know. A later version refuses such a field.

PATCH: repairs and new options, before 1.0.0.
