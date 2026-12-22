---
"@procedures/llm": patch
---

A host can call the Anthropic API with no API key, through workload identity federation.

- The new entry `@procedures/llm/federation` has `federatedCredential`, `googleIdentityToken` and `federationRuleFromEnv`. The credential exchanges the identity token of the host for an access token with a short life, and keeps it until one minute before its end.
- `createLlmModule` gets the option `credential`. With it, a request sends `authorization: Bearer` and reads no key. After an answer 401, it gets a new token one time.
- Each exchange gives a span and a duration. No attribute and no error message holds a token.

A PATCH, as the rule for 0.x gives for a compatible feature. Without a `credential`, the requests do not change.
