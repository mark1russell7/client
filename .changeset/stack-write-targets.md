---
"@procedures/collections": minor
---

This is a breaking change: a stack of the overlay writes only to layers that it reads.

- `resolveStacks` removes each write target that is not in the read stack of its rule. Before, a rule could send a write to a layer where the reader did not see it.
- With no target left, the writes go to the top layer of the read stack, as for a rule with no `write`.
- The function compares the resolved layers, so a variable and the name of its layer are the same target.

Migration: a rule that must write to a layer names that layer in `read` too. A rule whose write targets are all in `read` does not change.

MINOR: the write targets of such a rule change, before 1.0.0.
