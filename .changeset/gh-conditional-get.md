---
"@procedures/gh": patch
---

The new entry `@procedures/gh/conditional-get` gives a conditional GET client of the REST API for scripts. Each GET sends `If-None-Match` with the stored ETag of its URL. The client stops under a floor of the rate limit, and it counts the calls of each caller name. The entry `@procedures/gh/conditional-get/node` gives a folder ETag store and a count file of JSON lines.
