---
"@procedures/browser": minor
---

This release has breaking changes. `takeShots` asks the page for the bytes of the picture, with the format of the extension. It writes the file itself. The type `ShotPage` shows it: `screenshot` gets `type` and no `path`, and it gives the bytes. Before, a file with the name `.jpg` had a PNG picture.

Migration: no change for a plan with the pages of Playwright. A test double of `ShotPage` gives the bytes from `screenshot`. The file of a shot ends with `.png`, `.jpg` or `.jpeg`, and a different extension is an error before the first page.

Consumers: the callers of `takeShots` with Playwright need no change.
