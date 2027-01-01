---
"@procedures/gh": patch
"@procedures/media": patch
"@procedures/npm": patch
---

The packages import the light entries of `@procedures/json`, so they do not load its procedures and its schema check.
