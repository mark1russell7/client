---
"@procedures/archive": patch
"@procedures/datastore": patch
---

A call holds only its own root folder. Calls of two different roots do not wait for each other. The wait has a limit of 60,000 milliseconds, and the call then gives `TIMEOUT`. The wait of an archive procedure also ends at the abort of the signal of its call.
