---
"@procedures/datastore": patch
---

The Postgres adapter finds the tables of its store one time when it reads the definitions. Before, each part of that read looked through the catalogs of the whole database, so an open and a change of the catalog became slower with each other schema of the database.
