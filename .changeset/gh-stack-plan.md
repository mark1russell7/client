---
"@procedures/gh": patch
---

The plan of a stack after a merge looks for forks, and its command text is safe to paste.

- `gh.pr.restack` and `retargetPlan` give no step for a parent from a fork. Before, a merged fork branch with the name `main` gave a rebase and a push for each open pull request on `main`.
- A child from a fork gets its move, and no rebase and no push to `origin`.
- `ParentPr` has the optional `isCrossRepository`, and `PARENT_FIELDS` asks for it.
- `commandText` puts each word with a special character in quotes, so the name of a branch cannot start a command.

PATCH: repairs and a new optional field, before 1.0.0.
