---
"@procedures/pdf": patch
---

`pdf.render` prints over the Chrome DevTools Protocol, so a dialog of the page does not stop the print. The search reads `BROWSER_PROGRAM` first, and `PDF_BROWSER` still works. The README and the schema of the input name the two variables.

The input has the new options `header`, `footer`, `paper`, `waitFor` and `loadMs`.

The output has the optional fields `incomplete` and `pageErrors`, so a caller sees a page that did not finish.

An error of a browser that stops starts with `The browser stopped`, and it has the exit code.

PATCH: repairs and additions, before 1.0.0.
