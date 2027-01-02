---
"@procedures/cue": patch
"@procedures/lib": patch
"@procedures/procedure": patch
---

The procedures read a file that can be missing in one call, and they make a new file with the mode `create`. Thus a file of another writer is never replaced. A path that the system does not let them examine is an error, and not a missing file.
