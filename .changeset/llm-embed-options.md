---
"@procedures/llm": patch
---

`llm.embed` gets prefix rules, a pace, base64 vectors and the telemetry of each request. The defaults do not change the texts or the vectors.

The option `embeddings.prefixes` of `createLlmModule()` gives the prefix of each model and role, and `DEFAULT_EMBED_PREFIXES` has the rules of known models. The options `embeddings.minIntervalMs` and `embeddings.pace` send one request at a time to the host through `polite-crawler/api`. The input `encoding: "base64"` asks for a smaller answer.

Each request now has a client span, a point of `http.client.request.duration`, a point of `gen_ai.client.token.usage` and the `traceparent` header. A failed request gives a log record. A failure of `llm.embed` no longer puts the message of the server on the span of the call, because that message can quote a text. The key also goes out of a message in its URL form. A patch, as the rule for 0.x gives for a new feature.
