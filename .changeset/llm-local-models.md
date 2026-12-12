---
"@procedures/llm": patch
---

The new entry `@procedures/llm/browser` runs a local model on the device of the reader, with no server. It has the records of two models: the search model (25.0 MB, a vector for each text) and the answer model (491.4 MB, a short answer). `fetchStep` gives the next step of a model file from the facts of the connection. The search model comes with no tap. The answer model comes only after a tap. No model file comes on mobile data or with the save-data wish.

`keptFile` gets a file one time and checks its size and its SHA-256 as the bytes come. Then it keeps the file in the private file store of the origin. `loadEmbedder` and `loadChat` run a model with wllama, which the host gives. Each keep, load and run gives a span and a duration histogram through `@opentelemetry/api`.

The new procedures `llm.localModels` and `llm.fetchStep` give the records and the step. They read nothing and write nothing. The root also exports the records, the rule and `LocalModelError`. The package needs `@opentelemetry/api` and `@mark1russell7/rigor-generators`. A patch, as the rule for 0.x gives for a new feature.
