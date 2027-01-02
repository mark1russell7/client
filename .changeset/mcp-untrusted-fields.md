---
"@procedures/mcp-server": patch
---

Each field of an untrusted item reaches the model, and each sentence in it is in an envelope.

- The fields beside the text of an item (an id, a score, a source that is a text) are attributes of the envelope of the text. Before, they disappeared from the answer.
- The other fields of an item go as JSON into an envelope of their own, also for an item with no `text`.
- In the structured content, each text of a nested untrusted item is in an envelope, for example its title. Before, only `text` had one. An id, a date and a URL keep their value.

PATCH: a repair of an answer that lost data, and no change of the API.
