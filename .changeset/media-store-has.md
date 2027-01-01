---
"@procedures/media": patch
---

The store of the entry `./store` has the method `has(id)`, and its type is the new interface `CheckedMediaStore`. The method tells if the store has the record and each chunk of a complete file, and it reads no chunk. It also operates over a byte store that only reads, so a host can check a snapshot of a backup with no restore. Each call gives a span `media.has` and a point of the histogram `procedures.media.duration`. No procedure uses the method.
