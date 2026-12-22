---
"@procedures/browser": minor
---

A render starts the next found browser one time when a browser makes no file. During an update, Edge ends with the exit code 0 and makes no file, though Chrome works with the same flags. The field `noFileFrom` of the result names the browser that made no file. When the two browsers fail, the error names each one and its cause.

A browser that `executable`, `PDF_BROWSER` or `CHROME_PATH` names gets no second try. The new function `findBrowsers` gives each found browser in the order of `findBrowser`. It has the new optional option `realPath`.

A MINOR: a new export, a new optional option and a new optional field. The calls of before keep their result.
