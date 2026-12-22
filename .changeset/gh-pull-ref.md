---
"@procedures/gh": patch
---

The new entry `./pull-ref` reads and writes the ref of a pull request as text. `parsePullRef` reads `12`, `#12`, `owner/name#12` and the URL forms, and it gives the repository in lower case. `formatPullRef` writes each form. `findPullRefs` gives each pull request that a longer text names.

The new procedure `gh.pr.ref` gives the ref of a text and each of its forms. It runs no command and sends no request.

A PATCH, as the rule for 0.x gives for a feature with no breaking change.
