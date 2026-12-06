---
"@procedures/lib": patch
---

`lib new` copies the publish fields of the group package (`homepage`, `bugs`, `license`, `author`, `publishConfig`, and `repository` with the folder of the new package) and its license file. Each entry gets the condition `default`. Before, the package check and the conventions refused each new package. A patch: a bug fix.
