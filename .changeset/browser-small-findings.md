---
"@procedures/browser": patch
---

The renders, the sessions, the search and the page count have many small repairs and some new options.

Repairs of the renders and of the session:

- `renderPdf` prints over the Chrome DevTools Protocol, as a session does, so a dialog of the page does not stop the print. The option `runner` is deprecated: give `launcher`.
- The option `timeout` has one rule in each render and in a session. 0 and `Infinity` are no limit, and a negative number is an error. A limit longer than 24.8 days does not end after 1 ms.
- A browser that ends with any exit code and makes no file starts the next browser, also for a screenshot. When the second browser also fails, the error names the two browsers.
- A page file that does not exist gives an error. Before, `renderScreenshot` gave a picture of the error page of the browser.
- Three more flags stop the background services, the updates of components and the sync of the browser. The browser can still ask its maker for the time, the sign-in and the search.
- A flag with a space before it does not go past the check of the proxy flags.
- The raw connection keeps its work when a listener throws, and it stops the child processes of a browser that ended.

Repairs of the other functions:

- The search refuses a folder and a file that the system cannot start, and it ignores an empty folder variable. `BROWSER_PROGRAM` is the new name of `PDF_BROWSER`, and the old name still works.
- `launchChromium` tries each browser of the system. `facts.failures` of the error has the failure of each browser.
- `takeShots` writes a JPEG picture to a file with the name `.jpg` or `.jpeg`. A callback that throws does not stop the plan.
- The search of the bookmarks finds the profiles of a snap, of a Flatpak and of a folder with a different name. The parser does not throw for a bad type, and each folder has its own key.
- `pdfPageCount` reads an indirect `/Count`, a name with `#` and more object streams. Its memory has a limit, and `maxInflatedBytes` sets a different one.

Additions:

- The options `answer`, `loadMs` and `waitFor` of each page, `header`, `footer` and `paper` of the print, and `hostPolicy` and `sharedStorage` of a session. `renderPdf` takes a `url`.
- The option `keepBasePath` of `takeShots` puts the path of the site before the path of each page.
- A result has the HTTP `status`, the `pageErrors` and `incomplete`.
- An error of the browser, of the page or of its file is a `BrowserError` with a `code`. The text of an error has no query of an address, and a cancel keeps the reason of its signal.
- Each render and each page has a span and a point of a histogram. `RENDER_METRICS` and `RENDER_ATTRIBUTES` have the names. A fallback, a fault of a listener and a folder that stays write a WARN record.
- The entry `@procedures/browser/find` has only the search, and it does not load the renders.

Deprecated: `realPath` in `FindBrowserOptions`, because only `findBrowsers` reads it. A later version with a break changes the default of `sharedStorage` to `false`, so give the value that the work needs.

PATCH: repairs and additions, before 1.0.0.
