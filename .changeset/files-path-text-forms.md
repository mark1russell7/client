---
"@procedures/files": patch
---

The text forms of a path are procedures.

- `files.path.formatPath` gives the text of a path as a JSON Pointer, a dot path, a URL path, a POSIX path or an absolute POSIX path.
- `files.path.parsePath` reads the text. A text that is not in the form gives the reason, and the call does not fail.
- A step that the form cannot hold gives the error `PATH_NOT_HELD`. The message has the index of the step, so no telemetry holds its text.

PATCH: two new procedures, before 1.0.0.
