---
"@procedures/apps": patch
"@procedures/claude-cli": patch
"@procedures/cli-kit": patch
"@procedures/client": patch
"@procedures/coeval": patch
"@procedures/collections": patch
"@procedures/comments": patch
"@procedures/compiler": patch
"@procedures/copilot": patch
"@procedures/datastore": patch
"@procedures/env": patch
"@procedures/etcdctl": patch
"@procedures/eventlog": patch
"@procedures/ffmpeg": patch
"@procedures/geo": patch
"@procedures/gh": patch
"@procedures/kube": patch
"@procedures/linux-net": patch
"@procedures/llm": patch
"@procedures/mark": patch
"@procedures/mcp-dev-tools": patch
"@procedures/mcp-server": patch
"@procedures/media": patch
"@procedures/mongo": patch
"@procedures/netdiag": patch
"@procedures/notify": patch
"@procedures/optional": patch
"@procedures/optional-read": patch
"@procedures/optional-schema": patch
"@procedures/pages": patch
"@procedures/peer": patch
"@procedures/people": patch
"@procedures/powershell": patch
"@procedures/privacy-scan": patch
"@procedures/procedure": patch
"@procedures/rtc": patch
"@procedures/server": patch
"@procedures/service": patch
"@procedures/site": patch
"@procedures/snapshot": patch
"@procedures/sqlite": patch
"@procedures/text": patch
---

The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.

- `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
- `isRecord` and `isPlainObject` check a record.
- The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
- `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
- `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
- `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.

This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
