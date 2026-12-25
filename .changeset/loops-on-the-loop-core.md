---
"@procedures/client": patch
"@procedures/datastore": patch
---

The last two `setInterval` loops of the packages run on `loop()` of `@mark1russell7/service/loop`.

- The statistics of `createCacheMiddleware` go on after an error of `onStats`. Before, the error ended the process.
- The key feed of a SQLite file goes on after a look that fails, and the next look tells the changes. Before, the error ended the process.
- Each round counts in the metrics `loop.rounds`, `loop.failures` and `loop.lateness`.
