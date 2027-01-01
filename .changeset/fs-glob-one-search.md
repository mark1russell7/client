---
"@procedures/fs": minor
---

**Break:** `fs.glob` has one search for all options, and a pattern cannot block the process.

- A group such as `+(a|b)`, a range such as `{1..9}`, a class such as `[[:alpha:]]` and a `..` after a wildcard give the code `ERR_FS_BAD_PATTERN`. A backslash is a separator, and no escape.
- A `cwd` that does not exist gives `ENOENT`, and a `cwd` that is not a folder gives `ENOTDIR`. Before, the answer was an empty list.
- The output names the folders that the search could not read in the new field `skipped`, and each link whose target is below such a folder.
- The search limits the letters, the stars and the alternatives of a pattern (`ERR_FS_PATTERN_TOO_LARGE`), and the time of its matches (`ERR_FS_PATTERN_TOO_SLOW`).
- A search lets the other work of the process run each 10 milliseconds, so an abort arrives.

Migration:

1. Write `{a,b}` for `@(a|b)`, `{1,2,3}` for `{1..3}`, and a set such as `[a-z]` for `[[:lower:]]`. Use a search with braces for each other group.
2. Write a character that has a meaning in a set, for example `[(]` for `\(`.
3. Where a folder can be missing, catch `ENOENT` in the caller.

MINOR: a break, before 1.0.0.
