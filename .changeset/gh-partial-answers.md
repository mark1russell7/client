---
"@procedures/gh": patch
---

An answer that GitHub cut or refused is not read as a whole answer.

- `pullStatesOf`, `pullCommitsOf` and `fileStatesOf` read the field `errors` of the answer. A pull request, a repository or a file is missing only for the error `NOT_FOUND`. For each other error, and for a state that the reader does not know, the value is `null`: not known.
- `readHeads` and `gh.run.headMinutes` ask for the count of the search. They stop with an error when the window has more pull requests than GitHub gives (1,000), so a sum is never too low with no word.

Give these readers the whole answer of GraphQL. An answer without its field `errors` gives `null` for a pull request with no value.

PATCH: a repair before 1.0.0. No signature changes.
