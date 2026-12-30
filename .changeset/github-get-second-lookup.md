---
"@procedures/http": patch
"@procedures/gh": patch
---

A read of the GitHub API survives a wrong first lookup of its name.

- `@procedures/http`: the host policy has the new option `loopbackNames`. With `false`, a public name of `allow` does not keep a loopback address. The check looks the name up again, as it does for each other public name. The default is `true`, as before.
- `@procedures/gh`: `githubGet` uses this option, and it sends its GET through the procedure `http.request`. Thus the GET has a span, and each new lookup is an event of that span. A second parameter gives more hosts, a resolver, a clock and a random part.

PATCH: new optional parameters, before 1.0.0.
