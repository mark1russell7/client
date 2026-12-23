---
"@procedures/datastore": patch
"@procedures/access": patch
"@procedures/apps": patch
---

One set of operations also for documents, with a bulk write and a stream as procedures.

- `Datastore.data` and `Datastore.transact` take a container of documents. Each write of a document is its own commit, so a transaction of many documents is refused before the first write, with the reason.
- `Documents.delete` and `StoreDocuments.delete` have the option `expectedVersion`. The capability `document-swap` holds it, and its contract test checks it.
- The new procedure `datastore.data.stream` gives a container of any shape as a stream of pages. It asks the host for the right before each page.
- The new procedure `datastore.data.writeMany` writes many records, and gives the count of the records that stay. `writeMany` has the option `onWritten`.
- The rights `tables.read` and `tables.write` of an app permit the two new procedures.

A patch: new functions and new options, before 1.0.0.
