---
"@procedures/compiler": minor
"@procedures/proxy": minor
"@procedures/generators": patch
---

The exports generator gives a JSON form to bytes (a `Uint8Array`): a list of integers from 0 to 255, the form of the other typed arrays. The loader makes a `Uint8Array` from the list of an input, and an output of bytes becomes a list. A value out of the range of a byte fails the check of the input.

Bytes are a list, not base64 text. A list is approximately 3 times larger. But a base64 text is also a string, so in a union, for example `string | Uint8Array`, the procedure cannot know the member. A list is not a string, so the union keeps its two members.

The change to each manifest:

- `@procedures/generators`: `sha256Hex` takes a text or a list of bytes. The manifest is 284 bytes larger (0.4 %). The count of procedures stays at 36 of 40.
- `@procedures/proxy`: `answerBytes`, `encodeWebSocketFrame`, `readWebSocketFrame` and `splitBytes` get a procedure, so 6 of 14 functions have one (before: 2). The manifest is 5261 bytes larger (68 %).
- No manifest of another wrap changes.

MINOR: before 1.0.0, a breaking change raises MINOR. The input `head` of `proxy.readHttpHead` and `bytes` of `proxy.webSocketFrameLength` was an HTTP response (`{ "answer": {...} }`), and the procedure made its bytes. At this time it is a list of bytes: the procedure `proxy.answerBytes` gives them. The packages are in one fixed group, so `@procedures/generators` gets the same version. Its own change is a new input form only.
