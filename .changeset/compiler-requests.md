---
"@procedures/compiler": patch
---

The request builder, the OpenRPC document and the check of a program have safer answers.

- `buildApiRequest` refuses a dot segment that is percent-encoded, for example `%2e%2e`. Each URL parser reads it as the path above.
- The built request has `redirect: "manual"`, so `fetch` sends no credential to another origin.
- `buildApiRequest` reads the input and the credential as JSON. A property with the value `undefined` is absent, and an input that is not JSON gives a failure of the kind `input`.
- `extractApiResponse` reads the message and the code of an error answer also for a response with the body `none`. `apiOperationIssues` refuses a schema for that body.
- The decoder `date` reads only the forms of RFC 3339 and RFC 2822, and a day with no time. A day that its month does not have and a time with no offset from UTC make the field absent.
- `toOpenRpc` puts each definition into `components.schemas`, so each `$ref` of the document points to its schema.
- The generated code keeps the registry hash of another host as data, also in its comment.
- The check interceptor accepts a definition that calls itself.
- A hidden procedure and a path that does not exist give the same answer in the check and in the `program.*` procedures. The answer has no effects and no input of the hidden procedure.
- `explainProgram` does not tell that a call is permitted when the check refuses what the call runs. The summary names the first error and its place.

PATCH: repairs and additions, before 1.0.0.
