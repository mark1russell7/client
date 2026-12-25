---
"@procedures/client": patch
"@procedures/peer": patch
---

Each line that the core writes with no logger is a log record of OpenTelemetry too, in the scope `@procedures/client`. The record has the trace of the call, and a mark replaces each secret in it. The console gets the same lines as before. The function `logAttributes()` gives the attributes of the fields of a line, and the log records of a host use it.

The browser entry also exports `multiplyProcedure` and `sumProcedure`, and a bundle that imports them gets no other math procedure.
