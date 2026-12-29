---
"@procedures/apps": patch
"@procedures/client": patch
---

The engine of `@procedures/apps` has seven more procedures, so a host needs no code of its own to show, call, copy and carry an app.

- `apps.preview` gives what a page shows of an app: at a version, as one of its roles, or of a manifest that is not saved. The host gives the facts of a workspace in the new setting `facts`.
- `apps.call` and `apps.callWrite` run the own procedure of a folder app. The code gets a client that sends only the calls that the app and the caller can both make. The host gives the code in the new setting `code`.
- The new entry `./folder` makes the setting `code` from a folder of files on Node.js 22.13 or later. A module stays in its folder and imports only types.
- `apps.download` and `apps.import` carry an app as a file, and `apps.copy` copies it, also to a different workspace.
- `apps.bookmark` gives a version a title. `apps.history` gives the bookmarks, and the record of an app has the new optional field `bookmarks`.
- New functions of `./engine`: `partsOfApp`, `placeProblems`, `viewShapesOf`, `previewOfApp`, `narrowedClient` and `runAppProcedure`. The root has `isGranted`.
- Each run of the code of an app has the span `apps.code` and a point of the histogram `apps.code.duration`.
- A procedure of an app has the time budget `codeBudgetMs`, which is 30 seconds when the host gives no number. After it the caller gets `CODE_TIMEOUT`.

The function `withinBudget` of `@procedures/client/observed` gives its run a signal that aborts after the time budget. A new optional parameter takes the signal of the caller.
