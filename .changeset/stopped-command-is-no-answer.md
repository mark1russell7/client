---
"@procedures/kube": patch
"@procedures/linux-net": patch
"@procedures/ocr": patch
"@procedures/pdf": patch
"@procedures/pnpm": patch
"@procedures/powershell": patch
"@procedures/ps": patch
"@procedures/schtasks": patch
"@procedures/speech": patch
---

A stopped command is no answer. These packages read the exit code 1 or the output of a program as an answer, for example "no such process". A program that a time limit, an abort or a signal stopped has the exit code 1 too, so the caller got a wrong answer. Now the procedure throws an error that names the cause. `pnpm.outdated` gives `success: false` with the cause.
