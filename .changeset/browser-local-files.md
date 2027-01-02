---
"@procedures/browser": minor
---

This release has breaking changes. With `hostPolicy`, a render does not show local files. The host policy reads only the requests of the network. Thus a page from a `file:` address was able to show each file that the user can read.

- With `hostPolicy`, the source `file` and a `file:` address in `url` give an error.
- With `hostPolicy`, the page of `html` comes from a server on `127.0.0.1` for the time of the run. Thus a frame of the page cannot show a local file.
- The new option `localFiles: true` gives the old behavior. It needs `hostPolicy`.
- `policyProxyArgs` has an optional second parameter: a host that gets its requests with no proxy.

Migration: give `localFiles: true` in each call that has `hostPolicy` and a local page, or a page of `html` that shows local files. Do this only for a page that you trust. A call with no `hostPolicy` does not change.

Consumers: no package of this repository gives `hostPolicy` to a render.

MINOR: a breaking change, before 1.0.0.
