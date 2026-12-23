---
"@procedures/git": patch
---

The package root has the text protocol of a git credential helper: `parseCredentialRequest` reads the request of git, and `formatCredential` writes the answer.

A value with a line end, a carriage return or a NUL gives a `GitCredentialError`. The message names the line or the attribute, and it holds no value.

A patch: the rule for 0.x gives a PATCH for a new feature.
