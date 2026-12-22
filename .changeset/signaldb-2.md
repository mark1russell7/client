---
"@procedures/signaldb": minor
"@procedures/collections": patch
---

`SignalDbStorage` takes a collection of SignalDB 1 (`^1.8.1`) or SignalDB 2 (`^2.0.1`). The writes of SignalDB 2 give promises, and the storage waits for them. The observers get the changes of one id in their order, also when the app writes during a write of the storage. With SignalDB 1, a write that the app makes during the last read of the first load is not lost.

Breaking for the types: `SignalDbCollection` is now an interface with the members that the storage uses, not the class `Collection` of SignalDB 1. A `Collection` of the two versions fits it. Code that reads other members through `SignalDbCollection` must use the type `Collection` of `@signaldb/core`.

`@procedures/collections` has the new function `valuesEqual(a, b)`: it compares two JSON values by their content.
