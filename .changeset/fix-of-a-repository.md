---
"@procedures/conventions": patch
---

The new procedure `conventions.fixRepository` repairs a repository by rule. Its input is the folder, the rules and a dry run. Its output has the changed files and the breaks that stay. Each rule has a span in the trace of the call, and a rule that throws has an error record.
