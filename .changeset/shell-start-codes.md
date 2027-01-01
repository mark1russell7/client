---
"@procedures/shell": minor
---

**Break:** the code of a start error names its cause, and no function reads the text of a result.

- A working folder that does not exist gives the error code `ERR_NO_WORKING_FOLDER` (`NO_FOLDER_CODE`), and the field `path` of the error has the folder. Before, the error was ENOENT of the program. ENOENT now always tells that the program is not there.
- `programNotFound` reads only the field `errorCode` of a result. Before, it also read the text of a result with no code. The packages for PowerShell, PDF files, OCR and speech use it, so an output with the same words is no failed start.

Migration:

1. Where a check for `ENOENT` also means a missing folder, add the code `NO_FOLDER_CODE`.
2. Give `programNotFound` a result with the field `errorCode`. Each result of `runCommand` and of `shell.run` has it.

MINOR: a break, before 1.0.0.
