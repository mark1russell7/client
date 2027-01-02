---
"@procedures/client": patch
"@procedures/store": patch
---

A partition and a handler module stay in their own place. PATCH: both are repairs of a fault, and no export changes.

- `PARTITION_PATTERN` refuses a partition with a segment `.` or `..`. Before, a caller could ask for `../t2`, and a store that made a file path from the partition opened the file of another tenant.
- `createDynamicHandlerLoader` refuses a module name that leaves the package of a `*` entry, for example `express/../../x.mjs`. A name with an empty segment, a backslash, a percent sign or a control character is refused too.
