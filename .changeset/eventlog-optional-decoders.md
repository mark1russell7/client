---
"@procedures/eventlog": patch
---

The checks of an event and of a catalog entry use the decoders of `@mark1russell7/optional/read` 1.8.0: the pattern, the field that can be absent, the list with unique items and the JSON value with a depth limit. The package drops its own copies. Each check gives the same result and the same error.
