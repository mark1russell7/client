# Capabilities

The contract tests of each adapter show the levels of this table. The last test of each suite compares its results with
the column of the adapter. The build stops for a level that no test shows.

- `store`: the store does the work.
- `core`: the core of the datastore does the work.
- `none`: no program does it, and the datastore refuses the call.

| Group | Capability | What it does | Memory | SQLite | Postgres | MySQL | MariaDB | DuckDB | Redis | etcd | Folder | S3 | S3, no preconditions | Nodes and edges | MongoDB, replica set | MongoDB, single server | Event log | Series | GraphQL |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| read | `filter` | Filter, order and limit | core | store | store | store | store | store | none | none | none | none | none | core | core | core | core | core | core |
| read | `totals` | Group and totals | core | store | store | store | store | store | none | none | none | none | none | core | core | core | core | core | core |
| read | `link` | Follow a link | core | store | store | store | store | store | none | none | none | none | none | core | core | core | core | core | core |
| read | `full-join` | Keep the rows of each side | core | core | core | core | core | core | none | none | none | none | none | core | core | core | core | core | core |
| read | `sets` | Union, intersect and except | core | core | core | core | core | core | none | none | none | none | none | core | core | core | core | core | core |
| read | `path` | Follow a link many steps | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| read | `nested` | Open a list in a row | core | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| read | `search` | Search the text with a rank | core | core | core | core | core | core | none | none | none | none | none | core | core | core | core | core | core |
| read | `vector` | Find the nearest vectors | core | core | core | core | core | core | none | none | none | none | none | core | core | core | core | core | core |
| write | `commit` | Write many rows in one commit | store | store | store | store | store | store | none | none | none | none | none | store | store | none | none | none | none |
| write | `version` | Refuse a write over a newer row | store | store | store | store | store | store | none | none | none | none | none | store | store | store | none | none | none |
| write | `values` | Refuse a bad or missing value | core | core | core | core | core | core | none | none | none | none | none | core | core | core | none | none | core |
| write | `unique` | Hold a value one time | core | store | store | store | store | core | none | none | none | none | none | core | store | store | none | none | none |
| write | `keys` | Refuse a link to a missing row | core | store | store | store | store | core | none | none | none | none | none | core | core | none | none | none | none |
| transaction | `one-record` | Write one record, all or none | store | store | store | store | store | store | none | none | none | none | none | store | store | store | none | none | store |
| transaction | `one-container` | Write many records of one container, all or none | store | store | store | store | store | store | none | none | none | none | none | store | store | none | none | none | none |
| transaction | `snapshot` | Read many times at one moment | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| transaction | `serial` | Read and write as if alone | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| live | `feed` | Tell each change | store | store | store | none | none | none | none | none | none | none | none | store | store | none | none | none | store |
| live | `kept` | Keep the result of a view | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| speed | `index` | Index a column | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| speed | `explain` | Explain a query | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| define | `define-namespace` | Make a namespace | store | none | store | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| define | `define-container` | Make a container | core | store | store | store | store | store | none | none | none | none | none | store | core | none | none | none | none |
| define | `define-field` | Add a field | core | store | store | store | store | store | none | none | none | none | none | core | core | none | none | none | none |
| define | `define-type` | Change the type of a field | core | core | core | core | core | core | none | none | none | none | none | core | core | none | none | none | none |
| define | `define-rename` | Rename a definition | core | core | core | core | core | core | none | none | none | none | none | core | core | none | none | none | none |
| define | `define-move` | Move a container or a field | store | none | store | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| define | `define-drop` | Drop and restore a definition | core | core | core | core | core | core | none | none | none | none | none | core | core | none | none | none | none |
| define | `define-key` | Define a key | core | store | store | store | store | core | none | none | none | none | none | core | store | none | none | none | none |
| define | `define-index` | Define an index | core | core | core | core | core | core | none | none | none | none | none | core | core | none | none | none | none |
| define | `define-rule` | Define a rule of the values | core | core | core | core | core | core | none | none | none | none | none | core | core | none | none | none | none |
| define | `define-link` | Define a link of two tables | core | store | store | store | store | core | none | none | none | none | none | store | core | none | none | none | none |
| define | `define-relation` | Define a relation of two containers | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| key | `key-value` | Keep a value under a key | store | store | none | none | none | none | store | store | none | none | none | none | none | none | none | none | none |
| key | `key-scan` | List the keys of a prefix | store | store | none | none | none | none | store | store | none | none | none | none | none | none | none | none | none |
| key | `key-expiry` | Remove a key after a time | store | store | none | none | none | none | store | store | none | none | none | none | none | none | none | none | none |
| key | `key-swap` | Refuse a value over a newer value | store | store | none | none | none | none | store | store | none | none | none | none | none | none | none | none | none |
| key | `key-count` | Add to a number in one step | store | store | none | none | none | none | store | store | none | none | none | none | none | none | none | none | none |
| key | `key-feed` | Tell each change of a key | store | store | none | none | none | none | store | store | none | none | none | none | none | none | none | none | none |
| file | `file-value` | Keep a file with its type | store | none | none | none | none | none | none | none | store | store | store | none | none | none | none | none | none |
| file | `file-range` | Read a part of a file | store | none | none | none | none | none | none | none | store | store | store | none | none | none | none | none | none |
| file | `file-list` | List the files of a prefix | store | none | none | none | none | none | none | none | store | store | store | none | none | none | none | none | none |
| file | `file-versions` | Keep the versions of a file | store | none | none | none | none | none | none | none | store | store | store | none | none | none | none | none | none |
| file | `file-expiry` | Remove a file after a time | store | none | none | none | none | none | none | none | store | store | store | none | none | none | none | none | none |
| file | `file-swap` | Refuse a file over a newer file | store | none | none | none | none | none | none | none | store | store | none | none | none | none | none | none | none |
| file | `file-grace` | Give a deleted file back | store | none | none | none | none | none | none | none | store | store | store | none | none | none | none | none | none |
| file | `file-feed` | Tell each change of a file | store | none | none | none | none | none | none | none | store | none | none | none | none | none | none | none | none |
| document | `document-value` | Keep a nested document | store | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-list` | List the documents | store | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-swap` | Refuse a document over a newer one | store | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-key` | Hold a nested value one time | store | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-guard` | Refuse a bad document of a different program | none | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-index` | Index a nested field | none | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-search` | Find documents by their words | store | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-expiry` | Remove a document after a time | store | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-size` | Keep the newest documents of a size | store | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| document | `document-time` | Keep the documents in the order of the time | store | none | none | none | none | none | none | none | none | none | none | none | store | store | none | none | none |
| graph | `graph-value` | Keep nodes and edges of a kind | none | none | none | none | none | none | none | none | none | none | none | store | none | none | none | none | none |
| graph | `graph-ends` | Refuse an edge with a wrong end | none | none | none | none | none | none | none | none | none | none | none | store | none | none | none | none | none |
| graph | `graph-list` | List the nodes and the edges of a kind | none | none | none | none | none | none | none | none | none | none | none | store | none | none | none | none | none |
| graph | `graph-swap` | Refuse a node or an edge over a newer one | none | none | none | none | none | none | none | none | none | none | none | store | none | none | none | none | none |
| graph | `graph-key` | Hold a value of a node or an edge one time | none | none | none | none | none | none | none | none | none | none | none | store | none | none | none | none | none |
| graph | `graph-index` | Find nodes and edges by an index | none | none | none | none | none | none | none | none | none | none | none | store | none | none | none | none | none |
| shape | `event-rows` | Give the events of a log as rows | none | none | none | none | none | none | none | none | none | none | none | none | none | none | store | none | none |
| shape | `time-rows` | Give the values of a series as rows | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | store | none |
| shape | `type-rows` | Give the objects of a service as rows | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | none | store |
| feature | `feature-table` | Keep a table with the words of the store | none | store | store | store | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-view` | Keep a view in the store | none | store | store | store | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-kept-view` | Keep a view with its rows | none | none | store | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-check` | Refuse a row with a check | none | store | store | store | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-generated` | Calculate a column in the store | none | store | store | store | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-sequence` | Count with a sequence | none | none | store | none | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-index` | Keep an index with the words of the store | none | store | store | store | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-partial-index` | Index the rows of a condition | none | store | store | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-partition` | Divide a table into partitions | none | none | store | store | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-trigger` | Run a trigger at a write | none | store | store | store | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-routine` | Keep a function or a procedure | none | none | store | store | store | none | none | none | none | none | none | none | none | none | none | none | none |
| feature | `feature-type` | Keep a type with its values or its parts | none | none | store | none | none | none | none | none | none | none | none | none | none | none | none | none | none |
| native | `native-read` | Read in the language of the store | none | store | store | store | store | store | store | store | store | none | none | store | store | none | none | none | none |
| native | `native-write` | Write in the language of the store | none | store | store | store | store | store | store | store | none | none | none | store | store | none | none | none | none |
