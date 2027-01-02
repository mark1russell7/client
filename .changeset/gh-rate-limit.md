---
"@procedures/gh": patch
---

One core has the rules for the rate limits of GitHub, and the two clients, the GraphQL meter and the hold use it.

- `createRestClient` keeps the block and the budget for each resource. An empty budget for searches no longer stops the other requests. A secondary refusal still holds all. `state().resources` has each resource, and `state().remaining` is the budget of `core`.
- An error page that is not JSON keeps its status and its `retry-after`. An answer 2xx that is not JSON throws the new `RestBodyError` with its status.
- `createConditionalGet` keeps the wait of a refusal. `RestGetError` has `waitMs`, and the next GET throws before its call until the end of the wait. A late answer no longer raises the known budget.
- An answer of `createRestClient` has `headers` (the next page, the scopes, the budget) and, for a refusal, `retryAfterMs`. No header with a secret is in it.
- Requests that one refusal stops at the same time count as one strike. A refusal of GraphQL with the status 200 is a refusal in each part.
- A read of `rateHold` can name its resource, and then waits only for the budget of that resource.

PATCH: repairs and new optional fields, before 1.0.0.
