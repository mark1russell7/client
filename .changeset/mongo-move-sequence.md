---
"@procedures/mongo": patch
"@procedures/bundle-mcp": patch
---

`MongoDocumentStorage` has `moveToPartitionSequence()`, and the package has the procedure `mongo.collections.moveSequence`. With all processes stopped, they move a live collection from one counter to a counter for each partition. A reader from before the move gets a full result, and a process that still uses one counter gets a clear error.
