---
"@procedures/peer": minor
---

**Breaking:** `server.create` applies the rules of the host of its caller.

- The new server serves only the procedures that the host of the caller exposes. The list `expose` of the input makes this set smaller.
- When the host authenticated the caller and the input has no token, the new server gets a new token. The output gives it in the new field `token`.
- A call in the process has no principal, and its server gets no token, as before.

To migrate: send the `token` of the output as a bearer token with each request to the new server, or give a `token` in the input.

MINOR: a caller of an authenticated host must now send a token, before 1.0.0.
