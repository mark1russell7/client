---
"@procedures/shell": minor
---

**Break:** the code of a start error names its cause.

- A working folder that does not exist, or that is no folder, gives the error code `ERR_NO_WORKING_FOLDER` (`NO_FOLDER_CODE`). Before, the error was ENOENT or ENOTDIR of the program.
- The field `path` of the error has the folder. ENOENT now always tells that the program is not there.

Migration: where a check for `ENOENT` also means a missing folder, add the code `NO_FOLDER_CODE`.

MINOR: a break, before 1.0.0.
