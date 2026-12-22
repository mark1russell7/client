---
"@procedures/store": patch
---

Two parts for an application with many partitions and frequent changes.

- `joinHints(feed, { window })` gives a feed with at most one hint in each window. The hints of a window join into one hint, so many small writes make few pulls. A joined hint keeps `reset`, and a lost hint between its parts makes a pull.
- `mapStorageKeys(inner, map)` gives a storage with other keys inside, for example `<scope>|<id>`. The changes and the version conflicts have the ids outside. `prefixKeyMap(prefix)` makes the map of a prefix.

A patch: new exports before 1.0.0.
