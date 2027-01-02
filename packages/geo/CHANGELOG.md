# @procedures/geo

## 0.77.2

### Patch Changes

- 9abe79b: `geo.addressPoint` accepts a ZIP code. The check of the field `zip` refused each real ZIP code, because its regular expression had lost two backslashes.
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/json@0.78.0
  - @procedures/client@0.77.7

## 0.77.1

### Patch Changes

- 28ba78a: The atomic write of a file has one home, the entry `./atomic` of `@mark1russell7/files`.
  
  - `@procedures/fs/files` exports `writeFileAtomic()` and `writeFileAtomicSync()` from the home. The names and the options are the same.
  - A close of the temporary file that fails does not close the same descriptor two times.
  - The file stores of `@procedures/store` and the kept tiles of `@procedures/geo` use the function of the home. The program store now flushes its file to the disk before the rename.
  - An archive, a download of S3, a shot of a page and a copy of a database try the last rename again while Windows holds the target.
- fbcc6f5: New versions of the home packages give new procedures: the due, the first and the last fire time of a schedule (`algebra.cron.dueFire`, `firstFire`, `lastFire`), the cycles of a directed graph (`collections.graph.directedCycles`, `cycleThrough`), the unique keys of a list (`collections.uniqueKeys`), and the facts, the check and the copy of the databases of a folder (`sqlite.databaseFacts`, `checkDatabases`, `copyDatabases`, `databaseNames`). The four sqlite procedures are not tools of the MCP server yet. The charts of `@procedures/pages` accept the field kind `json` and the field role `content` of splay.
- 68695ef: A call of a public host survives a loopback answer of the resolver. On some machines, a public name resolves to a loopback address for a time, for example `127.0.0.2`.
  
  - The host check of `@procedures/http` still refuses a loopback address, and connects to no such address. When all the addresses of a public name are loopback addresses, the check looks the name up again after a wait.
  - The waits are 1, 2, 4 and then 8 seconds, less a random part. The whole time is at most 30 seconds, and it ends before the time limit of the call. The signal of the call stops it.
  - The refusal names the host, its addresses, the resolver and the count of the lookups.
  - The counter `http.host.lookups` counts these lookups by outcome. The active span gets the event `http.host.lookup` for each one, and each loopback answer writes a WARN log record.
  - `createHttpModule()`, `createHostFetch()` and `createHostPolicy()` have the new options `loopbackWaitMs`, `clock` and `random`. With `loopbackWaitMs: 0`, the check looks up one time and writes no telemetry, as before. The policy proxy always does this.
  - `checkHost()` takes a signal and the time that the call has left. The fetch of `createHostFetch()` and its member `check` take the time limit of the caller (`timeoutMs`), and `check` also takes a signal. `@procedures/geo`, `@procedures/ics` and `@procedures/weather` give them. Thus the caller gets the refusal and not a time-out.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/compiler@0.77.0
  - @procedures/json@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/compiler@0.76.6
  - @procedures/json@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/compiler@0.76.5
  - @procedures/json@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/compiler@0.76.4
  - @procedures/json@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/compiler@0.76.3
  - @procedures/json@0.76.3

## 0.76.2

### Patch Changes

- 473c168: The wraps follow the newest versions of their libraries, and each new function has a procedure or a reason. No older procedure changes.
  
  - `algebra.*` (28 procedures): the models of a network card, of netfilter, of routes and of a failover.
  - `algebra.clock.*` (22 procedures): calendar dates, recurrences, schedules with holidays, and the texts of an instant.
  - `algebra.cron.*`, `algebra.openingHours.*` and `algebra.availability.*` (7 procedures).
  - `statistics.*` (13 procedures): two modes, clusters, strata, linear histograms, the reliability of sets and the indices of a Saltelli design.
  - `quantity.*` (4 procedures): the product and the quotient of two units, and the factor between two units.
  - `coeval.query.*` (5 procedures): a query from and to Cypher.
  - `conventions.*` (3 procedures), `boundaries.*` (2), `generators.millsRatio` and `typeset.fonts.inspect.shapingBudget`.
- 473c168: More wraps have procedures for more entries of their libraries. No older procedure changes.
  
  - `geo.shapefile.*` (8 procedures): read the records of a `.shp` file and the attributes of a `.dbf` file from their bytes.
  - `files.archive.*` (4 procedures): list, read and write a ZIP archive in memory, and the CRC-32 of bytes.
  - `conventions.permissions.*` and `conventions.workspace.*` (8 procedures): the permissions that a caller workflow does not grant, and the folders with a report of their API.
  - `quantity.schema.*` (3 procedures): the JSON Schema of a unit, of an amount and of an amount with no limit.
  - `bench.*` (27 procedures): the entries `/bandwidth`, `/code-stamp`, `/compute`, `/fresh` and `/stamp-gate`. They load at their first call.
  - `sitePages.*` (40 procedures): the entries `/chrome`, `/config`, `/explorer`, `/offline`, `/react` and `/vite`. They load at their first call.
  - `sqlite.tableSpecs.*` (6 procedures): the checks, the text and the SQL of tables as data. They are not tools of the MCP server.
  - `sqlite.warning.isSqliteWarning`: the test of the experimental warning of `node:sqlite`. It is not a tool of the MCP server.
- @procedures/client@0.76.2
  - @procedures/compiler@0.76.2
  - @procedures/json@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/compiler@0.76.1
  - @procedures/json@0.76.1

## 0.76.0

### Patch Changes

- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- 7e29428: Four wraps have procedures for more entries of their libraries. No older procedure changes.
  
  - `algebra.clock.*` (7 procedures): civil time in an IANA time zone, daily windows and the next change of a window.
  - `packageId.lockfile.*` (7 procedures): read a `pnpm-lock.yaml`, find the packages that an importer reaches, and compare two lockfiles.
  - `geo.admin1.*`, `geo.fips.*` and `geo.projection.*` (7 procedures): states and provinces, FIPS 10-4 country codes, and the State Plane zones.
  - `market.plan.*` and `market.supplies.*` (21 procedures): a buy plan, an order in a budget, the supplies of a household and the cost of a food plan.
  
  Each package also exports the manifest of each new entry, for example `algebraClockManifest`.
- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/compiler@0.76.0
  - @procedures/json@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/compiler@0.75.1
  - @procedures/json@0.75.1

## 0.75.0

### Patch Changes

- a631fca: The exports generator keeps the name of a union that holds itself. TypeScript makes one flat union of `Expr | undefined` and of `Envelope | Expr`, so the name `Expr` was lost there. The generator then walked the type to its limit of 64 levels, and the function had no procedure or a schema with fewer members.
  
  - A named union that holds itself stays one member of a larger union, as a reference to its definition. Each other union gives the same schema as before.
  - An optional field that is only `undefined`, for example `weight?: undefined`, tells the members of a union apart. It holds no JSON value, so the schema leaves it out. Before, such a field gave the function no procedure.
  - The manifests of `@procedures/generators` and `@procedures/geo` are made again. A copy of the members of a recursive union is now a reference. The input and output of each procedure accept the same values.
  
  PATCH: before 1.0.0, a backward-compatible fix raises PATCH.
- a631fca: `geo.archivedAlerts` gives the archived public alerts of FEMA IPAWS whose area has a point, newest first, from the OpenFEMA dataset `IpawsArchivedAlerts`. The archive gets a message 24 hours after its sent time. The procedure is also a tool of the assistant bundle.
  
  The request and the check of the answer are data: the document `IPAWS_ARCHIVE_OPERATION`.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH.
- 05a2b6a: Each replacement of a text takes a function, so a value with `$&` or `$$` stays as it is. Before, the bundle of `@procedures/node` failed for a source in a folder with `$&` in its name.
  
  A PATCH, because this is a bug fix with no change of the API.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/compiler@0.75.0
  - @procedures/json@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/compiler@0.74.1
  - @procedures/json@0.74.1

## 0.74.0

### Patch Changes

- 3850c2e: Three wraps of outside APIs.
  
  - `llm.embed` gives one vector for each text, from the embeddings route of an OpenAI-shape API (the OpenAI API or `llama-server`). It sends the texts in batches. A module with another server sends no OpenAI key.
  - `geo.weatherAlerts` gives the active alerts of the US National Weather Service at a point.
  - `geo.earthquakes` gives the earthquakes around a point from the U.S. Geological Survey.
  - The two `geo` procedures are tools of the assistant bundle.
  - The new error code `NO_MODEL` of `LlmError` tells that `llm.embed` has no model.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 333fc00: The exports generator merges equal schema definitions into one. A generic type gave one definition for each use, for example `Err_E` and `Err_E_2` to `Err_E_9` in `@procedures/optional` with the same schema. Each tool schema carries the definitions that it reaches, so each copy cost tokens of context.
  
  - Two definitions are equal when their schemas are equal after each reference points to its merged name. The merge repeats, so a definition that refers to two copies merges too. The first name by code unit stays.
  - Two recursive definitions of the same shape merge. A cycle of two or more definitions merges only when its members were merged before.
  - The manifests of seven wraps are made again. The manifest of `@procedures/optional` falls from 30 KB to 20 KB. The input and output of each procedure accept the same values as before. Only the names of the definitions change, and a name that stood for a copy is gone.
  
  PATCH: before 1.0.0, a backward-compatible change raises PATCH. No procedure changes its path, its input or its output.
- 68ee45f: New procedures with no effect: `geo.parseLatLon`, `geo.parseGeometry`, `geo.parseGeoJson` and `geo.lineReference`. A parse gives the `GeoError` of a refusal as a record. `geo.lineReference` answers many queries of one line. These procedures are not MCP tools of the assistant bundle.
- 47e0f47: The package uses version 0.8 of `polite-crawler`. The API is the same.
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [3850c2e]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
  - @procedures/compiler@0.74.0
  - @procedures/client@0.74.0
  - @procedures/json@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/compiler@0.73.0
  - @procedures/json@0.73.0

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
- Updated dependencies [aa09607]
- Updated dependencies [4321bb1]
- Updated dependencies [28cf8f0]
- Updated dependencies [245d962]
- Updated dependencies [a3ff20c]
- Updated dependencies [ee799cf]
- Updated dependencies [52ceba6]
  - @procedures/compiler@0.72.0
  - @procedures/client@0.72.0
  - @procedures/json@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/compiler@0.71.5
  - @procedures/json@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/compiler@0.71.4
  - @procedures/json@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/compiler@0.71.3
  - @procedures/json@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/compiler@0.71.2
  - @procedures/json@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/compiler@0.71.1
  - @procedures/json@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/compiler@0.71.0
  - @procedures/json@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/compiler@0.70.11
  - @procedures/json@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/compiler@0.70.10
  - @procedures/json@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/compiler@0.70.9
  - @procedures/json@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/compiler@0.70.8
  - @procedures/json@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/compiler@0.70.7
  - @procedures/json@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/compiler@0.70.6
  - @procedures/json@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/compiler@0.70.5
  - @procedures/json@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/compiler@0.70.4
  - @procedures/json@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/compiler@0.70.3
  - @procedures/json@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/compiler@0.70.2
  - @procedures/json@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/compiler@0.70.1
  - @procedures/json@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/compiler@0.70.0
  - @procedures/json@0.70.0

## 0.69.10

### Patch Changes

- 5e657d6: An automated dependency update changes the shipped files, so this PATCH ships them.
- @procedures/client@0.69.10
  - @procedures/compiler@0.69.10
  - @procedures/json@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/compiler@0.69.9
  - @procedures/json@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/compiler@0.69.8
  - @procedures/json@0.69.8

## 0.69.7

### Patch Changes

- 7fd7985: `parseIslandAreaCounts` and `islandAreaCountsUrl` read table 1 of the 2020 Census of each island area: American Samoa, Guam, the Northern Mariana Islands and the Virgin Islands. Each county of the zone-county file gets its people of April 1, 2020. The reader checks that the sum of the county rows equals the total of the area. The new source is `census.island-areas-2020`.
- @procedures/client@0.69.7
  - @procedures/compiler@0.69.7
  - @procedures/json@0.69.7

## 0.69.6

### Patch Changes

- a189288: `geo.geocode` and `geo.route` send their requests at the pace of the host, through `polite-crawler/api`, as the other procedures that use the network do. The pace keeps one request in progress for each host and a rest of at least one second, the rule of the Nominatim policy. After a 429, 502, 503 or 504, the procedure sends the request again. `geo.route` has the new optional input `userAgent`. The new pure functions `nominatimSearchUrl`, `nominatimFirst`, `osrmRouteUrl` and `osrmRouteResult` build the two requests and read the answers. A fetch with only `json()` still works for the two procedures. The functions `geocode` and `drivingRoute` do not change: they send at once, with no pace.
- @procedures/client@0.69.6
  - @procedures/compiler@0.69.6

## 0.69.5

### Patch Changes

- 7df2c35: Add `geo.places`: the places of a kind or a brand within a radius of a point, nearest first, from OpenStreetMap through the Overpass API. Each place has its name, brand, kind, point, distance, address, opening hours text, phone, website and tags. The pure functions `placesBox` and `osmPlaces` build the box of the search and read the answer.
- 0843c01: Two new procedures on OSRM, at the pace of the host (`polite-crawler/api`):
  
  - `geo.table` gives the drive time in seconds and the distance in metres between each pair of points, in one request to the table service. A pair with no route gives `null`. The output also gives the point on the road of each input point.
  - `geo.trip` gives the order of the points that makes the shortest drive from the first point, with the legs and the totals: a round trip, or a trip to a fixed end. It refuses the ends that OSRM does not support before the request.
  - The pure functions `osrmTableExchange`, `osrmTripExchange`, `osrmTable`, `osrmTrip` and `osrmAnswer` make the requests and read the answers with no network. An error of OSRM (HTTP 400 with a code, for example `NoTrips`) gives its code and its message.
- @procedures/client@0.69.5
  - @procedures/compiler@0.69.5

## 0.69.4

### Patch Changes

- 40af235: `parseStreetAddress` reads a house number with a hyphen, for example `79-01` (the form of Queens, New York). Before, such a line gave `undefined`. The new option `numberWords` reads a number word from `zero` to `twenty` as the house number: "One Main Plaza" gives `1`. The option is off by default, because a street name can start with a number word.
- @procedures/client@0.69.4
  - @procedures/compiler@0.69.4

## 0.69.3

### Patch Changes

- 2db33f1: A request of a map data procedure that the host policy refuses takes no turn of the pace. Before, the refusal waited for the rest of the host, and the next request to the host waited for the refusal.
  
  - `geoSend` examines the method and the host policy before the pace. It starts the new optional member `check` of the fetch.
  - The fetch of `createHostFetch()` has `check`. It examines a URL with the host policy and sends nothing. The new type is `HostFetchCheck`.
  - `createGeoPace(clock)` makes a pace on a clock. The default is the real clock. `geoPace()` uses it.
- @procedures/client@0.69.3
  - @procedures/compiler@0.69.3

## 0.69.2

### Patch Changes

- 75b5834: The test of the exemptions of `@procedures/geo` no longer pins the list of the names. Each function of `@mark1russell7/geo` with an output that is not JSON has an entry with its reason, and the procedures that give its JSON form. `simplifyRegionsSteps` of `@mark1russell7/geo` 0.5.18 and later gives a Generator, so it stays an exemption. `geo.simplifyRegions` gives the same result as JSON.
  
  The test of the host policy of `@procedures/bundle-assistant` sends `geo.ogcFeatures` and `geo.arcgisFeatures` to different hosts. The pace of `geo` waits approximately 4 seconds between two requests to one host, also after a refusal. With one host, the test was near its time limit of 5 seconds.
- f1816df: The people of each US county and of each public forecast zone of the NWS, from public-domain files: the county and town totals of the Census Population Estimates, the zone-county file of the NWS and the Connecticut county crosswalk. The people of each county and zone by its UGC code, the key of the NWS alerts. Each row names its sources.
- @procedures/client@0.69.2
  - @procedures/compiler@0.69.2

## 0.69.1

### Patch Changes

- 2003049: The new procedure `geo.ogcFeatures` gives the items of an OGC API Features collection in a box as GeoJSON. It asks for the first page, then it follows the `next` link of each page. The query can have a CQL2 filter, other query parameters, a time and the properties. A `next` link to another origin is an error. The pure parts are exported: `ogcItemsUrl`, `ogcExchange`, `ogcPage` and `isOgcItemsUrl`. They work in a browser, and the fetch stays with the caller.
  
  `geo.ogcFeatures` is in `@procedures/bundle-assistant`, but it is not an MCP tool. It reads a collection of any host, so a tool call can carry data out in the URL.
- @procedures/client@0.69.1
  - @procedures/compiler@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/compiler@0.69.0

## 0.68.19

### Patch Changes

- 8306cd2: `@procedures/geo` has two new exports for the Census Geocoder:
  
  - `censusMatchesInZip(matches, zip)` keeps only the matches whose matched address has the ZIP code of the input. The geocoder can match a similar street name in another town, far from the input address.
  - `CENSUS_BENCHMARK_2020` is the benchmark of the address ranges of the 2020 Census. The current ranges do not hold some addresses that it holds.
  
  The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. No export changes.
- 1cb0c3d: `imageSamplesExchange` has the new option `method`. The default is `GET`, as before. With `POST`, the points go in a form body, and the URL has no points.
  
  - Some image servers refuse a URL of more than approximately 2,048 characters. With a POST, one request to such a server holds more points, so the caller sends fewer requests to the host.
  - The POST only reads. Give `readOnlyPost: true` to `geoSend`.
  
  The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new option is optional, and no export changes.
- @procedures/client@0.68.19
  - @procedures/compiler@0.68.19

## 0.68.18

### Patch Changes

- f0952a2: `geo.solarAtPoint` gives the monthly solar irradiation at a point from PVGIS, the Photovoltaic Geographical Information System of the European Commission.
  
  - The pure functions `solarExchange` and `solarRadiation` make the GET of the tool `MRcalc` and read its answer.
  - The output has the rows of each month of each year, the 12 monthly means and the yearly total, in kWh/m².
  - The defaults are version 5.2 of the API and the database `PVGIS-NSRDB`. The export `PVGIS_ATTRIBUTION` gives the citation (CC BY 4.0).
  - `geo.solarAtPoint` is a tool of `@procedures/bundle-assistant`. It reads one public service.
  - The version is a PATCH: before 1.0.0, a new feature raises the PATCH number.
- @procedures/client@0.68.18
  - @procedures/compiler@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/compiler@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/compiler@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/compiler@0.68.15

## 0.68.14

### Patch Changes

- a842986: `geo.addressPoint` gives the point of a street address of the United States from the Census Geocoder, with the pure functions `censusAddressExchange` and `censusMatches`. The point is on the address range of the street line, near the road, not in the lot. The procedure is not an MCP tool of `@procedures/bundle-assistant`.
- @procedures/client@0.68.14
  - @procedures/compiler@0.68.14

## 0.68.13

### Patch Changes

- 3974b4a: An automated dependency update changes the shipped files, so this PATCH ships them.
- @procedures/client@0.68.13
  - @procedures/compiler@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/compiler@0.68.12

## 0.68.11

### Patch Changes

- 40ebe03: `geoSend` reads the bytes of a body. A request with `read: "bytes"` in its exchange gets `bytes` in its reply, for example the bytes of an image.
  
  - `fetchLikeOf` gives `arrayBuffer()` when the response of the fetch has it. Before this change, a request that read bytes failed with "The fetch function gives no arrayBuffer".
  - `GeoFetchResponse` has the optional member `arrayBuffer()`. The global `fetch` has it. `createHostFetch()` of `@procedures/http` does not have it.
  
  PATCH: before 1.0.0, a backward-compatible fix raises PATCH. The new member is optional.
- @procedures/client@0.68.11
  - @procedures/compiler@0.68.11

## 0.68.10

### Patch Changes

- a47f3df: A POST that only reads, for a service that takes its query only in the body of a POST.
  
  - `createHostFetch()` of `@procedures/http` takes the new option `readOnlyPost`: the hosts that take a POST with a body. The default is no host, so the default fetch sends no POST. An entry is one host name or IP address, with a port or without one. It has no wildcard and no range. A POST follows no redirect.
  - The new procedure `geo.soilAtPoint` of `@procedures/geo` gives the soil at a point, from USDA Soil Data Access (SSURGO). Its POST goes only to the endpoint of that service. The transport of `@procedures/geo` sends a POST only for a request that tells that it only reads.
  - `geo.soilAtPoint` is a tool of `@procedures/bundle-assistant`. The `fetch` of `geo` in `mcpHostModules` takes a POST only for the host `sdmdataaccess.sc.egov.usda.gov`.
- 5d86e15: An automated dependency update changes the shipped files, so this PATCH ships them.
- @procedures/client@0.68.10
  - @procedures/compiler@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/compiler@0.68.9

## 0.68.8

### Patch Changes

- 94fb4ce: `locateAddress` takes an optional `area`: the town and the postal code of the address. Two towns in one search box can have the same street and number. The function then keeps the elements whose `addr:postcode` or `addr:city` agree with the area. With no area, the result does not change.
- @procedures/client@0.68.8
  - @procedures/compiler@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/compiler@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/compiler@0.68.6

## 0.68.5

### Patch Changes

- 22d7850: `geo.arcgisFeatures` and `arcgisExchange` take two new options. `returnGeometry: false` asks the layer for features with no geometry, a smaller answer when only the fields count. `maxAllowableOffset` asks the layer to simplify each geometry, with the largest distance in degrees between a geometry and its simplified form. The defaults keep the old queries.
- @procedures/client@0.68.5
  - @procedures/compiler@0.68.5

## 0.68.4

### Patch Changes

- 2a91074: `@procedures/geo` gives the approximate point of a US ZIP code, with no request that names the ZIP code. `zctaGazetteerUrl` gives the URL of the national ZCTA file of the Census Gazetteer for a year, from 2012. The caller downloads and unzips the whole file one time. The pure function `parseZctaGazetteer` reads its text into records with the ZCTA, the internal point and the land area. It refuses a text without the columns `GEOID`, `ALAND`, `INTPTLAT` and `INTPTLONG`. `zctaIndex` makes a map of the records, and `zipCenter` gives the point of a ZIP code from the map. `zip5` gives the 5 digits of `12345` and `12345-6789`. `ZCTA_GAZETTEER_ATTRIBUTION` and `FIRST_ZCTA_GAZETTEER_YEAR` are also new.
- @procedures/client@0.68.4
  - @procedures/compiler@0.68.4

## 0.68.3

### Patch Changes

- 70cb9d4: `@procedures/geo` reads the values of an ArcGIS image service at points (`getSamples`), for example the USGS 3DEP elevation. The pure function `imageSamplesExchange` builds the request, and `imageSamples` reads the answer. `ELEVATION_URL` and `ELEVATION_ATTRIBUTION` give the 3DEP service and its citation.
- e7afb10: `@procedures/geo` finds the point of a street address in the features of `geo.osmFeatures`, with no request to a geocoder. The pure function `locateAddress` gives the point of an element with the number. Else it interpolates the number along the street line, and gives the error of the method on the known numbers (each element removed in turn). `normalizeStreet` and `STREET_WORDS` compare the street names of the United States. `parseStreetAddress`, `houseNumbers` and `townBox` are also new. The lines come from `joinLines` and `lineReference` of `@mark1russell7/geo` 0.5.5, and the fit from `leastSquares` of `@mark1russell7/rigor-statistics`. The new generated procedures `geo.joinLines`, `geo.nearestOnLine` and `geo.pointAlongLine` call the new functions of `@mark1russell7/geo` 0.5.5.
- 1e4e921: `drivingRoute` and the procedure `geo.route` take a new option `line`: `"full"` or `"simplified"`. With it, the result also has `line`, the points of the route from the start to the destination (the GeoJSON line of OSRM). Use it, for example, to find the bridges on a route. Without the option, the request and the result do not change.
- f2f04e6: `@procedures/geo` reads the soil at a point from the USDA NRCS Soil Data Access service (SSURGO). The pure functions `soilQuery`, `soilExchange` and `soilComponents` give the request and read the answer. Each major component of the map unit gets its septic field rating (`ENG - Septic Tank Absorption Fields`). It also gets its low, representative and high slope, its drainage class and its hydric rating. Send the exchange with `send` of `polite-crawler/api`. The service takes only a POST, so a procedure `geo.soilAtPoint` waits for POST requests in the fetch of the module.
- 276413d: An automated dependency update changes the shipped files, so this PATCH ships them.
- @procedures/client@0.68.3
  - @procedures/compiler@0.68.3

## 0.68.2

### Patch Changes

- ecdebdf: `geo.osmFeatures` and `geo.arcgisFeatures` send a request again after a 429, 502, 503 or 504, when the pace ends the park of the host. They send a request at most 3 times. `geoSend` has the new option `attempts`, and the package exports `TRANSIENT_STATUSES` and `DEFAULT_ATTEMPTS`.
- @procedures/client@0.68.2
  - @procedures/compiler@0.68.2

## 0.68.1

### Patch Changes

- a3998f8: Two new procedures give the map data of a box as GeoJSON. `geo.osmFeatures` gives the features of OpenStreetMap that a list of tag selectors selects, through the Overpass API. `geo.arcgisFeatures` gives the features of an ArcGIS layer, page by page. Both send their requests through `polite-crawler/api`: one request in progress for each host, a rest between two requests, and a stop after a refusal. The pure parts are exported: `overpassQuery`, `osmFeatures`, `arcgisExchange`, `arcgisPage` and `isOsmArea`. The option `fetch` of `createGeoModule()` now has the type `GeoFetch`. Each `FetchJson` is a `GeoFetch`, so each host keeps its code. The new option `pace` shares the pace of other API clients. A refusal of the host policy keeps its code `FORBIDDEN` and its reason.
  
  The two procedures are in `@procedures/bundle-assistant`, but they are not MCP tools. `geo.arcgisFeatures` reads a layer of any host, so a tool call can carry data out in the URL. `geo.osmFeatures` can give megabytes of features for one box.
- @procedures/client@0.68.1
  - @procedures/compiler@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/compiler@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/compiler@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/compiler@0.66.0

## 0.65.0

### Patch Changes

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
- Updated dependencies [420ebdc]
- Updated dependencies [f1c599f]
  - @procedures/compiler@0.65.0
  - @procedures/client@0.65.0

## 0.64.0

### Patch Changes

- 68366eb: `@procedures/geo` has the wrap of kind 1 of its home: 42 of 48 functions of `@mark1russell7/geo` are procedures, made from the types of the home.
  
  - The generated procedures are in the namespace `geo`, next to the hand-written `geo.geocode`, `geo.route`, `geo.distance` and `geo.geohash`. `geoModule` and `createGeoModule()` have both parts.
  - The new exports `geoManifest` and `geoHomeProcedures` give the manifest and the generated procedures.
  - The overlay exempts the function `geohash`, because the hand-written procedure `geo.geohash` has this name. The other 5 functions give a `GeoError` instance or a function.
  - `geo.distance` is deprecated. `geo.distanceKm` with `radiusKm: 6371` gives the same value. A later MINOR of the client group removes `geo.distance`.
  - The range of `@mark1russell7/geo` goes from `^0.3.1` to `^0.5.3`. The MINOR steps of 0.4.0 and 0.5.0 only add values to `GeoErrorCode`, and this package does not read that type.
  - `@procedures/bundle-assistant` gives `geo.distanceKm` as a new tool, the replacement of `geo.distance`. Its `mcpExclude` keeps the other generated procedures out of the tools, from `geoManifest`. Each tool costs approximately 386 tokens in the tool list of a session.
  - The wrap is pure. The new program `point-at-the-median-distance` of `wraps.programs.json` uses geo and statistics.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new procedures and exports add to the API, and each old procedure keeps its behavior.
- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/compiler@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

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

- 89f52d5: The procedures `geo.distance` and `geo.geohash` use `@mark1russell7/geo`, the home of the plain functions of geography. Their outputs do not change.
  
  - `geo.distance` gives `distanceKm(from, to, EARTH_RADIUS_KM)` of `@mark1russell7/geo`. The formula, the radius of 6371 km and the rounding are the same, so each value is the same.
  - `geo.geohash` gives `geohash` and `decodeGeohash` of `@mark1russell7/geo`. Its input schema accepts only points on the map, so each output is the same.
  - The plain functions `greatCircleKm`, `geohash` and `decodeGeohash`, the type `GeohashCell` and the geohash constants of this package are deprecated. Use the exports of `@mark1russell7/geo`.
  - The deprecated functions keep their old checks. `geohash` throws a `RangeError` for a longitude out of -180 to 180. `decodeGeohash` reads the KELVIN SIGN (U+212A) as a `k`.
  - The functions of `@mark1russell7/geo` are different. `geohash` puts a longitude out of -180 to 180 into that range. `decodeGeohash` refuses each character that is not ASCII. `distanceKm` throws a `RangeError` for a latitude off the map or a value that is not finite.
  - The deprecated exports go at the next MINOR of the client group. That change is the break.
  
  To prepare, import `distanceKm`, `geohash`, `decodeGeohash` and `GeohashCell` from `@mark1russell7/geo`. For the old radius, give `EARTH_RADIUS_KM` of this package as the third argument of `distanceKm`.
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

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1

## 0.55.0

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

### Patch Changes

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

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0

## 0.44.0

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

- 21dc858: Fixes for the security findings of the second code audit (roadmap O55).
  
  PATCH: bug fixes and additive options. Each fix refuses only an input that the documentation does not give. A caller that uses the documented behavior sees no change. A request to a loopback, private or link-local host still works, with a deprecation notice. Version 0.29.0 refuses it.
  
  - `procedure.delete` and `procedure.define` of `@procedures/client` obey the expose rule of the host, as `procedure.get` does (R17). `procedure.delete` does not find a hidden procedure, and `procedure.define` refuses to replace one with `NOT_EXPOSED`. A new procedure at a free path stays possible, as before. Before, a caller could remove or replace a hidden procedure that the host defined.
  - The task store of `@procedures/mcp-server` keeps a task without a session (stdio, an SDK transport) apart from the HTTP sessions, both ways. Before, each HTTP session could list, read and cancel such a task.
  - `restic.run` of `@procedures/restic` refuses each input that lets the caller choose a program for restic to start: `--from-password-command`, `--password-command2`, an extended option that sets `sftp.command`, `sftp.args`, `rclone.program` or `rclone.args` (each spelling), an sftp or rclone repository whose host or remote starts with `-`, and a positional argument that starts with `-` after a last flag without a value. Before, only `--password-command` was refused.
  - `@procedures/http` exports `createHostFetch(options)`: a `fetch` for GET requests through the host policy, with the options of `createHttpModule()`. It also exports `httpSettings(options)`. The deprecated option `warnOnRefusal` keeps a refused host working: the process gets one `DeprecationWarning`, and the request goes through the global `fetch`.
  - `weather.forecast` of `@procedures/weather` sends its request through `createHostFetch()` with `warnOnRefusal`. A `baseUrl` on a loopback, private or link-local address still works, with the warning `PROCEDURES_WEATHER_PRIVATE_HOST`. `createWeatherModule({ fetch })` gives another `fetch`, for a server of the host on such an address.
  - `@procedures/geo` and `@procedures/ics` add `createGeoModule({ fetch })` and `createIcsModule({ fetch })`. Their default stays the global `fetch`, because their roots run in a browser. A refusal of the host policy keeps its code and its reason. The refusal of `ics.fetch` does not name the feed address.
  - `@procedures/bundle-assistant` exports `mcpHostModules`: the modules of `geo` and `ics` with `createHostFetch()` and `warnOnRefusal`. A refused host gets the warning `PROCEDURES_GEO_PRIVATE_HOST` or `PROCEDURES_ICS_PRIVATE_HOST`. The bundle keeps the default modules, so `mark` and the site load it next to `geo` and `ics` as before.
  - The dev-tools server of `@procedures/mcp-dev-tools` gives the `mcpHostModules` of each bundle to `createRegistry()` before the bundles. In one call, the first module of a name counts. Thus `geo.geocode`, `geo.route`, `weather.forecast` and `ics.fetch` of the dev-tools server go through the default host policy.
  
  A host that sends `weather.forecast`, or the bundle's `geo` tools, to a server on a private address can remove the warning now. It gives a `fetch` that allows the server: `createWeatherModule({ fetch: createHostFetch({ allow: ["10.0.0.5:8080"] }) })`. This `fetch` refuses each other private host now, as 0.29.0 does by default.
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

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0

## 0.25.0

### Patch Changes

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

- 715ce03: Two additions for maps and forecasts.
  
  - `@procedures/weather`: new `weatherCodeGroup(code)` gives the group of a WMO weather code, for example `clear`, `fog`, `rain-showers` or `thunderstorm`. It gives `undefined` for a code that Open-Meteo does not use.
  - `@procedures/geo`: new Node entry `@procedures/geo/tiles` with `cachedTile`, `isTile`, `tileUrl` and `OSM_TILES`. `cachedTile` gets a map tile one time with a real `User-Agent`, keeps it in a folder, and gives the kept file after that. The root of the package stays safe for a browser.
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

### Minor Changes

- 01dce14: The Web Mercator helpers of the slippy maps: `project(lat, lon, zoom)` gives the pixel of a point, `fitZoom(points, width, height)` the zoom that fits the points into a box, and `tilesFor(topLeft, width, height, zoom)` the tiles of a view. They are pure, so a browser bundle can use them.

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

### Minor Changes

- 0f1d06e: New functions without the network: `greatCircleKm(a, b)` gives the great-circle distance in kilometres, and `geohash(point, precision)` gives the geohash of a point. `decodeGeohash(hash)` gives the edges and the center of the cell of a geohash.
  
  - `greatCircleKm` uses the haversine formula on a sphere of 6371 km (`EARTH_RADIUS_KM`). It does not round the result.
  - `geohash` gives 1 to 12 characters. The default is 7. A coordinate on the middle of a range goes to the upper half.
  - The pure procedures `geo.distance` and `geo.geohash` give the same values.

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

- 2a754ee: The functions `geocode`, `drivingRoute` and `getJson` of `@procedures/geo` and `sendNotification` of `@procedures/notify` take an optional `fetch`. A host can give its own fetch, for example a fetch with a cache, a recorder or a test double. The default is the global `fetch`. The types `FetchJson` and `FetchPost` give the part of `fetch` that each package uses.
  
  When a request fails, the error keeps the error of `fetch` as its `cause`, so the caller can read the code of the failure (for example `ECONNREFUSED`).
- 5e2ba76: New package: `geo.geocode` finds the coordinates of an address (Nominatim), and `geo.route` gives the time and the distance of a drive (OSRM).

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
