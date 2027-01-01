---
"@procedures/shell": minor
---

**Break:** `programNotFound` reads only the field `errorCode` of a result. Before, it also read the text of a result with no code. The packages for PowerShell, PDF files, OCR and speech use it, so an output with the same words is no failed start.

Migration: give `programNotFound` a result with the field `errorCode`. Each result of `runCommand` and of `shell.run` has it.

MINOR: a break, before 1.0.0.
