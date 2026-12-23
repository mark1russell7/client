---
"@procedures/store": patch
---

After the death of the leader tab, an older write of one tab no longer replaces a newer write of another tab in the queue of the next leader. Each tab sends its batches again when no leader acknowledged them, and the tabs answer in any order. The next leader now keeps the last write of each id, as its copy got them. Before, the newer write could go with no call of `onDropped`.
