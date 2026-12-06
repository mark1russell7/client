---
"@procedures/client": patch
---

The procedure server has the option `exposeTo`: the expose rule of each principal. A call outside the rule gets the `NOT_FOUND` of a path with no procedure. `procedure.list`, `procedure.manifest` and each nested call of a data-driven procedure obey the rule. Thus a host can give each workspace only its own procedures.
