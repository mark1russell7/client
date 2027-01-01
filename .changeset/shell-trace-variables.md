---
"@procedures/shell": minor
"@procedures/git": minor
---

**Break:** a trace variable of a child can be undefined, which removes the variable of the host.

- The field `env` of a `CommandSpan` has the new type `TraceVariables`. A span with no trace state gives an undefined `TRACESTATE`.
- The field `env` of a `NetworkGitCommand` of `@procedures/git/network` can have an undefined value too.

Migration:

1. Give the `env` of a span to `spawn` as it is. Node.js starts the child with no variable for an undefined value.
2. Code that reads a value of it must accept `undefined`.

MINOR: a break, before 1.0.0.
