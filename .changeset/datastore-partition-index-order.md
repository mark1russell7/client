---
"@procedures/datastore": patch
---

A copy of a Postgres store keeps the indexes of a partition. The adapter now makes the index of a table before the indexes of its partitions. Before this change, a new index of the table took an equal index of a partition as a part of itself. That index then was not in the list of the features.
