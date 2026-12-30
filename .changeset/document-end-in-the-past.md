---
"@procedures/datastore": patch
---

A write of a document whose end is in the past now removes the document of that id at once, for a store that keeps its documents over keys. Before, a read in the first millisecond after the write found the document.
