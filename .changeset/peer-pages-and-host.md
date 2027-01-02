---
"@procedures/peer": minor
"@procedures/server": patch
---

The pages and the host of a peer survive a slow client, a deploy and a broken stream.

- **Break:** `generateTypeScript` and `manifest.generate` give one interface `Procedures`, whose keys are the exact paths, for example `"apps.rightsOfCall"`. Before, `getUser` became `getuser`, and two paths could get one name.
- **Break:** `staticFace()` refuses `ETag` and `Content-Length` in `headers`, because it makes them from each file.
- The close of a host waits at most `flushLimit` (500 ms) for a client that does not read. Before, the stop ended with the exit code 1. One log record tells the number of the answers that did not go out.
- The endpoints and the probes of an IPv6 listener are valid URLs. `urlHost` is new.
- The `ETag` of a file comes from its content, so a build with fixed times gives a new tag. Its form is the SHA-256 in hexadecimal digits.
- A header of `headers` replaces `Cache-Control` and `Content-Type` of a file, in any case, and it goes out one time.
- `staticFace()` takes `cacheControl`, a rule for each path. `IMMUTABLE_CACHE_CONTROL` is the rule for the files with a hash in their names.
- `staticFace()` serves the new folder after a deploy moves the symbolic link of the root.
- `createPageFollow` gives a change again when `change` throws, so a page can get one change two times. `state().failedChanges` counts these errors. The helper skips no item.
- `createPageFollow` closes an open that gives no item for `silentMs`, also before the stream is live.
- `createPageFollow` waits after a stream that ends sooner than the first wait. Before, such a server got a loop of opens.

What to do after the update:

- Generate the types again with `generateTypeScript`, and read each type by its path: `Procedures["apps.rightsOfCall"]`.
- Remove `ETag` and `Content-Length` from the `headers` of `staticFace()`.

MINOR for `@procedures/peer`: a break, before 1.0.0. PATCH for `@procedures/server`: a repair.
