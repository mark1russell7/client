---
"@procedures/gh": patch
---

The `flush` of `fileEtagStore` prunes the folder only after a write. A process that only reads answers does not read the state of each file at its end. In a folder of 8,000 answers, that read was most of the time of a short command.
