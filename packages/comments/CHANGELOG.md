# @procedures/comments

## 0.77.7

### Patch Changes

- Updated dependencies [8222ce9]
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/datastore@0.79.3
  - @procedures/client@0.77.7
  - @procedures/access@0.77.3

## 0.77.6

### Patch Changes

- Updated dependencies [66351ec]
- Updated dependencies [e1c092a]
  - @procedures/access@0.77.2
  - @procedures/datastore@0.79.2
  - @procedures/client@0.77.6

## 0.77.5

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.5
  - @procedures/datastore@0.79.1

## 0.77.4

### Patch Changes

- Updated dependencies [7506b23]
- Updated dependencies
  - @procedures/datastore@0.79.0
  - @procedures/client@0.77.4

## 0.77.3

### Patch Changes

- Updated dependencies
- Updated dependencies [83fa84c]
  - @procedures/client@0.77.3
  - @procedures/datastore@0.78.2

## 0.77.2

### Patch Changes

- Updated dependencies
- Updated dependencies [965ab80]
- Updated dependencies [965ab80]
- Updated dependencies [965ab80]
  - @procedures/client@0.77.2
  - @procedures/datastore@0.78.1
  - @procedures/access@0.77.1

## 0.77.1

### Patch Changes

- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [663d132]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/datastore@0.78.0

## 0.77.0

### Patch Changes

- Updated dependencies [06c78a4]
- Updated dependencies [4672d55]
- Updated dependencies [4672d55]
  - @procedures/access@0.77.0
  - @procedures/datastore@0.77.0
  - @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- Updated dependencies [8876a02]
  - @procedures/access@0.76.6
  - @procedures/datastore@0.76.6
  - @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- Updated dependencies [539495b]
- Updated dependencies [539495b]
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [d00f877]
- Updated dependencies [d00f877]
  - @procedures/access@0.76.5
  - @procedures/datastore@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [694fe81]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/datastore@0.76.4
  - @procedures/client@0.76.4
  - @procedures/access@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/access@0.76.3
  - @procedures/client@0.76.3
  - @procedures/datastore@0.76.3

## 0.76.2

### Patch Changes

- Updated dependencies [473c168]
- Updated dependencies [4342007]
  - @procedures/datastore@0.76.2
  - @procedures/access@0.76.2
  - @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- Updated dependencies [64acfc1]
- Updated dependencies [64acfc1]
  - @procedures/datastore@0.76.1
  - @procedures/access@0.76.1
  - @procedures/client@0.76.1

## 0.76.0

### Minor Changes

- 75d75e7: Each package takes `@mark1russell7/service` `^0.15.1` in place of `^0.13.7`, and `@mark1russell7/otel-ts` `^0.16.9`.
  
  `@procedures/client`, `@procedures/copilot`, `@procedures/eventlog` and `@procedures/llm` take `@mark1russell7/quantity` `^0.6.0`, the version of service. Thus a browser bundle holds one copy of it.
  
  A minor, because the change breaks a host that has service 0.13. `@procedures/peer`, `@procedures/server`, `@procedures/copilot` and `@procedures/mcp-dev-tools` have service as a peer, and the new range does not hold 0.13 or 0.14. No export and no type of these packages changes.
  
  To move a host:
  
  1. Set `@mark1russell7/service` to `^0.15.1` in the host.
  2. If the host has `@mark1russell7/otel-ts`, set it to `>=0.16.9 <0.22.0`, the peer range of service 0.15.
  3. Install, and read the lockfile: one process must have one copy of service. Two copies do not share the state of a lifecycle.
  
  New for a host with a tracer provider: `run()` of service makes the spans of requests, workers and jobs without code. The listeners of `createProcedureHost()` keep their own call context, so a call has one server span as before. The HTTP server of `runDevToolsServer()` had no span. With service 0.15 it has one server span for each request.

### Patch Changes

- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/datastore@0.76.0
  - @procedures/access@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
  - @procedures/datastore@0.75.1
  - @procedures/access@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- 05a2b6a: A new package `@procedures/comments` gives comments and threads as procedures: `comments.list`, `comments.add`, `comments.edit`, `comments.resolve`, `comments.react` and `comments.markRead`. The store, the targets and the rights come from the host. The entry `@procedures/comments/datastore` gives a store on a datastore. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [a631fca]
- Updated dependencies [b1c6fae]
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [311b893]
- Updated dependencies [311b893]
- Updated dependencies [9562742]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [311b893]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/access@0.75.0
  - @procedures/client@0.75.0
  - @procedures/datastore@0.75.0
