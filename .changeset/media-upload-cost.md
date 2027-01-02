---
"@procedures/media": patch
---

The cost of an upload grows with its count of chunks, and the cost of a put or a status grows with the count of files. Before, each cost was the square of the count.

- The record of an upload has the merged ranges, and the names of the refs have the start of each part. A record of an earlier version stays readable.
- An upload takes at most 1,024 chunks of fewer than 4 KiB. A chunk that fills its gap does not count.
- An upload has at most 4,096 separate ranges. A chunk that touches one of them is always possible.
- A chunk over a limit gets the code `BAD_CHUNK`.
- `putDocument`, `status` and `embedMedia` make the table of the files one time.

PATCH: a repair, before 1.0.0. The default upload client sends chunks of 512 KiB, so no limit changes it.
