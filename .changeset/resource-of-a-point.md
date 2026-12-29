---
"@procedures/sink": patch
---

A point in the answer of `sink.points` has the new optional field `resource`: the attributes of its resource, for example `host.name`.

The sink sends this field, but the schema of the answer dropped it. With the field, a caller tells apart the points of two computers with the same service. The field is null for a point that an old sink stored. An older sink gives no such field.
