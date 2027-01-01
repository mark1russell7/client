---
"@procedures/client": patch
"@procedures/access": patch
"@procedures/mongo": patch
---

A subscriber with a rule of the rows gets better change hints.

- `watchStorageChanges()` gives each hint the row before the change and the row after it. A subscriber with a rule gets the ids of its rows, and the delete of each row that leaves its rule. The row before needs `changeStreamPreAndPostImages` on the collection.
- The hint of a raw write carries the row from before that raw write, and each row since then. `HintImages` has the new optional list `between` for them. When a write of the same process comes before the adoption of the raw write, the watcher publishes that write too. The watcher keeps these rows for 10,000 documents. Over that limit, it drops them, and each of their partitions gets one reset hint.
- `CollectionAdmission` has the new optional function `rightsKey`. A re-check of a subscription that gets another key gives a `reset` hint, also after `recheck.maxAge` with no signal.
- `@procedures/access` exports `accessAdmitsAll()` and `accessRightsKey()`, from the same rules as `accessAdmitItem()`. `Access` has the new method `conditionsOn()`.

PATCH: new optional parts and new exports, before 1.0.0. A collection without `rightsKey` has the re-checks of before.
