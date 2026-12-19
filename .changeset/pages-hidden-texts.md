---
"@procedures/pages": patch
---

`pages.read` hides each text of a page that names a workspace that the reader or the page cannot read.

- The title, the tab labels, the title and note of a block, and the label and icon of an action get the marker `HIDDEN_TEXT`.
- The props and rows of a block, and the initial value and schema of a state field, get the marker `HIDDEN_VALUE`.
- The value of a `set` action gets `HIDDEN_ARGUMENTS`. A binding with such a text is withheld.
- The note and the words of an open proposal get `HIDDEN_TEXT`.
- Each marker has an entry in `withheld` with its JSON Pointer. The words name no workspace.
- `pages.change` refuses a change with a marker in any place, and a proposal note that is a marker.
- The function `workspaces` of a host has the time budget of the store. A stalled host gives `STORE_TIMEOUT` with the operation `workspaces`, not a held read.
- The new option `storeClock` sets the timer of the store budget.

A patch: the rule for 0.x gives a PATCH for a bug fix.
