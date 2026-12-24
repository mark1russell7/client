---
"@procedures/datastore": patch
---

The features of a Postgres store have the kind `type`: a list of values (`AS ENUM`) or a list of parts. A table with its own text can have a column of the type, and a column with an array of it. A new value goes into the type in place. A change that takes a value away is a refusal. The capability list has the new line `feature-type`.
