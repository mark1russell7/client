# @procedures/compiler

## 0.77.0

### Patch Changes

- @procedures/cli-kit@0.77.0
  - @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/cli-kit@0.76.6
  - @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/cli-kit@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/cli-kit@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/cli-kit@0.76.3

## 0.76.2

### Patch Changes

- @procedures/cli-kit@0.76.2
  - @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- @procedures/cli-kit@0.76.1
  - @procedures/client@0.76.1

## 0.76.0

### Patch Changes

- 75d75e7: The generator of a wrap keeps a member of a union that is an options object with an optional property that is not JSON. The member stays without that property, and `omitted` names it. Before, the generator dropped the full member. `service.failSpan` and `service.recoverSpan` thus keep their `Schedule` form with service 0.15.
  
  `@procedures/service` has four new procedures: `service.descriptionOf`, `service.edgesOf`, `service.graphOf` and `service.nodeId`. A patch: each change is an addition.
- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/cli-kit@0.76.0

## 0.75.1

### Patch Changes

- @procedures/cli-kit@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- c7cea42: The generator of an exports manifest keeps the parsed source files from one manifest to the next. A second manifest in one process does not parse the library of TypeScript again. A file with a new text gives a new parsed file.
- a631fca: A constructed input can come from a function that gives a `Result` of `@mark1russell7/optional`. The value of an `Ok` goes to the function of the procedure. An `Err` refuses the call with `VALIDATION_ERROR`, and the message has the error of the function. The keyword `x-procedures-construct` then has the field `result`.
  
  Such a function counts only when no other function gives the type itself. Thus the manifest of each other package stays the same.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH.
- 05a2b6a: `generateExportsManifest` reads the TypeScript source of a package as a bundler does. An import with no file extension, with `.js` and with `.ts` all resolve. Before, a function behind an import with no extension was missing from the manifest. A declaration file keeps the resolution of Node.js.
  
  PATCH: a bug fix that is backward compatible.
- a631fca: An effect can name one origin of the network, for example `network:api.example.com`. The name `network` covers each origin, and an origin does not cover `network`. Thus a host can permit one API and refuse each other origin. A narrowing gives the meet of the two names. The admission, `permitsEffects`, `checkEffects`, the narrowing of the wire, the tool hints and the cache rules use the same order.
  
  - New in `@procedures/client`: `networkResource(url)` gives the name of the origin of a URL. `coversResource`, `permitsResource`, `meetResource`, `joinResource` and `overlapsResource` give the order.
  - New in `@procedures/compiler`: `apiOperationEffects(operation)` gives the effects of an `api-operation/1` document, with its origin. Two branches that read two origins have `network` in `mustEffects`.
  - Each name with no part, for example `fs` or `collection:items`, has the same rules as before.
- a631fca: The exports generator keeps the name of a union that holds itself. TypeScript makes one flat union of `Expr | undefined` and of `Envelope | Expr`, so the name `Expr` was lost there. The generator then walked the type to its limit of 64 levels, and the function had no procedure or a schema with fewer members.
  
  - A named union that holds itself stays one member of a larger union, as a reference to its definition. Each other union gives the same schema as before.
  - An optional field that is only `undefined`, for example `weight?: undefined`, tells the members of a union apart. It holds no JSON value, so the schema leaves it out. Before, such a field gave the function no procedure.
  - The manifests of `@procedures/generators` and `@procedures/geo` are made again. A copy of the members of a recursive union is now a reference. The input and output of each procedure accept the same values.
  
  PATCH: before 1.0.0, a backward-compatible fix raises PATCH.
- a631fca: The schemas of a procedure are built at their first use.
  
  - `lazySchema(build)` of `@procedures/client` gives a schema that calls `build` one time, at the first validation or description. The registration and a copy of a procedure build nothing. The entry `./browser` has it too.
  - `builtSchema(schema)` gives the schema that a lazy one stands for. Use it for a library that reads the identity of a schema.
  - `exportsModule` of `@procedures/compiler` uses it for the input and the output of each procedure. The load of 95 manifests with 2451 procedures took about 1000 ms and 185 MB of heap. It now takes about 50 ms and 7 MB.
  - The core procedures use it too. Their JSON Schemas are the same as before.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 05a2b6a: Each replacement of a text takes a function, so a value with `$&` or `$$` stays as it is. Before, the bundle of `@procedures/node` failed for a source in a folder with `$&` in its name.
  
  A PATCH, because this is a bug fix with no change of the API.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/cli-kit@0.75.0

## 0.74.1

### Patch Changes

- @procedures/cli-kit@0.74.1
  - @procedures/client@0.74.1

## 0.74.0

### Minor Changes

- 333fc00: The exports generator gives a JSON form to bytes (a `Uint8Array`): a list of integers from 0 to 255, the form of the other typed arrays. The loader makes a `Uint8Array` from the list of an input, and an output of bytes becomes a list. A value out of the range of a byte fails the check of the input.
  
  Bytes are a list, not base64 text. A list is approximately 3 times larger. But a base64 text is also a string, so in a union, for example `string | Uint8Array`, the procedure cannot know the member. A list is not a string, so the union keeps its two members.
  
  The change to each manifest:
  
  - `@procedures/generators`: `sha256Hex` takes a text or a list of bytes. The manifest is 284 bytes larger (0.4 %). The count of procedures stays at 36 of 40.
  - `@procedures/proxy`: `answerBytes`, `encodeWebSocketFrame`, `readWebSocketFrame` and `splitBytes` get a procedure, so 6 of 14 functions have one (before: 2). The manifest is 5261 bytes larger (68 %).
  - No manifest of another wrap changes.
  
  MINOR: before 1.0.0, a breaking change raises MINOR. The input `head` of `proxy.readHttpHead` and `bytes` of `proxy.webSocketFrameLength` was an HTTP response (`{ "answer": {...} }`), and the procedure made its bytes. At this time it is a list of bytes: the procedure `proxy.answerBytes` gives them. The packages are in one fixed group, so `@procedures/generators` gets the same version. Its own change is a new input form only.

### Patch Changes

- 3850c2e: The exports generator gives the schema `{ "type": "string" }` to an intersection with `string`, for example `keyof O & string` or a branded text. A value of such a type is a string. Before, the generator read the methods of `String` and exempted the function. Two functions of `@mark1russell7/strategy-space`, `sweepOf` and `sweepGrid`, get a procedure. No manifest of another wrap changes.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. A function that was exempt gets a procedure, and no schema of a procedure changes.
- 333fc00: The wraps gate counts the output fields with no description. `undescribedOutputFields(manifest)` gives each field of an object output with no description, as `<function>.<field>`. A field takes the description of a definition through its `$ref`, as the MCP face does. `Coverage` has the optional count `undescribed`. `raisedRatchet()` keeps the lower count, and `undescribedRose()` is true when a count goes above its ratchet. The monorepo holds the count of each home in `wraps.coverage.json`, so it can only go down.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new field of `Coverage` is optional, and a ratchet with no count gives the same result as before.
- 333fc00: A `Date` in the type of a function has a JSON form: the codec `date`.
  
  - The decision: a `Date` is a text in the format `date-time` (ISO 8601, RFC 3339), not epoch milliseconds. It is the form that `JSON.stringify` gives, and the schema checks the calendar. An input has the offset `Z` or a numeric offset, and the loader makes a `Date` of the instant. An output is in UTC with milliseconds, as `toISOString()` gives it. A `Date` that is not valid or past the year 9999 has no text, so the check of the output fails.
  - `ExportsCodec` has the new member `"date"`. The generator gives the codec to a `Date` in an input and in an output, also in a list, a record and a union. A function that took a `Date` has a procedure now, and an export with another reason for its exemption keeps it.
  - `collections.dateCompare` compares two dates that come as texts.
  - `sqlite.quarantine` takes its option `now` as a text. The wrap marks the procedure as destructive and not idempotent. A host with a root refuses it, because its option `folder` can name any folder.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 333fc00: A generated procedure becomes an MCP tool when each field of its input, and each field of an object output, has a description. The model reads these descriptions to call a tool.
  
  - `@procedures/compiler` has two new functions. `fieldsWithoutText(manifest, procedure)` gives the fields of a procedure of an exports manifest with no description. `proceduresWithoutText(manifest)` gives the keys of the procedures with such a field.
  - `@procedures/bundle-assistant` gives 28 generated procedures of `geo` as new tools: the procedures with a description for each field, for example `geo.areaSquareMeters`, `geo.sunPosition` and `geo.viewshed`. Each one is pure. The other generated procedures of `geo` stay out of the tools until the home gives the text of their fields. `geo.distanceKm` stays a tool.
  - `@procedures/bundle-mcp` keeps the generated procedures of `@mark1russell7/cue` out of the tools by the same rule. The tools do not change, because the home gives no text for the fields yet.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The compiler has two new exports, and the assistant bundle has new tools. No tool goes away, and no schema changes.
- 333fc00: The exports generator merges equal schema definitions into one. A generic type gave one definition for each use, for example `Err_E` and `Err_E_2` to `Err_E_9` in `@procedures/optional` with the same schema. Each tool schema carries the definitions that it reaches, so each copy cost tokens of context.
  
  - Two definitions are equal when their schemas are equal after each reference points to its merged name. The merge repeats, so a definition that refers to two copies merges too. The first name by code unit stays.
  - Two recursive definitions of the same shape merge. A cycle of two or more definitions merges only when its members were merged before.
  - The manifests of seven wraps are made again. The manifest of `@procedures/optional` falls from 30 KB to 20 KB. The input and output of each procedure accept the same values as before. Only the names of the definitions change, and a name that stood for a copy is gone.
  
  PATCH: before 1.0.0, a backward-compatible change raises PATCH. No procedure changes its path, its input or its output.
- 333fc00: An `Iterable` input takes a list or a handle of an iterable class of the package.
  
  - The generator gives a parameter of an `Iterable` type the schema `anyOf`: first the handle of each iterable class of the package, then the list. When the type of the items holds a type parameter, the input takes each iterable class. Else the class must agree with the type of the items.
  - The loader gets an object from the handle scope only for a value with the form of a handle. Before, a procedure with a handle input needed a scope also for a call with a list.
  - A procedure with such an input stays an operator of sub-programs. The operator takes only the list, because a sub-program has no handle scope.
  - `@procedures/collections`: `collections.toArray`, `collect`, `count`, `reduce` and the other functions of an iterable take the handle that `collections.range` or a constructor of a collection gives. Their effects now read the scope `handles`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature, and a list input works as before.
- 333fc00: The exports generator has the codec `non-finite`. JSON has no number that is not finite, so `Infinity`, `-Infinity` and `NaN` are the strings `"Infinity"`, `"-Infinity"` and `"NaN"`, as in the JSON mapping of protobuf. The loader encodes such a number as its string in each output, and it decodes the string in an input. The field `nonFinite: true` of an overlay gives each number of the manifest the codec. With no field, the schema of a number does not change.
  
  `collections.graph.stopOrder` and `strategy.search.crowdingDistances` get a procedure. Their wraps set `nonFinite`. No manifest of another wrap changes.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new overlay field is optional, and its default keeps the old schemas. An output that holds a number that is not finite now gives its string, not the number. Before, the check of a number output refused such a value.
- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
- 333fc00: A record handle takes two forms in an input: a handle or the inline object. The inline object is the record with a sub-program for each function field. Before, a record that no pure factory gives was a handle only, so the inline form was dropped, for example the record `Handler` of a package with effects that are not pure.
  
  - The input schema of such a record is `anyOf` a handle or the inline object. The handle stays the first member. An output stays a handle only.
  - The loader opens each form. A value with the one key `handle` comes from the handle scope of the caller. Any other object is the inline form, and its sub-programs become functions. An inline record with its own field `handle` is no longer read as a handle.
  - The generator gives no inline form in three cases: the input names more than one record, another member of the input has a sub-program, or the record is not JSON in an input.
  - The manifests of `@procedures/collections` and `@procedures/collections-summary-tree` are written again. Each procedure that takes a record accepts the inline form too, and no procedure changes its output. The manifests grow, because each use of a generic record has its own definition.
  
  PATCH for each package: before 1.0.0, a backward-compatible feature raises PATCH. Each input accepts more values than before, and no value that was accepted is refused.
- 333fc00: `@procedures/text` gives the functions of the other entries of `@mark1russell7/text` as procedures, at `text.<entry>.<function>`.
  
  - The 21 other entries have a manifest, and 36 of their 50 functions have a procedure. Examples are `text.bm25.bm25Rank`, `text.redact.redactSecrets`, `text.passage.splitPassages` and `text.classNames.classNames`. Each procedure has no effects.
  - The new exports `textEntryManifests` and `textEntryProcedures` give the manifests and the procedures. A manifest gives the reason for each function with no procedure.
  - The procedures at `text.<function>`, `text.load` and `text.search` do not change.
  
  `@procedures/compiler`: one `wrap.json` can wrap many entries of a home.
  
  - The new field `entries` of `wrap.json` lists more entries, each with its namespace, its manifest file and its overlay. A file with no `entries` works as before.
  - `procedures-wraps`, `checkWrap()` and `writeWrap()` read each entry. The coverage of `writeWrap()` is the sum over the entries.
  - The entry `./wraps` has the new function `wrapEntriesOf()` and the new type `WrapEntry`.
  
  A patch, as the rule for 0.x gives for a new feature.
- 20898a9: The generator of exports manifests makes a procedure for more functions.
  
  - An `Error` has the codec `error`: a record of `name`, `message`, `code`, `errno`, `errcode` and `cause`. The record has no stack. The field `errors` of the overlay names the parameters of the type `unknown` that take an error.
  - A generator or an `Iterable` at the top of an output is a list, with the codec `iterated`. The loader stops at 100,000 items (`MAX_ITERATED_ITEMS`) with an error.
  - The input leaves out an optional option whose type is not JSON, for example a callback with no result. The new field `omitted` of a procedure names each one.
  - The field `signature` of the overlay names one signature of a function with more than one.
  - The key of a record of any key (`keyof any`) is a string or a number.
  - An entry of `wraps.unwrapped.json` can have the field `procedure`: the path of the procedure that covers the function.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. An old manifest gives the same procedures as before.
- 20898a9: The wraps gate joins its paths with `@mark1russell7/files/url-path`, and it has no path helpers of its own. A problem of a list file of the option `list` names the file with the given path. Before, it had only the last name of the path.
- 20898a9: The wraps gate is two procedures: `compiler.wraps.check` and `compiler.wraps.generate`. The new entry `@procedures/compiler/wraps/module` gives them, and `@procedures/bundle-dev` has them. The bin `procedures-wraps` is their command line, with the same output and the same exit codes. Each run gives a span, a point of the duration metric and one log record with the number of problems.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [97ccd66]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0
  - @procedures/cli-kit@0.74.0

## 0.73.0

### Patch Changes

- @procedures/cli-kit@0.73.0
  - @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- aa09607: A new package: `@procedures/collections-graph` gives 12 of the 13 functions of the entry `/graph` of `@mark1russell7/collections` 0.12.6 as procedures, in the namespace `collections.graph`.
  
  - The generator of `@procedures/compiler` writes each procedure from the types of the entry. Each procedure is pure: it reads nothing and writes nothing.
  - The procedures give shortest paths, alternative paths, critical paths and schedules of tasks. They also give strongly connected components, the minimum hitting set and the reliability of a network.
  - A function in an input is a sub-program. For example, the operations of the ring of `collections.graph.twoTerminalReliability` can call `rational.add` and `rational.mul`, so the reliability is an exact fraction.
  - `stopOrder` has no procedure. Its output can hold `Infinity`, and JSON has no form for a number that is not finite.
  
  The generator of `@procedures/compiler` has a new codec, `typed-array`. A typed array of numbers, for example an `Int32Array`, is a list of numbers in an input and in an output. The items of an integer type have the range of the type. The new keyword `x-procedures-typed-array` (the export `TYPED_ARRAY_KEYWORD`) names the type, so the loader makes the same type from an input. A `Uint8Array` holds bytes, so it stays unwrapped.
  
  The generator also has two new rules:
  
  - An `ArrayLike` is a list. Before, it was an object with a `length`.
  - A property of a type that can be undefined, for example a type parameter with no constraint or `unknown`, can be absent. JSON has no undefined, so before, such a property failed the check of the output when its value was undefined.
  
  The two rules fix four earlier wraps:
  
  - `@procedures/statistics`: `statistics.ridgeSolve` takes the lists `gram` and `moment`. Before, its schema wanted an object with a `length`, so no call passed the check of the input.
  - `@procedures/geo`: the field `values` of the definition `ValueGrid` is a list. Before, it was an object with a `length`.
  - `@procedures/optional` and `@procedures/optional-read`: the field `value` of `Some` and `Ok` can be absent, and the field `error` of `Err` too. Their type parameter can be undefined.
  
  A patch for each package: the rule for 0.x gives a PATCH for a new feature and for a fix.
- 4321bb1: A new package: `@procedures/collections-summary-tree` gives 18 of the 21 functions of the entry `/summary-tree` of `@mark1russell7/collections` 0.12.6 as procedures, in the namespace `collections.summaryTree`.
  
  - A tree holds the functions of its spec, so it is not JSON. The procedure `of` keeps the tree in the handle scope of the caller and gives a handle.
  - The other procedures take the handle. A change gives a new handle, and the first tree does not change.
  - The functions of the spec are sub-programs. For example, `monoid.combine` can call `rational.add`, so each summary is an exact fraction.
  - `splitAt` and `split` give a pair of trees, and `leaves` gives a generator. These three functions have no procedure.
  
  The generator of `@procedures/compiler` has a new rule: a record handle. A record is an interface or an object type that is not JSON, for example an object with a function.
  
  - A record is a handle when a function gives it at the top of its result and a function takes it. A pure factory that is not generic keeps its earlier form.
  - The kind of the handle is the package and the name of the type, for example `@mark1russell7/collections#SummaryTreeRecord`.
  - A parameter that takes a record or a list takes the two forms. The loader opens only a handle, so a list goes to the function as it is.
  
  The manifests of `@procedures/geo` and `@procedures/sqlite` are written again with the new rule. No procedure changes its input or its output:
  
  - In `@procedures/geo`, two definitions with the same schema change their names.
  - In `@procedures/sqlite`, `salvageEventLog` still has no procedure. Its reason is now the function in `options.parse`.
  
  The README of `@procedures/collections-graph` names the new package, and it lists the one function of the graph entry with no procedure.
  
  A patch for each package: the rule for 0.x gives a PATCH for a new feature and for a fix.
- 28cf8f0: The generator of `@procedures/compiler` wraps three more kinds of export:
  
  - A function that gives a function becomes one procedure with the inputs of the two calls. The procedure calls the first function, then the function that it gives, and gives the result. The new field `secondCall` of the procedure names the inputs of the second call. A rest parameter in the second call, or a second-call input with the name of a first-call input, stays unwrapped.
  - A type that is an indexed access, a conditional type or a substitution gets the schema of its constraint.
  - A function parameter that gives `T | Promise<T>` takes a sub-program that gives `T`. A function parameter that gives only a promise stays unwrapped.
  
  Thus `@procedures/generators` gives more functions of `@mark1russell7/rigor-generators` as procedures, for example `generators.mulberry32`, `generators.sampler`, `generators.familyMap`, `generators.coveringRows` and `generators.shrinkPointAsync`. The tests of the package include property tests and a check of the spans of each call.
  
  The same rule gives new procedures to three other wraps: `geo.pointLocator` and `geo.regionSimplifier`, `algebra.overValues`, and the five decoder makers of `optional.read` (`decodeArray`, `decodeFields`, `decodeOneOf`, `decodeOptional` and `decoderOf`). Thus each function of the entry `/read` of `@mark1russell7/optional` has a procedure.
  
  A patch, as the rule for 0.x gives for a new feature.
- 245d962: The new entry `./wraps` and the new bin `procedures-wraps` give the wraps gate of one package. `procedures-wraps generate` writes the manifest of the home that `wrap.json` names, and `procedures-wraps check` fails for a new export with no procedure and no entry in `wraps.unwrapped.json`, and for a stale entry. The home is the package itself or a package in `node_modules`, and the generator also reads a TypeScript source file of an entry. The wraps script of the monorepo now uses this gate. A patch, as the rule for 0.x gives for a new feature.
- a3ff20c: The bin `procedures-wraps` reads its flags with the parse of `@procedures/cli-kit`. Thus `--package=<folder>` gives the same folder as `--package <folder>`. Before, the bin ignored the form `--package=<folder>` and checked the working folder, so the gate could pass or fail on the wrong package. An unknown flag, an extra argument and an empty folder stop the bin with the exit code 2, and the gate does not start. A command with no `--package` tells that it checks the working folder. A patch, as the rule for 0.x gives for a fix.
- ee799cf: `@procedures/generators` takes `@mark1russell7/rigor-generators` 0.2.10. The package gives 36 of the 40 functions of the library as procedures, in the namespace `generators`.
  
  - New procedures: `productRows`, `matrixRows`, `breaksRule` and `coveringSubset` give the rows of a test design, with the forbidden combinations of the library. `logGamma`, `logBeta` and `betaShares` give the functions of a beta law. `oneAtATimePoints` gives the points of a one-at-a-time design.
  - `coveringRows` and `tupleCoverage` take the new option `forbid`.
  - The input of `generators.sha256Hex` is `{ "value": "abc" }`. Before, it was `{ "text": "abc" }`, because the library renamed the parameter. The procedure takes a text. A `Uint8Array` has no JSON form yet.
  - `createSha256` has no procedure. It gives an object with the methods `update` and `digest`.
  
  The generator of `@procedures/compiler` has a new rule. A parameter of a union type with some members that are not JSON takes the members that are JSON. An example is the string of `string | Uint8Array`. The procedure then takes a part of the inputs of the function, so each input is correct. The description of the parameter names the other members.
  
  A definition and an output do not get this rule. There, the value can be a member that is not JSON.
  
  In `@procedures/sqlite`, the rule changes the detail of three exemptions, but no procedure. `ensureProjection`, `openCheckedEventLog` and `openEventLog` stay exempt for a different part of their signature.
  
  `@procedures/generators` gets a MINOR: the rule for 0.x gives a MINOR for a breaking change. The input of `generators.sha256Hex` changes its property `text` to `value`. `@procedures/compiler` and `@procedures/sqlite` get a PATCH: the rule for 0.x gives a PATCH for a new feature and for a fix.
- Updated dependencies [84d9d2a]
- Updated dependencies [52ceba6]
  - @procedures/cli-kit@0.72.0
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0

## 0.65.0

### Patch Changes

- e7ec32b: `@procedures/compiler` has the new entry `./api`: the format `api-operation/1`. One document gives one operation of an HTTP API as data, and each value is a term of the formula kit of `@mark1russell7/coeval`.
  
  - `buildApiRequest(operation, input, credentials)` gives the URL, the method, the headers and the body of one call. It checks the input and the credential against their JSON Schemas, and it does not send the request.
  - `extractApiResponse(operation, response)` reads the status, the headers and the body text of the answer into a success or a failure. It does not throw.
  - `apiOperationIssues(operation)` gives the problems of the structure of a document.
  - The validator of `@cfworker/json-schema` (MIT, no dependencies) checks each schema. The `$schema` of a schema sets its draft. It is a new dependency of `@procedures/compiler`.
  - The entry imports no Node built-in, so a browser can use it.
  - The range of `@mark1russell7/coeval` goes from `^0.34.0` to `^0.38.1` in both packages, for the standard operations `STD_OPS`. The breaking steps 0.35.0 to 0.38.0 change no import of these packages.
- 4e20391: Handles in the exports generator. A parameter or an output of a class type gets a handle. Its schema has the keyword `x-procedures-handle` with the kind of the class, for example `node:sqlite#DatabaseSync`. The loader keeps the object of an output in the handle scope of the caller. It gets the object of a handle input from the same scope. A procedure that takes a handle reads `handles`, and a procedure that gives a handle writes `handles`. Thus a function that was exempt because of a class instance gets a procedure. `closeValue` of `@procedures/client` closes an object as a scope closes it.
- abf52af: Handles for the inputs of an interface. In the exports generator, a parameter of an interface takes a handle of each class of the package that is assignable to it. For example, a `SqlConnection` takes a `node:sqlite#DatabaseSync`. A parameter of a type parameter uses its constraint. An input with more than one kind has the list of the kinds in `x-procedures-handle`. `handleSchema` and `HandleScope.get` of `@procedures/client` also take a list of kinds. The manifest of `@procedures/optional` has the members of two `Result` unions in a different sequence. The schemas accept the same values.
- 420ebdc: `@procedures/sqlite` has generated procedures for 9 functions of `@mark1russell7/sqlite`. `sqlite.openDatabase` gives a database handle in the scope of the caller. The other 8 procedures take the handle, for example `sqlite.tableColumns` and `sqlite.checkIntegrity`. The register entry also registers `handle.list` and `handle.close`.
  
  `exportsModule()` of `@procedures/compiler` also takes a loader in place of the functions. The first call loads the package one time. A failed load does not stay. The overlay of a wrap can give the rules under a root of a host (`fsRoot`). The loader gives them to each procedure as `metadata.fsRoot`.
  
  The MCP tools do not change: `@procedures/bundle-mcp` keeps the new procedures out of the tools.
- f1c599f: The generator of `@procedures/compiler` gives the members of a union a canonical sequence. Before, the sequence came from the type ids of TypeScript, and a new call of the checker changed it.
  
  - The `anyOf` and `enum` lists start with the primitive types. The number literals and the bigint literals follow by value. Then come the string literals by code unit. The other types come last, by the code units of their text.
  - The names of the definitions come from the same sequence. Thus a change in a different part of the generator does not rename a definition.
  - A manifest keeps only the definitions that its procedures reach through `$ref`. A function that the generator refused kept dead definitions before.
  
  The manifests of the wrap packages change only in the sequence of their lists, and lose definitions with no reference. Their schemas accept the same values.
- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0

## 0.62.1

### Patch Changes

- 4ce6ac9: A `bigint`, a `Map`, a `Set` and an `Iterable` input can go into a procedure: each has a codec, a JSON form.
  
  - The generator of `@procedures/compiler` gives each of these types a schema with the new keyword `x-procedures-codec`. A `bigint` is a decimal string, a `Map` is a list of entries, and a `Set` or an `Iterable` input is a list.
  - The loader `exportsModule()` decodes the input with its schema before the call. In a union, the value goes to the first member whose schema accepts it. The codec of a constructed input is decoded before its factory makes the value.
  - `jsonValue()` gives the JSON form of a `bigint`, a `Map` and a `Set` at each depth. Before, a `Map` and a `Set` became `{}` in JSON, and a `bigint` failed.
  - A sub-program gets the JSON form of each argument, and the function of the package gets the decoded result.
  - An `Iterable` in an output stays exempt with the reason `output-not-json`, because an iterable can have no end. So a sub-program cannot take an `Iterable`.
  - The new exports `CODEC_KEYWORD` and `ExportsCodec` give the keyword and its values.
  - `@procedures/algebra` has 44 procedures (before 41), `@procedures/quantity` has 31 (before 27), and `@procedures/statistics` has 82 (before 81). The new procedures include `quantity.convertExact`, `quantity.parseUnit`, `algebra.parseExpr` and `statistics.runningOf`.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. A manifest with no codec loads as before.
- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- b7fbc8e: A parameter that is not JSON can now get a constructed input: a pure function of the package makes its value from JSON before each call.
  
  - The generator of `@procedures/compiler` finds the factory of the type of a parameter. A factory is a pure export with one signature that gives an object. The schema of the parameter is the input of the factory, with the new keyword `x-procedures-construct`.
  - When more than one factory gives a type, the new field `constructors` of the overlay names one. Without it, the function stays exempt, and the detail names the factories.
  - The loader `exportsModule()` makes a new value with the factory before each call. It throws when the package does not export the factory.
  - The new exports `CONSTRUCT_KEYWORD` and `ExportsConstruct` give the keyword and its value.
  - Fix: a function parameter whose result is a function now gets the exemption `function-parameter`. Before, its sub-program gave JSON where the package expected a function.
  - `@procedures/generators` now has 23 procedures, for 23 of the 31 functions of `@mark1russell7/rigor-generators`. Six designs take a `Random` as the input of `random`, for example `{ "seed": 7 }`.
  - The new program `latin-hypercube-from-a-label` of `wraps.programs.json` uses a constructed input.
  
  PATCH: before 1.0.0, a backward-compatible feature and a fix raise PATCH. The new overlay field is optional, and the old manifests load without a change.
- b3e65e7: A function parameter of a wrapped package is a sub-program. A sub-program is one call of a pure procedure, as data. It reads the parameters of the function as `{ "$ref": "<name>" }`. In a program, `"$when": "$never"` keeps it as data.
  
  - The generator gives the position a schema with the keyword `x-procedures-program` (`PROGRAM_KEYWORD`). The keyword gives the names and the schemas of the parameters, and the schema of the result (`ExportsProgram`).
  - The loader compiles the call into a function that gives its value at once. The function uses only operators: the pure procedures of exports manifests that give no promise.
  - The loader finds each operator in the registry of the caller and obeys its `expose` rule. It examines the input of each operator and the result with their schemas.
  - A function that a sub-program cannot give stays exempt with the reason `function-parameter`. A function in an output gives the reason `output-not-json`.
  - A trailing absent argument before a rest parameter stays in its position. Before, the rest moved into the absent parameters.
  - `@procedures/statistics` has 81 procedures, not 74. The statistic of `bootstrap`, `bootstrapClusters`, `bootstrapStrata`, `bootstrapTwo`, `pairedPermutation` and `twoSamplePermutation` is a sub-program. So are the cluster of `bootstrapClusters` and the option `information` of `choosePair`.
- 9efdd12: The new package `@procedures/generators` gives the functions of `@mark1russell7/rigor-generators` as procedures: seeds, hashes, canonical JSON, draws and designs. It is the second wrap package.
  
  - The package has 17 procedures in the namespace `generators`, for 17 of the 31 functions of `@mark1russell7/rigor-generators` 0.2.0. Each procedure has no effects. The README gives the reason for each of the other 14 functions.
  - The generator of `@procedures/compiler` puts a named union into `$defs` one time. Before, a recursive union, for example `DistributionSpec` of `rigor-generators`, overflowed the stack. For an output with an `undefined` member, the schema is the definition or `null`.
  - The generator fails closed on a schema deeper than 64 levels: the function gets an exemption.
  - The manifest of `@procedures/statistics` now has its named unions in `$defs`. The procedures and their inputs do not change.
  - A wrap with `"pure": true` in its `wrap.json` has the gate of kind 1. Its procedures have no effects, and `client.browser` lists its three entries.
  - The new file `wraps.programs.json` holds programs across the pure wraps. `node scripts/wraps.ts check` starts each program two times. The check fails when a result changes, when a program calls a procedure outside the pure wraps, or when no program uses a pure wrap.
  
  PATCH: before 1.0.0, a new package and a backward-compatible fix raise PATCH. No export changes in a way that breaks a caller.
- 870f429: Four new wraps of kind 1, made from the types of their homes, with no procedure written by hand:
  
  - `@procedures/predicates`: 13 of 13 functions of `@mark1russell7/predicates`.
  - `@procedures/quantity`: 27 of 32 functions of `@mark1russell7/quantity`. The other 5 hold a `bigint`.
  - `@procedures/algebra`: 41 of 46 functions of `@mark1russell7/algebra`.
  - `@procedures/optional`: 20 of 23 functions of `@mark1russell7/optional`. The other 3 are overloads.
  
  Each wrap is pure. `wraps.programs.json` has three new programs across the libraries: the netem time of a datagram (algebra and quantity), the side of the median point of a sample (predicates and statistics), and the text of a duration that can be absent (optional and quantity).
  
  Fixes of the generator of `@procedures/compiler`:
  
  - The type `{}` is each JSON value but `null`, as in TypeScript. So `NonNullable<T>` is the schema of `T` without `null`. Before, the schema was an object with no properties, so the output check of `optional.fromNullable` refused a number.
  - `ReadonlyMap` and `ReadonlySet` are not JSON, as `Map` and `Set`. The detail of an exemption now names the type.
  - The description of a parameter has no hyphen of TSDoc. This changes 15 descriptions of `@procedures/statistics` and `@procedures/generators`.
  
  PATCH: before 1.0.0, a backward-compatible feature and a fix raise PATCH. The new packages and procedures add to the API, and the fixed schemas take each value that the function takes.
- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

- 56cd2bc: The generator of procedures from the types of a package. `generateExportsManifest()` of the new entry `@procedures/compiler/generate` reads the declaration files of a package. It gives a manifest as data: a procedure for each public function whose inputs and output are JSON. The JSON Schemas come from the types, and the descriptions come from the doc comments. Each other function gets an exemption with its reason. `exportsModule(manifest, functions)` gives the procedure module of a manifest, also in a browser.
  
  - The entry `./generate` reads the compiler API of TypeScript 5 as the optional peer `typescript-api` (`npm:typescript@^5.9.3`), because TypeScript 7 has no compiler API in JavaScript.
  - A type that does not resolve fails closed: it gives an exemption, not a schema that accepts each value. A re-export that does not resolve gets the exemption `unresolved`.
  - The generator reads the real path of the declaration file, as Node.js does. Thus a package that pnpm links into `node_modules` resolves its own imports.
  - A call in process gives the JSON form of the output, as a call over HTTP does. An `undefined` item of an array becomes `null`, and a property with an `undefined` value is absent.
- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [a87cdda]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0

## 0.56.0

### Minor Changes

- 13996cf: The release train: the ranges of @mark1russell7/coeval, @mark1russell7/quantity, @mark1russell7/text, @mark1russell7/files change to a version outside the old range. This release has breaking changes.

### Patch Changes

- Updated dependencies [13996cf]
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1

## 0.55.0

### Minor Changes

- fd9c6d4: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range. This release has breaking changes.

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1

## 0.53.0

### Patch Changes

- The packages use the new versions of their dependencies of the owner: `@mark1russell7/service` `^0.8.3`, `@mark1russell7/coeval` `^0.26.1` and `@mark1russell7/docker-sqlite` `^0.3.0`. The range of `@mark1russell7/collections` stays `^0.5.0`: its version 0.7.0 and later remove names that `@procedures/collections` exports.
- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1

## 0.48.0

### Minor Changes

- c839add: The release train: the ranges of @mark1russell7/coeval, @mark1russell7/quantity, @mark1russell7/collections, @mark1russell7/cue change to a version outside the old range.

### Patch Changes

- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1

## 0.47.0

### Minor Changes

- 2f0c7b0: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.
- ad70c38: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.
- 47819c6: The release train of 2026-11-02: the ranges of `@mark1russell7/coeval` change from `^0.15.0` to `^0.17.0`. In coeval 0.17.0, `conforms` has a new truth for `formula.if`, `formula.and` and `formula.or`.

### Patch Changes

- e913014: Each module imports zod with `import * as z from "zod"`, not `import { z } from "zod"`. With the old form, an esbuild bundle got each locale of zod: 264 kB of minified code (esbuild metafile of the journey worker of the site). The Vite build of the site gives the same worker files with both forms. The procedure scaffolder writes the new form in `types.ts`. The API and the behavior stay the same.
- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0

## 0.46.0

### Minor Changes

- 10dcc3c: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0

## 0.45.0

### Minor Changes

- 70b2245: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0

## 0.44.0

### Minor Changes

- 19b7a25: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1

## 0.41.0

### Minor Changes

- fc52431: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0

## 0.35.1

### Patch Changes

- cc80f74: PATCH: internal, no change to the public API. The procedure boilerplate of tracker item O65, after O58.
  
  - The `src/module.ts` of 37 packages gives its module and its register function with `definePackage()`. Each export keeps its name, its type and its behavior. The root and `./module` register nothing. `./register` registers in the global registry, as before.
  - The output schemas of `ics.parse`, `ics.fetch`, `json.query`, `json.patch`, `json.merge` and `yaml.parse` have the type of the declared output (`z.ZodType<T>`). The validation and the JSON Schema stay the same.
  - The `described()` helper of `@procedures/mongo` uses `typed<T>()` instead of the deprecated `zodAdapter()`. Its schemas validate and describe the input as before.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0

## 0.34.0

### Patch Changes

- fa1a61a: Less boilerplate in each procedure definition (dedupe review F1, tracker item O58).
  
  PATCH (pre-1.0): this change adds exports and deprecates names. It removes no export and changes no behavior.
  
  - `@procedures/client` has the new export `typed<T>()`. It is the one pass-through schema that gives only the type `T`.
  - `@procedures/client` has the new export `definePackage(name, procedures, requires?)`. It gives `{ module, register }` and registers nothing at the call. The new type `PackageDefinition` is its result.
  - `zodAdapter` is deprecated. `input()` and `output()` take each Standard Schema and infer its type, so a zod schema goes in directly.
  - `typedAnySchema` and `outputSchema` are deprecated. Use `typed<T>()`. They give the same pass-through schema.
  - The procedures of the packages give their zod schemas to `input()` and `output()` directly. The `.build() as AnyProcedure` casts are gone. The schemas, the types of the exports and the validation do not change.
  - `mark procedure new` writes `.input(<Name>InputSchema)` and `.output(<Name>OutputSchema)`, without `zodAdapter`.
  
  Migration:
  
  - Apps: no change at this time. The deprecated names work until the next MINOR.
  - Before the next MINOR, replace `zodAdapter<T>(schema)` with `schema`. To keep the check of a schema against a type, write `const schema: z.ZodType<T> = ...`.
  - Before the next MINOR, replace `typedAnySchema<T>()` and `outputSchema<T>()` with `typed<T>()`.
  - A parse-only object (`{ parse }`) in `zodAdapter` becomes a Standard Schema with a `~standard` property.
- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6

## 0.27.5

### Patch Changes

- @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4

## 0.27.3

### Patch Changes

- @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2

## 0.27.1

### Patch Changes

- 146d38e: The kernel `@mark1russell7/coeval` goes from `^0.5.0` to `^0.6.3` in `@procedures/client` and `@procedures/compiler`.
  
  PATCH: a dependency update with no change that a caller can see.
  
  - Since coeval 0.6.3, the kernel gives a `Failure` of the host its own error value, without a cause. The client now keeps a `Failure` that a procedure throws as the cause of that error value. Thus `client.exec()`, `runProgram()`, `client.tryCatch` and `client.parallel` give the same `Failure` and the same message `<code> <reason>` as with coeval 0.5. The tests in `program.test.ts` pin this.
  - In coeval 0.6.3, an attribute of the standard tree that holds `undefined` no longer reads as `#N/A`. The world of a program has no standard tree, and its names are plain objects. Thus a `$ref` gives the same result as before.
  - In coeval 0.6.0, `mergeMachines` refuses a name that two machines define, unless the later machine names it in `replaces`. The client does not merge machines.
  - The declarations of `PROGRAM_WORLD`, `programMachine()`, `documentAt()` and `ProgramDocument` use the coeval types `World`, `Machine`, `Key` and `Json`. These types have no change. The types that `Machine` reaches get only new optional fields. The public API snapshot has no change.
- Updated dependencies [146d38e]
  - @procedures/client@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1

## 0.26.0

### Minor Changes

- a16af64: Changed: a program runs on the kernel of coeval (`@mark1russell7/coeval` `^0.5.0`, roadmap item M14, coeval decision D13). The program format and its rules do not change.
  
  - The range `^0.5.0` of `@mark1russell7/coeval` has the kernel fixes of 0.4.1 to 0.4.3 (the narrowing of capabilities in `check()`, the place of a compile throw and of a waiting runner, the step parts after a failed `let`, `#DEPTH!` for an endless recursion, unknown `ops.*`/`ext.*` names in `check()`, `docEquals()` on dates and maps). The types of the client that name coeval types stay the same, with one addition: `Machine`, the type that `programMachine()` gives, has the new optional member `known` (coeval 0.4.3). `World`, `Key`, `Json` and `EvalError` do not change.
  
  - `desugarProgram()` changes the `$proc` form into a run document of coeval, and one run of the kernel runs it (`runProgram()`). `client.exec()`, `client.execStream()`, `hydrateInput()`, `prepareRootCall()`, `executeRef()`, the control-flow procedures and the body of a defined procedure use this run.
  - Each call of a program is an effect. The client does it with `client.call()`, so `invokeProcedure()` stays the authority for the admission, the validation, the interceptors and the exposure rules of each call. A failed call throws the same error as before, with its message and its code.
  - The logic of `client.chain`, `client.parallel`, `client.conditional`, `client.and`, `client.or`, `client.map`, `client.reduce` and `client.tryCatch` is a runner of the kernel. The procedures keep their registrations and their schemas.
  - The envelope form reads its envelopes with the helpers of coeval. Its literal stays `{ "type": "literal", "value": x }`, as in 0.23.0, and `toEnvelopeProgram()` writes this form. The type `"lit"` (the kind of the kernel, coeval D12) is an alias: `{ "type": "lit", "value": x }` is also a literal.
  - New exports: `runProgram`, `runDocument`, `runControl`, `runOperand`, `programMachine`, `PROGRAM_WORLD`, `desugarProgram`, `desugarInput`, `desugarControlValue`, `originOf`, `documentAt`, `namesOfScope`, `scopeOfNames`, `nameKey`, `nameOfKey` and their types.
  - `@procedures/compiler`: the name rules (`unknown-name`, `use-before-definition`) run through `check()` of the static kit of coeval on the run document. New exports `nameDiagnostics()` and `bindScopes()`. `resolveScopes()` gives the same diagnostics, with the same codes and messages, in a different order (see below).
  - PROGRAM-FORMAT.md revision 2: section 13 "Programs on the kernel of coeval".
  
  MINOR: before 1.0.0, a breaking change raises MINOR. These behaviors change:
  
  1. `client.parallel` with `failFast`: the first error comes at once, as before. The other tasks now stop at their next wait, so their later calls do not start. A call that started goes on in its procedure. Before, the other tasks went on in the background to their end.
  2. `HydrateOptions.parallel`: the refs that start at the same time now always operate with failFast. After the first error, the other refs stop at their next wait. Before, they went on in the background (`Promise.all`).
  3. A call or an operand that throws `undefined`: the caller now gets `new Error(<reason>)`, with the reason of the kernel. The error of a task of `client.parallel` and the name `error` of `client.tryCatch` get that reason. Before, the caller got `undefined`, and the error text was `"undefined"`. An `Error`, a text and the other values stay as they are.
  4. `resolveScopes()` of `@procedures/compiler` gives the warnings for the raw input first, and then the diagnostics of the names. Before, the diagnostics came in the order of the program tree.
  5. In the envelope form, the types `["ref"]` and `["lit"]` (arrays of one key) are the kinds `ref` and `lit` of the kernel. Before, they were calls of the procedures with the paths `["ref"]` and `["lit"]`. A ref into the world, `{ "type": "ref", "value": ["world", "ref"] }`, stays a call of the procedure, and `toEnvelopeProgram()` now writes this type for these two procedures.
  
  Migration:
  
  - For 1 and 2: when the later calls of the other tasks must run, wait for those tasks yourself (for example, start them in a separate program and join their results), or do not use `failFast` (for 1) or `parallel` (for 2).
  - For 3: throw an `Error`.
  - For 4: sort the diagnostics by `pointer` when the order matters.
  - For 5: for a call of a procedure with the path `["ref"]` or `["lit"]`, write a ref into the world as the type: `{ "type": { "type": "ref", "value": ["world", "ref"] }, "value": input }`. Or keep the program in the `$proc` form: `{ "$proc": ["ref"], "input": input }` is a call, as before.
  
  Speed: the property tests that run each program three ways (`equivalence.test.ts` of the compiler) are about 1.4 times slower on the CI runners: 29.4 s before and 40.0 s after, the sum of the Node 22, 24 and 26 jobs, the mean of 3 runs of main and 4 runs of this change. The program tests of the client (`src/procedures/`) take about the same time: 8.5 s and 8.8 s.

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0

## 0.25.0

### Patch Changes

- 16562ee: Deprecated: five behaviors of the programs (decision D13). The next MINOR (the programs on the kernel of coeval, roadmap item M14) changes them. This release changes no behavior and no API: it adds the notes "Deprecated behavior" to the doc comments, and the section "Deprecated behaviors" of PROGRAM-FORMAT.md. The functions and the options stay, so the notes are not `@deprecated` tags.
  
  - `failFast` of `client.parallel`: at this time, the other tasks go on in the background after the first error. From the next MINOR, they stop at their next wait, and their later calls do not start. When those calls must start, wait for the tasks yourself, or do not use `failFast`.
  - `HydrateOptions.parallel`: at this time, the other refs go on in the background after the first error (`Promise.all`). From the next MINOR, the refs always operate with failFast. When their calls must start, give `parallel: false`.
  - A call that throws `undefined`: at this time, the program fails with `undefined`, and the error text of `client.parallel` and `client.tryCatch` is `"undefined"`. From the next MINOR, the program fails with an `Error` that has the reason of the kernel. Throw an `Error`.
  - `resolveScopes()` of `@procedures/compiler`: at this time, the diagnostics come in the order of the program tree. From the next MINOR, the warnings for the raw input come first, and then the diagnostics of the names. Sort the diagnostics by `pointer` when the order matters.
  - The types `["ref"]` and `["lit"]` of the envelope form (arrays of one key): at this time, they are calls of the procedures with these paths. From the next MINOR, they are the kinds `ref` and `lit` of the kernel. For a call of these procedures, write a ref into the world as the type: `{ "type": { "type": "ref", "value": ["world", "ref"] }, "value": input }`. A ref into the world stays a call, and the `$proc` form does not change.
  
  PATCH: documentation only. No export, no type and no behavior changes.
- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0

## 0.14.1

### Patch Changes

- fc968f6: Fixed: `@procedures/geo`, `@procedures/ics` and `@procedures/splay` import `@procedures/client/browser`, not the root of `@procedures/client` (CLI-39). The root also exports `HttpServerTransport`, which imports `http`. Thus a browser build with Vite found `http` and gave a warning. The exports of the packages do not change.
  
  New: each package that operates in a browser names its browser entries in the field `client.browser` of its `package.json`. A CI check bundles each of these entries for a browser with esbuild. The check fails when an import reaches a Node built-in, with or without the prefix `node:`. The root of `@procedures/client` joins the check after CLI-6. `@procedures/splay` joins it when `splay.bridge.info` reads its version without `node:fs/promises`.
- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [d919678]
- Updated dependencies [057d69a]
- Updated dependencies [b2a1a1e]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [afd6a19]
- Updated dependencies [057d69a]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0

## 0.3.0

### Minor Changes

- 29a7b29: Outputs of the compiler (roadmap R23). `toMermaid()`, `diagramProgram()` and the procedure `program.diagram` draw a program as a Mermaid flowchart from its IR: the steps of a chain in order, the fork and the join of `client.parallel`, the decision of `client.conditional`, the `try` part and the `error` arrow of `client.tryCatch`, the loop of `client.map` and `client.reduce`, the stop arrows of `client.and` and `client.or`, and a dotted arrow from each name to each `$ref` that reads it. Dynamic and deferred calls have their own class, and `mermaidText()` writes each unsafe character as an entity code, so no label can break the syntax. `explainProgram()` and the procedure `program.explain` give the effects of a program, each call with its declared effects and the answer of `explainInvocation()` under the capability (the capability of the caller when the input has none), the diagnostics and a short summary. `toOpenRpc()` and the procedure `sdk.openrpc` write the manifest as an OpenRPC 1.3 document, with the effects as `x-effects`. `toTypeScriptSdk()` and the procedure `sdk.typescript` write a typed TypeScript SDK: an input type and an output type for each procedure, and `createSdk(client)` with `sdk.<namespace>.<name>(input)` methods. A test type-checks the SDK of the core procedures. `sdk` is not an MCP tool namespace. In `@procedures/mcp`, the description of a tool for a defined procedure with `inferredEffects` gets a sentence such as "It reads fs and changes store." (`toolDescription()`). The MCP server of `@procedures/mcp-dev-tools` has the tools `program.diagram` and `program.explain` (67 tools).
- 9bc2ddb: A new package, `@procedures/compiler`, the compiler of programs (roadmap R20 and R21). `checkProgram()` and the procedure `program.check` examine a whole program before the first call: an unknown name, a name before its step, an unknown or hidden procedure, an input that does not agree with its JSON Schema, a call that the capability refuses, a `$never` trap and the effects of the program (`may` and `must`). A call whose program the compiler cannot see fails closed under a capability that limits effects. The facts come from a registry or from a manifest, so the check works in a browser. `compileProgram()` and the procedure `program.compile` write the checked program as an `async (ctx, input) => output` function: closures for a host, and the text of an ES module (JavaScript or TypeScript) with a source map. The function makes the same calls through `ctx.client.call` in the order of the interpreter. A property test compares the interpreter and the two forms of the code on hundreds of random programs: the result, the error and the order of the calls.
- a70d445: `procedure.define` keeps the effects of its body (roadmap R22). `programCheckInterceptor()` checks the body of each definition, refuses a body with an error, and gives its effects to `procedure.define` in the internal metadata key `__inferredEffects`. Each transport removes `__` keys from a request, so a remote caller cannot claim effects. The defined procedure keeps them as `metadata.inferredEffects`, and `toolHints()` uses them: before, a defined procedure had no hints. The admission still examines each nested call. New exports: `INFERRED_EFFECTS_METADATA_KEY`, `inferredEffectsOf()`, `effectsValue()`.
- f5ed492: The check before the run in the hosts (roadmap R22). `programCheckInterceptor()` of `@procedures/compiler` checks the program of each call to a data-driven procedure before the first step. When the check finds an error, no step starts, so a refusal in step 3 comes before the write of step 1. The MCP server of `@procedures/mcp-dev-tools` uses it (`MCP_PROGRAM_CHECK=false` turns it off). `bundle-mcp` and `bundle-dev` have the compiler module, so Claude gets the tools `program.check` and `program.compile` (65 tools), and `mark program check` works.

### Patch Changes

- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [a70d445]
- Updated dependencies [bc70357]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [d81d0ed]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [b07bb50]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0
