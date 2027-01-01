---
"@procedures/fs": minor
---

The file procedures tell what they read and wrote:

- `fs.read` and `fs.read.json` have the option `allowMissing`: a missing file gives `null`, with no time between a check and the read.
- `fs.write` replaces a file in one step, and its new mode `create` refuses an existing file. `fs.write.json` has the same mode.
- `fs.write` gives the code `ERR_FS_BAD_CONTENT` for a content that is not correct hex or base64. Before, it wrote the part before the first bad character.
- `fs.glob` has one search for all options. It gives an error for a `cwd` that is not a folder, and it names the folders that it could not read in `skipped`.
- **Break:** the groups `+(...)`, `@(...)` and `!(...)` and the escape with a backslash are no longer a part of the patterns of `fs.glob`. Use braces and sets.
- `fs.readdir` with stats gives an entry with no stats for a symlink that leads nowhere, and continues.
- `fs.watch` of a file continues after another file takes its name, and it ends with `ERR_FS_WATCH_GONE` when its folder goes away.
- `editFile()` refuses a file that is not UTF-8 text, and it holds one lock for all names of a file.
