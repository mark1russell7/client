---
"@procedures/store": patch
---

A write of one tab is no longer lost when an older write of another tab arrives after it. A write during the work on a conflict is no longer lost.

- The leader took the order of the messages as the order of the writes. Thus a late message of an older write replaced a newer write in the queue and in the copies, with no call of `onDropped`. Each batch has its time and the numbers of the batches that its tab had, and the later write wins.
- With the policy `merge`, a write during the merge stays the last write of the queue. Before, the older merged value went behind it.
- A conflict removes the queued write only after the local copy has the result. Before, a leader that stopped in that time could leave a queue store without the write.
- An item that the application deleted while no tab led does not come back when the next leader loads its queue.
- A new tab deletes its own item when the leader got the write and deleted the item before the snapshot.

A tab of an older release sends no time. For its writes, the order of the messages decides, as before.
