---
"@procedures/llm": patch
---

The new procedure `llm.embed` gives the embedding vector of each text. It sends the texts in batches to `POST /v1/embeddings` of the OpenAI shape, at the pace of `polite-crawler/api`. The default server is llama-server on this computer, with no key. The output gives the vectors in the order of the texts, with the model, the count of numbers, the role and the prefix. The role `query` or `document` selects the prefix of the model, from the rules of `DEFAULT_EMBED_PREFIXES`.

Each request gives a client span, the duration and token histograms of the GenAI semantic conventions, and a log record for a failure. No span, point or record holds a text or the key.

The new option `embed` of `createLlmModule()` gives the server, the key variable, the model, the prefix rules and the pace. The new exports `embeddingsExchange` and `readEmbeddings` build the request and read the answer with no transport. A patch, as the rule for 0.x gives for a new feature.
