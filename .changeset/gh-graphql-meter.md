---
"@procedures/gh": patch
---

A meter for the GraphQL calls of GitHub, in the new entry `@procedures/gh/graphql-meter`. `createGraphqlMeter` gives a transport for `createRestClient`. It counts each `POST /graphql` for a caller name, with the records of the conditional GET client. Under the floor of the GraphQL budget, the next request throws `GraphqlFloorError` before its call. A patch, as the rule for 0.x gives for a new feature.
