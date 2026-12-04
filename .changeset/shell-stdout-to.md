---
"@procedures/shell": patch
---

`runCommand` has two new options, and its `input` can be a stream. The option `stdoutTo` writes the bytes of stdout to a writable stream, not to the result. While the stream is full, the helper does not read the pipe, so the program waits in its next write. The helper ends the stream, and the result comes after the stream finishes. At an error of the stream, the helper stops the process tree, and the result has `outputError`.

The option `onLimit: "stop"` stops the process tree at once when an output stream passes `maxOutputBytes`. The result then has `stoppedAtLimit: true`. The default `onLimit: "keep"` keeps the old behavior. A gate that hashes a large output uses `stdoutTo`, so the output is not one buffer in memory.

The option `input` of `runCommand` also takes a readable stream, as the option `input` of `streamCommand` does. The helper pipes the stream to stdin, and the end of the stream ends stdin. The helper does not end or destroy the stream.
