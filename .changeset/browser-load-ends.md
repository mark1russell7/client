---
"@procedures/browser": patch
---

A page with a redirect, a dialog or an open stream does not hold a session or a screenshot until the time limit.

- The load ends with the newest document, also after a redirect of a script before the load event and after a refresh with no delay.
- Each dialog of a page gets an answer at once, also a dialog that a print opens.
- The `budget` ends for a page with an open stream of server-sent events. It also ends for a page that goes to another document inside the budget.
- An address with no document, for example a download, gives an error at once, also with `errorPage: true`.
- A page that opens more than 20 documents, one after the other, gives an error.

PATCH: a repair, before 1.0.0.
