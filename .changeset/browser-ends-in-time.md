---
"@procedures/browser": patch
---

A browser that does not end on SIGTERM gets SIGKILL after a grace, and the close of the session waits for its end. Before, such a browser continued to run.
