---
"@procedures/peer": patch
---

`httpFace()` has the new option `match`. The face takes a request under its base path only when `match` gives true. The next face of the listener gets each other request. Thus a static face of a page and a set of plain routes, such as `GET /status`, share one base path. With no `match`, the face takes each request under its base path, as before.
