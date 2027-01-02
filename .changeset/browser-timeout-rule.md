---
"@procedures/browser": minor
---

This release has breaking changes. The option `timeout` has one rule in each render and in a session. 0 and `Infinity` are no limit, and a negative number is an error. Before, the PDF run, the screenshot and the session read these values differently, and a limit longer than 24.8 days ended after 1 ms.

Migration: give a positive number for a limit. Where a program gave a negative number, give 0.

Consumers: no package of this repository gives 0, `Infinity` or a negative number.
