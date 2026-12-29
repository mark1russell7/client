---
"@procedures/client": patch
---

Some parts of the client load at their first use. Thus a browser bundle has fewer bytes at its start. In the two workers of the documentation site, the size after gzip is 101517 and 102268 bytes, and it was 115219 and 111490 bytes.

- These parts load later: the subscriber of the remote events, the code of `route()` and `routeStream()`, the rules of the narrowing, and the code of `procedure.search`, `procedure.manifest` and `procedure.get`. No export changes.
- The first subscription starts its call at once. The events that arrive during the load go to the handler after the load, one time and in their sequence.
- A call that asks for a narrower capability waits for the rules. When the rules do not load, the call fails and its handler does not run.
- A bundler must keep a dynamic `import()` as a file of its own. A bundle with one file has all the parts, as before.
