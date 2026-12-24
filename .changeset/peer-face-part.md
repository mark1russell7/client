---
"@procedures/peer": patch
---

A face of `createProcedureHost()` gets the part of the runner of service as the third argument of `start`. The part has a name, a kind, the instruments of the loops and the call context. Before, the host dropped that argument, so a loop of a face gave no metrics of the runner. A patch: the change is an addition.
