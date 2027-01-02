---
"@procedures/browser": patch
---

The renders, the sessions, the search and the page count have many small repairs and some new options.

- New options: `answer`, `loadMs` and `waitFor` for each page, `header`, `footer` and `paper` for the print, and `hostPolicy` for a session. `renderPdf` takes a `url`.
- A result has the HTTP `status`, the `pageErrors` and `incomplete`.
- Each error is a `BrowserError` with a `code`. The text of an error has no query of an address, and a cancel keeps the reason of its signal.
- Each render and each page has a span and a point of a histogram. `RENDER_METRICS` and `RENDER_ATTRIBUTES` have the names. A fallback, a fault of a listener and a folder that stays write a WARN record.
- The entry `@procedures/browser/find` has only the search, and it loads no other package of the renders.
- The search reads `BROWSER_PROGRAM` first. It refuses a folder and a file that the system cannot start, and it ignores an empty folder variable.
- The search of the bookmarks finds the profiles of a snap, of a Flatpak and of a folder with a different name.
- The bookmarks parser does not throw for a bad type, and each folder has its own key.
- `pdfPageCount` reads an indirect `/Count`, a name with `#` and more object streams. `maxInflatedBytes` limits its memory.
- A flag with a space before it does not go past the check of the proxy flags.
- The browser sends no requests to the services of its maker during a render.
- The raw connection keeps its work when a listener throws, and it stops the child processes of a browser that ended.

PATCH: repairs and additions, before 1.0.0.
