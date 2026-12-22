---
"@procedures/shell": patch
---

A reader of a POSIX command line that starts no shell.

- The new function `readCommandLine` gives the argument list of each command of an `&&` list. It reads plain words, quoted words and a backslash before a character. For each other form it gives the position and the reason, and no words.
- The new procedure `shell.parse` gives the same result. It starts no program and reads no file.

A patch: the rule for 0.x gives a PATCH for a new feature.
