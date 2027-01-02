---
"@procedures/gh": patch
---

`commandFault` knows more texts of `gh`, `git` and `ssh`.

- A lost link (for example `connection reset by peer`, `EOF` or `http2: server sent GOAWAY`) has the kind `no-link`.
- A time limit of the program (for example `TLS handshake timeout`) has the kind `timeout`, and `early EOF` has the kind `cut-answer`. `retryRead` reads again after each of these kinds.
- The standard output gives the kind only when the error output has no text. Before, the words of a list or a body could give a wrong kind.

PATCH: a repair, before 1.0.0.
