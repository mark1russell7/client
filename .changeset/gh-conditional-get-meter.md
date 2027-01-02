---
"@procedures/gh": patch
---

The conditional GET client and the GraphQL meter of `@procedures/gh` are safer.

- The ETag folder and its files are only for the user of the process. A failed write leaves no temporary file.
- The store keeps an answer for its URL, its API version and its `accept` header. The first read after the update is thus a full read.
- `maxBodyChars` limits the length of a body. A limit, a floor or a span that is not valid is a `RangeError`.
- An answer that comes late does not replace the budget of a newer answer.
- `readCallCountFile` gives no records for a file that does not exist, and it throws each other error.
- The first read of the GraphQL budget has a limit of 30 seconds (`readTimeoutMs`). A failed read writes a WARN record.

PATCH: additions and repairs, before 1.0.0.
