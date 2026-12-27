---
"@procedures/gh": patch
---

`outsideCalls` of `@procedures/gh/calls` gets the option `judge`. It gives a failed call the error type, more attributes and the status message of the caller. With no `judge`, each span and each record is the same as before.
