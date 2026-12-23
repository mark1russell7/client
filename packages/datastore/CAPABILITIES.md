# Capabilities

The contract tests of each adapter show the levels of this table. The last test of each suite compares its results with
the column of the adapter. The build stops for a level that no test shows.

- `store`: the store does the work.
- `core`: the core of the datastore does the work.
- `none`: no program does it, and the datastore refuses the call.

| Group | Capability | What it does | Memory | SQLite | Graph | MongoDB, replica set | MongoDB, single server | Event log | Series | GraphQL |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| read | `filter` | Filter, order and limit | core | store | core | core | core | core | core | core |
| read | `totals` | Group and totals | core | store | core | core | core | core | core | core |
| read | `link` | Follow a link | core | store | core | core | core | core | core | core |
| read | `full-join` | Keep the rows of each side | none | none | none | none | none | none | none | none |
| read | `sets` | Union, intersect and except | none | none | none | none | none | none | none | none |
| read | `path` | Follow a link many steps | none | none | none | none | none | none | none | none |
| read | `nested` | Open a list in a row | none | none | none | none | none | none | none | none |
| read | `search` | Search the text with a rank | core | none | none | none | none | core | core | core |
| read | `vector` | Find the nearest vectors | core | none | none | none | none | core | core | core |
| write | `commit` | Write many rows in one commit | store | store | store | store | none | none | none | none |
| write | `version` | Refuse a write over a newer row | store | store | store | store | store | none | none | none |
| write | `values` | Refuse a bad or missing value | core | core | core | core | core | none | none | core |
| write | `unique` | Hold a value one time | core | store | core | store | store | none | none | none |
| write | `keys` | Refuse a link to a missing row | core | store | core | core | none | none | none | none |
| transaction | `one-record` | Write one record, all or none | store | store | store | store | store | none | none | store |
| transaction | `one-container` | Write many records of one container, all or none | store | store | store | store | none | none | none | none |
| transaction | `snapshot` | Read many times at one moment | none | none | none | none | none | none | none | none |
| transaction | `serial` | Read and write as if alone | none | none | none | none | none | none | none | none |
| live | `feed` | Tell each change | store | store | store | store | none | none | none | store |
| live | `kept` | Keep the result of a view | none | none | none | none | none | none | none | none |
| speed | `index` | Index a column | none | none | none | none | none | none | none | none |
| speed | `explain` | Explain a query | none | none | none | none | none | none | none | none |
| define | `define-namespace` | Make a namespace | store | none | none | none | none | none | none | none |
| define | `define-container` | Make a container | core | store | store | core | none | none | none | none |
| define | `define-field` | Add a field | core | store | core | core | none | none | none | none |
| define | `define-type` | Change the type of a field | core | core | core | core | none | none | none | none |
| define | `define-rename` | Rename a definition | core | core | core | core | none | none | none | none |
| define | `define-move` | Move a container or a field | store | none | none | none | none | none | none | none |
| define | `define-drop` | Drop and restore a definition | core | core | core | core | none | none | none | none |
| define | `define-key` | Define a key | core | store | core | store | none | none | none | none |
| define | `define-index` | Define an index | core | none | none | none | none | none | none | none |
| define | `define-rule` | Define a rule of the values | core | core | core | core | none | none | none | none |
| define | `define-link` | Define a link of two tables | core | store | store | core | none | none | none | none |
| define | `define-relation` | Define a relation of two containers | none | none | none | none | none | none | none | none |
| key | `key-value` | Keep a value under a key | store | none | none | none | none | none | none | none |
| key | `key-scan` | List the keys of a prefix | store | none | none | none | none | none | none | none |
| key | `key-expiry` | Remove a key after a time | store | none | none | none | none | none | none | none |
| key | `key-swap` | Refuse a value over a newer value | store | none | none | none | none | none | none | none |
| key | `key-count` | Add to a number in one step | store | none | none | none | none | none | none | none |
| file | `file-value` | Keep a file with its type | store | none | none | none | none | none | none | none |
| file | `file-range` | Read a part of a file | store | none | none | none | none | none | none | none |
| file | `file-list` | List the files of a prefix | store | none | none | none | none | none | none | none |
| file | `file-versions` | Keep the versions of a file | store | none | none | none | none | none | none | none |
| file | `file-expiry` | Remove a file after a time | store | none | none | none | none | none | none | none |
| shape | `event-rows` | Give the events of a log as rows | none | none | none | none | none | store | none | none |
| shape | `time-rows` | Give the values of a series as rows | none | none | none | none | none | none | store | none |
| shape | `type-rows` | Give the objects of a service as rows | none | none | none | none | none | none | none | store |
