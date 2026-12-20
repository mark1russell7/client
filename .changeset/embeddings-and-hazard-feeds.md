---
"@procedures/llm": patch
"@procedures/geo": patch
"@procedures/bundle-assistant": patch
---

Three wraps of outside APIs.

- `llm.embed` gives one vector for each text, from the embeddings route of an OpenAI-shape API (the OpenAI API or `llama-server`). It sends the texts in batches. A module with another server sends no OpenAI key.
- `geo.weatherAlerts` gives the active alerts of the US National Weather Service at a point.
- `geo.earthquakes` gives the earthquakes around a point from the U.S. Geological Survey.
- The two `geo` procedures are tools of the assistant bundle.
- The new error code `NO_MODEL` of `LlmError` tells that `llm.embed` has no model.

A patch: the rule for 0.x gives a PATCH for a new feature.
