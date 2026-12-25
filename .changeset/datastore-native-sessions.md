---
"@procedures/datastore": patch
---

The native texts of a store work on more stores. The graph store on SQLite and on Neo4j, the etcd store and the folder store
give `store.native.read`, and all of them but the folder store give `store.native.write`.

A read runs in a session that the store itself makes read-only. SQLite uses its authorizer, Neo4j uses the access mode of the
transaction, and etcd accepts only a range request. A write in a read gives the error `READ_ONLY`. The index of the folder
store takes a read only, because the files are the truth. The S3 store gives the reason why it has no native text.
A graph store of your own can give the new optional part `native` of `GraphStore`.
