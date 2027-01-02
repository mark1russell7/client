---
"@procedures/gh": patch
---

`readBehindMerge` also reads the old path of a renamed file. A commit that moves a workflow or a manifest out of its place is now a change of a blocked file, as a move into that place was. The limit of the files of a compare still counts each renamed file one time.

PATCH: a repair, before 1.0.0.
