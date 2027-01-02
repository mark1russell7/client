# @procedures/compiler

[![npm](https://img.shields.io/npm/v/@procedures/compiler?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/compiler)

```sh
npm install @procedures/compiler
```

The compiler of procedure programs. A program is a procedure as data: a JSON tree of calls, names and references ([PROGRAM-FORMAT.md](../documentation/PROGRAM-FORMAT.md)).

- `checkProgram()` examines the whole program before the first procedure starts. It finds each problem and the effects of the program.
- `compileProgram()` writes the checked program as a plain `async (ctx, input) => output` function.
- `diagramProgram()` draws the program as a Mermaid flowchart.
- `explainProgram()` tells the effects of the program and the answer of the capability for each call.
- `toOpenRpc()` and `toTypeScriptSdk()` write an OpenRPC document and a typed TypeScript SDK from a manifest.
- The procedures `program.check`, `program.compile`, `program.diagram`, `program.explain`, `sdk.openrpc` and `sdk.typescript` give the same functions to the clients of a host.

The package works in a browser. It reads the facts of the procedures from a manifest (`procedure.manifest`) or from a registry.

## Why a check before the run

The interpreter of `@procedures/client` finds a problem only when it arrives at the problem. Example: step 1 writes a file, step 2 writes a commit, and step 3 calls a procedure that the capability refuses. The refusal comes after two writes.

`checkProgram()` finds the refusal of step 3 before step 1 starts. When the result has an error, the host does not start the program.

## What the check finds

| Code | Severity | The problem |
|---|---|---|
| `unknown-name` | error | A `$ref` reads a name that no scope has. |
| `use-before-definition` | error | A `$ref` reads the `$name` of a later step of the chain, or a call starts before the step that defines its procedure. |
| `unknown-procedure` | error | No procedure has the path, or the host does not expose it in its manifest. |
| `no-handler` | error | The registry has the procedure, but the procedure has no handler. |
| `not-exposed` | error | The registry has the procedure, but the expose rule of the host refuses it. |
| `capability-refused` | error | The capability refuses the call: its effects, or a destructive procedure. |
| `effects-unknown` | error with a capability that limits effects, else info | The compiler cannot see what a call runs (`dag.traverse`, a defined body that the manifest does not show). The check fails closed. |
| `input-schema` | error | A literal part of an input does not agree with the JSON Schema of the procedure. |
| `invalid-control-flow` | error | The input of `client.chain`, `client.map` or another control-flow procedure does not agree with its schema. |
| `fn-not-call` | error | The `fn` of `client.map` or `client.reduce` is not one call. |
| `depth-limit`, `data-depth`, `cyclic-input` | error | The program goes past a limit: see the list below. |
| `invalid-path`, `root-not-call` | error | A `$proc` path is not valid, or the program is not a call. |
| `never-trap` | warning | A `$never` call is data in a place where a call usually starts: a chain step, a condition, a `fn`, a list that is not a chain. |
| `unscoped-ref` | warning | A `$ref` is outside each scope, so it is data. |
| `name-not-bound`, `duplicate-name` | warning | A `$name` that no `$ref` can read, or two steps with one name. |
| `input-replaced` | warning | Control flow adds `cwd` to an input that is not an object, so the input is lost. |
| `implicit-chain`, `deferred-call` | info | An array of calls operates as one chain, or a call waits for its runner. |

Each diagnostic has a JSON pointer (RFC 6901) to its part of the program. A refusal also has its `reason`.

The check has the limits of the interpreter:

- The calls of one input nest 10 levels deep at most.
- Control flow nests 64 calls deep at most. Give `maxDepth` when the host has another limit.
- Plain data nests 1000 levels deep at most, and the whole program 1200 levels.

A message about a name shows the nearest 10 names and the count of the others.

The static kit of the kernel [coeval](https://github.com/mark1russell7/coeval) finds the problems of the names (`unknown-name`, `use-before-definition`). The client changes the program into a run document (`desugarProgram()`), and `check()` of `@mark1russell7/coeval` examines it. The kinds of the control-flow procedures tell the names that they bind. Thus the check and the run of a program read the names with the same rules. `nameDiagnostics()` gives these diagnostics alone.

## Effects

The check gives the effects of the whole program, from the bottom up:

- `effects` is the upper bound. It has the reads and the writes of each call that can start. A call that does not declare its effects makes the list unknown: the list is absent.
- `mustEffects` is the lower bound: the effects of each run in which no call fails. Two branches give the intersection of their effects. A later operand of `client.and` gives nothing.

`effects` has the form of the `effects` of a manifest entry, so a host can give it to `capabilityRefusal()`.

## Use the check

```typescript
import type { ProcedureManifest } from "@procedures/client";
import { checkProgram } from "@procedures/compiler";

// A host: the registry gives the procedures and the bodies of the defined procedures
const result = checkProgram(program, {
  registry,
  expose: policy.expose,
  capability: { effects: { writes: [] } },
});
if (!result.ok) {
  for (const diagnostic of result.diagnostics) console.log(diagnostic.pointer, diagnostic.message);
}

// A browser: only the manifest of the host
const manifest = await client.exec<ProcedureManifest>(["procedure", "manifest"], {});
const checked = checkProgram(program, { manifest });
```

The `expose` rule applies to a registry, to a manifest and to facts.

Give `mode: "body"` for the body of a procedure that `procedure.define` makes. Then the scope has the name `input`.

## Check each program of a host

`programCheckInterceptor()` checks the program of each call to a data-driven procedure before the procedure starts. When the check finds an error, the host refuses the call, and no step starts. The MCP server of `@procedures/mcp-dev-tools` uses it.

```typescript
import { programCheckInterceptor } from "@procedures/compiler";

const server = new ProcedureServer({
  registry,
  expose,
  interceptors: [programCheckInterceptor({ registry, expose })],
});
```

- The error has the code of the interpreter for the same problem: `NOT_EXPOSED`, `NOT_FOUND`, `NO_HANDLER`, `FORBIDDEN` with its reason, or `VALIDATION_ERROR`.
- The check is conservative. It refuses a call in a branch that does not run, and a refused call inside `client.tryCatch`.
- The interceptor keeps the facts of the registry until a procedure of the registry changes. It compares the procedures before each check, and it adds no listener.
- `maxDepth` is the limit of nested calls of the host. The default is 64, as in the client.
- `refuses` selects the diagnostics that refuse a program. The default refuses each error.

## Use the compiler

```typescript
import { compileProgram } from "@procedures/compiler";

const compiled = await compileProgram(program, { registry, language: "ts" });

// The closure code: a host runs it in a procedure handler. It uses no eval.
const output = await compiled.run(ctx, input);

// The source text: an ES module whose default export is the function
await writeFile("program.ts", compiled.code);
```

The compiled function makes each call through `ctx.client.call`, in the order of the interpreter. Each call keeps its validation, admission, deadline and interceptors. The function does the work of the control-flow procedures in line: it does not start `client.chain` or `client.map`.

A call whose procedure takes its input raw (`client.eval`, `dag.traverse`, `procedure.define`) is a dynamic node. The function gives such a procedure the raw input and the scope, and the interpreter of the client operates it.

A handler must not change its input. The interpreter gives a handler the object of the program itself, so a change stays for the next run. The compiled function gives each call a new copy of a literal.

The compiled function differs from the interpreter in its signals:

- It opens no span for a step. The span of each call is there, because the client makes it.
- It gives no `onRef` event for the parts that it does in line.

After an abort of the run, the compiled function has the outcome of the interpreter: `client.tryCatch` and `client.parallel` can resolve.

`client.exec(program, input)` puts the fields of `input` over the input of the root call. That changes the program, so the compiled function gives such an input to the interpreter.

`fold: true` computes the pure core procedures with literal inputs at compile time. Only a core procedure of `@procedures/client` with `reads: []` and `writes: []` folds. A folded call does not start, so an interceptor does not see it.

The result has `code` (the module), `body` (the function body for a host that evaluates code), `sourceMap` (the lines of the code and their pointers), `registryHash` (the hash of the manifest) and the result of the check. Give `registryHash` to the host with the code: a different hash means different procedures.

## Draw a program

```typescript
import { diagramProgram } from "@procedures/compiler";

const { mermaid, diagnostics } = diagramProgram(program, { registry });
```

The flowchart comes from the IR, so it shows the order of the interpreter. A solid arrow is the order of the steps. A dotted arrow carries data.

| Part of the program | Part of the flowchart |
|---|---|
| A call | A box with the key of the procedure. A call in an input comes before its call. |
| `client.chain` | A subgraph with the steps in order |
| `client.parallel` | A fork node, an arrow to each task, and a join node |
| `client.conditional` | The condition, then a decision node with a `then` arrow and an `else` arrow |
| `client.tryCatch` | A `try` subgraph, and an `error` arrow from the subgraph to the catch part |
| `client.map`, `client.reduce` | A loop node: an `each item` arrow to `fn`, an arrow back, and a `done` arrow |
| `client.and`, `client.or` | The operands in order, and a stop arrow from each operand to the join node |
| `$ref` | A dotted arrow from the part that binds the name to the part that reads it |
| A dynamic call | A box with double sides and the reason. A `runs` subgraph shows its program, when the compiler can see it. |
| A deferred call, a `$never` call | A box with a dashed border: the call is data |

- The class `error` marks the nearest node or subgraph at or above an error of the check. A `$ref` to an unknown name gets its own node.
- `mermaidText()` keeps letters, digits, spaces and some punctuation. It writes each other character as an entity code, for example `#34;` for a quote.
- Thus no text of a program can break the syntax of the flowchart. Quotes, brackets, `<`, line breaks and Unicode line separators are safe.
- `toMermaid(ir)` draws an IR that you have already. The golden flowcharts are in `test/golden/*.mmd`.

## Explain a program

```typescript
import { explainProgram } from "@procedures/compiler";

const explanation = explainProgram(program, { registry, capability: { effects: { writes: [] } } });
console.log(explanation.summary);
// The program has 5 calls of 4 procedures. The program can read store and can change store. ...
```

`explainProgram()` uses `checkProgram()` and `explainInvocation()` of `@procedures/client`. The result has these parts:

- `effects` and `mustEffects`: the effects of the check.
- `calls`: each call in the order of the tree, with its key, path, pointer and kind (`call`, `control` or `dynamic`).
- For each call: the declared `effects`, `known`, `exposed`, and `permitted`, `reason` and `message` under the capability.
- `diagnostics`: the problems of the check.
- `summary`: the same information in short sentences. An application can show it to a user before the program starts.

## OpenRPC and a typed SDK

```typescript
import type { ProcedureManifest } from "@procedures/client";
import { toOpenRpc, toTypeScriptSdk } from "@procedures/compiler";

const manifest = await client.exec<ProcedureManifest>(["procedure", "manifest"], {});
const document = toOpenRpc(manifest);
const source = toTypeScriptSdk(manifest);
```

`toOpenRpc()` gives an OpenRPC 1.3 document with one method for each procedure:

- The name of the method is the key of the procedure. `x-path` is the path.
- The one parameter `input` has the input schema. The result `output` has the output schema.
- `x-effects` has the declared effects. `x-data-driven` marks a procedure that operates its input as a program.
- `x-unbounded-stream` marks a procedure whose stream can run without an end.
- The keys have a fixed order, and the methods are in the order of their names. Thus one manifest always gives the same text.

`toTypeScriptSdk()` gives the source of a TypeScript module without imports:

- An input type and an output type for each procedure, from the JSON Schemas.
- One named type for each definition of a schema, for example `FilesReadInput_Range`.
- Two paths with one type name get a hash of their own path as the suffix.
- A deprecated procedure has the tag `@deprecated`.
- The interface `Sdk`, with a method for each procedure at `sdk.<namespace>.<name>`.
- The function `createSdk(client)`. Each method sends its path and its input to `client.call(path, input)`.
- With `streams: true`, the method of a stream with no end gives an `AsyncIterable`. It calls the optional `client.stream(path, input)`. Without the option, the method gives the promise of `client.call()`, and its comment has a warning.

`sdk.openrpc` and `sdk.typescript` give `NOT_FOUND` for a namespace with no procedure.

```typescript
import { createSdk } from "./sdk.js";

// In a procedure handler: ctx.client calls the procedures of the host
const sdk = createSdk(ctx.client);
const value = await sdk.client.identity({ value: 1 });

// With a Client
const remote = createSdk({ call: (path, input) => client.exec(path, input) });
```

The converter of the schemas knows a part of JSON Schema:

- An object with its `required` list. A property name that is not an identifier gets quotes.
- An array, a string, a number, an integer, a boolean and `null`.
- `enum`, `const`, `anyOf` and `oneOf` as unions, and `allOf` as an intersection.
- A tuple with its rest. An item after the first `minItems` items can be absent.
- `additionalProperties` and `patternProperties` as an index signature.
- A `$ref` to a definition of the same schema.
- Each other schema gives `unknown`.

A test writes the SDK of the core procedures to a temporary folder. It type-checks the SDK with the TypeScript and the strict options of this package.

## The procedures of a package from its types

The generator reads the declaration files of a package. It gives a procedure for each public function whose inputs and output are JSON. Nobody writes the wrapper, so the wrapper cannot drift from its package.

```typescript
import { generateExportsManifest } from "@procedures/compiler/generate";
import { exportsModule } from "@procedures/compiler";
import * as statistics from "@mark1russell7/rigor-statistics";

// At build time, in Node: the manifest is data
const manifest = generateExportsManifest({
  declarations: "node_modules/@mark1russell7/rigor-statistics/build/index.d.ts",
  package: "@mark1russell7/rigor-statistics",
  namespace: ["statistics"],
  overlay: { effects: { reads: [], writes: [] } },
});

// At run time, also in a browser: the procedures
const registry = createRegistry(exportsModule(manifest, statistics));
await client.exec(["statistics", "median"], { values: [3, 1, 2, 10] }); // 2.5
```

- The input is an object with one property for each parameter. The handler gives the properties to the function in the order of the parameters. A rest parameter is an array.
- The schemas come from the types. A named interface or type alias goes into `$defs` one time, so a recursive type is a reference to itself. A named union also goes into `$defs`. Its definition has no `undefined` member, as an input of a union with no name. For an output with an `undefined` member, the schema is the definition or `null`.
- A parameter of a union type with some members that are not JSON takes the members that are JSON. An example is the number of `number | Date`. The procedure then takes a part of the inputs of the function, so each input is correct. The description of the parameter names the other members. A definition and an output do not get this rule, because there the value can be a member that is not JSON. A union with no JSON member stays exempt.
- A schema has at most 64 levels. A deeper type, for example a type that grows at each level, fails closed: its function gets an exemption.
- The description comes from the first paragraph of the doc comment. The description of a parameter or a property comes from its own doc comment.
- An output of `undefined` or `void` is `null`, as in JSON. For a function that gives a promise, the output is the value of the promise.
- A call in process gives the output that a call over HTTP gives. An `undefined` item of an array becomes `null`, and a property with an `undefined` value is absent.
- A property can be absent when its value can be `undefined`. Examples are an optional property, a union with `undefined`, `unknown`, and a type parameter with no constraint.
- A type parameter is any JSON value, or the schema of its constraint. A type that a type parameter decides, for example `D[K][number]` or a conditional type, has the schema of its constraint. With no constraint, it fails closed.
- A generator or an `Iterable` at the top of an output is the list of its items, with the codec `iterated`. The list has at most 100,000 items, and a longer sequence is an error. A generator with a result at its end stays exempt.
- An `ArrayLike` is a list. A list of an input is an `ArrayLike`, and the JSON form of an array or a typed array in an output is a list.
- JSON has no `Infinity` and no `NaN`. An output that holds one fails the check of the output, so the overlay of a package can exempt such a function.
- A function that gives a function has one procedure for the two calls. The input has the parameters of the two functions, and the output is the result of the second call. The field `secondCall` of the procedure names the parameters of the second function. The second function must have no rest parameter and no parameter with the name of a parameter of the first function. Its result must not be a function. Else the function gets the reason `output-not-json`.
- An optional option whose type is not JSON does not stop the procedure. The input leaves the option out, and a call does not give it. An example is an optional callback with no result. The field `omitted` of the procedure names each such option, for example `options.onExpire`. An option that is necessary still stops it.
- The type `{}` is each JSON value but `null`, as in TypeScript. So `NonNullable<T>`, which is `T & {}`, is the schema of `T` without `null`.
- The description of a parameter has no hyphen of TSDoc: `@param name - text` gives `text`.
- The overlay is the data that the types cannot tell. It has the effects of the package and of single functions. It also names the functions with no procedure, each with its reason.
- The field `constructors` of the overlay names the factory of a type, when more than one function gives the type.
- The field `signature` of the overlay names one signature of a function with more than one, by its index from 0. The procedure takes the inputs of that signature. An index that the function does not have is an error of the generator.
- The field `errors` of the overlay names the parameters of the type `unknown` that take an error. The procedure then takes the error as data, with the codec `error`.
- The field `nonFinite` of the overlay gives each number of the manifest the codec `non-finite`.

Each other function gets an exemption with its reason and the part of the signature that decided:

| Reason | The cause | The plan |
|---|---|---|
| `function-parameter` | A sub-program cannot give the function: it has more than one signature, a type parameter, a rest parameter, only a promise, no value or a type that is not JSON. An optional function does not count. | No change. |
| `input-not-json` | An input is not JSON and has no codec: a `RegExp`, a `WeakMap`, an object with methods that no pure factory makes and no class of the package satisfies, a union with no JSON member, or a type that does not resolve. | A form for bytes. |
| `output-not-json` | The output is not JSON, for example an object with methods, a generator with a result at its end or a class instance inside an object. A function that gives a function that the procedure cannot call also gets this reason. | The handle of an instance inside an object. |
| `overload` | The function has more than one signature, and the overlay names none. | The field `signature` of the overlay, when one signature covers the other. |
| `overlay` | The overlay exempts the function. | No change. |
| `unresolved` | A re-export does not resolve, for example because its module is not installed. | Install the module. |

A type that does not resolve fails closed: it gives an exemption, not a schema that accepts each value. The generator reads the real path of the declaration file, as Node.js does, so a link of pnpm resolves the imports of the package. TypeScript 7 has no compiler API in JavaScript, so the entry `./generate` reads the API of TypeScript 5. Add `"typescript-api": "npm:typescript@^5.9.3"` to the `devDependencies` of the package that starts the generator.


### A function parameter is a sub-program

A function parameter, for example the statistic of a bootstrap, gets a sub-program. A sub-program is one call of a pure procedure, as data. It reads each parameter of the function as `{ "$ref": "<name>" }`:

```json
{
  "$proc": ["statistics", "bootstrap"],
  "input": {
    "data": [3, 1, 4, 1, 5],
    "statistic": { "$proc": ["statistics", "mean"], "input": { "values": { "$ref": "sample" } }, "$when": "$never" },
    "options": { "runs": 200, "seed": 7 }
  }
}
```

- In a program, `"$when": "$never"` keeps the call as data. A tool input of MCP or a direct call can omit `$when`.
- The schema of the position has the keyword `x-procedures-program`. It gives the names and the schemas of the parameters, and the schema of the result.
- The loader compiles the call into a function. The function gives its value at once, as the package needs it.
- A sub-program uses only operators. An operator is a pure procedure of an exports manifest. It gives no promise and takes no sub-program.
- The loader finds each operator in the registry of the caller, before the function of the package starts. It obeys the `expose` rule of the caller.
- The loader examines the input of each operator and the result of the function with their schemas.
- An array of calls is a chain, so a sub-program refuses it. Only the root call has a `$when`.
- A function that a sub-program cannot give stays exempt with the reason `function-parameter`. A function in an output gives the reason `output-not-json`.
- A sub-program gives JSON. So a function whose result is a function stays exempt with the reason `function-parameter`.
- A function whose result is a promise or a value, for example `boolean | Promise<boolean>`, gets a sub-program that gives the value at once. A function whose result is only a promise stays exempt.

Thus a sub-program changes nothing, and it gives the same value for the same input.

### A codec

Some values have no JSON type, but they have a JSON form. Their schema has the keyword `x-procedures-codec`, with the name of the codec:

| Codec | The type | The JSON form |
|---|---|---|
| `bigint` | `bigint` or a bigint literal | A decimal string, for example `"-42"`. It has no plus sign, no point and no leading zero. |
| `map` | `Map` or `ReadonlyMap` | A list of entries. Each entry is a list of a key and a value. |
| `set` | `Set` or `ReadonlySet` | A list of the values. |
| `iterable` | `Iterable`, only in an input | A list of the values, or a handle of an iterable class of the package. |
| `iterated` | A generator, an `Iterable` or an `Iterator`, only at the top of an output | A list of the items. The loader stops at `maxItems` of the schema with an error. |
| `error` | `Error` | A record of `name`, `message`, `code`, `errno`, `errcode` and `cause`. It has no stack and no other property of the error. A chain of causes has at most 16 errors. |
| `typed-array` | A typed array of numbers: `Int32Array`, `Float64Array` and the others, also bytes (`Uint8Array`) | A list of the numbers. The items of an integer type have the range of the type, so bytes are integers from 0 to 255. The keyword `x-procedures-typed-array` names the type, so the loader makes the same type from an input. |
| `non-finite` | `number`, only when the overlay sets `"nonFinite": true` | A finite number stays a number. `Infinity`, `-Infinity` and `NaN` are the strings `"Infinity"`, `"-Infinity"` and `"NaN"`, as in the JSON mapping of protobuf. |
| `date` | `Date` | A text in the format `date-time` (ISO 8601 and RFC 3339), for example `"2026-12-21T10:00:00.000Z"`. An input has the offset `Z` or a numeric offset, and the loader makes a `Date` of the instant. An output is in UTC with milliseconds. A `Date` that is not valid or past the year 9999 has no text, so the check of the output fails. |

```json
{ "$proc": ["quantity", "convertExact"], "input": { "value": { "n": "3", "d": "2" }, "from": "h", "to": "s" } }
```

- Before the call, the loader decodes the input with its schema. The function gets a `bigint`, a `Map`, a `Set` or a typed array.
- In a union, the value goes to the first member whose schema accepts it.
- The loader encodes the output from the value: a `bigint`, a `Map` and a `Set` get their JSON form at each depth.
- A sub-program gets the JSON form of each argument. The function of the package gets the decoded result.
- The codec of a constructed input is decoded before its factory makes the value.
- JSON has no number that is not finite. `JSON.stringify()` gives `null` for each one, and the check of a number refuses each one. The loader encodes such a number as its string in each output. The schema of a number accepts the string only with the codec `non-finite`.
- The codec `non-finite` is not the default. It makes the schema of each number a union, and the manifests of the wraps of this repository get 35% larger with it (from 1.46 MB to 1.97 MB). Set it for a package whose functions take or give such numbers.
- An `Iterable` in an output is not JSON, because an iterable can have no end. Thus a sub-program cannot take an `Iterable`.
- An input of the type `ArrayLike<number>` takes a list, and the loader does not change it.
- Bytes are a list of integers, not base64 text. A list is approximately 3 times larger. But a base64 text is also a string, so in a union, for example `string | Uint8Array`, the procedure cannot know the member. A list is not a string: the procedure takes the two members.

### A constructed input

A parameter that is not JSON, for example a `Random` with methods, gets a constructed input. A pure function of the package, the factory, makes the value from JSON:

```json
{ "$proc": ["generators", "latinHypercube"], "input": { "n": 5, "d": 3, "r": { "seed": 7 } } }
```

- The input value is the input of the factory: one property for each parameter. Here the factory is `random(seed)`.
- The schema of the parameter has the keyword `x-procedures-construct`. It gives the name of the factory and the names of its parameters.
- A factory is an export with one signature and no type parameter. Its effects are pure, and it gives an object, not a promise.
- The input of a factory stops at a rest parameter, or at its first optional parameter that is not JSON. A parameter that is not JSON and not optional refuses the factory.
- A factory can also give a `Result` of `@mark1russell7/optional` whose value has the type. The keyword then has `"result": true`. The value of an `Ok` goes to the function, and an `Err` refuses the call with `VALIDATION_ERROR`. Such a factory counts only when no function gives the type itself.
- When more than one factory gives the type, the field `constructors` of the overlay names one. Without it, the function stays exempt, and the detail names the factories.
- Only a parameter of the function gets a constructed input, not a property of a parameter.
- Before each call, the loader makes a new value with the factory. Thus a call does not change the next call.

### A handle

An instance of a class is not JSON, and it can have a state, for example an open database. A parameter or an output of a class type gets a handle:

```json
{ "$proc": ["sqlite", "open"], "input": { "path": "/data/orders.db" } }
```

- The output of `open` is `{ "handle": "h_<32 hex digits>" }`. The next calls give this value for the parameter of the class.
- The schema of the handle has the keyword `x-procedures-handle`. Its value is the kind of the handle: the module and the class, for example `node:sqlite#DatabaseSync`.
- The module of the kind is the name of an ambient module, the package of the declaration file, or the package of the manifest.
- The loader keeps the object of an output in the handle scope of the caller. For the input of a handle, it gets the object from the same scope.
- An optional object gives `null` or a handle. An absent object opens nothing.
- A face with no handle scope refuses the call with `NOT_ACCEPTABLE`, before the function makes an object.
- When the scope refuses an object, for example over its limit, the loader closes the object.
- A procedure that takes a handle reads `handles`. A procedure that gives a handle writes `handles`. Unknown effects stay unknown.
- The module brings `handleModule` of `@procedures/client`, for `handle.list` and `handle.close`.
- A parameter of an interface takes a handle of each class of the package that is assignable to it. For example, a `SqlConnection` takes a `node:sqlite#DatabaseSync`.
- The classes of the package are the classes at the top of a parameter or of the output of its functions.
- A parameter of a type parameter uses its constraint. An input that takes more than one kind has the list of the kinds.
- Only a parameter or the output gets a handle, not a class instance inside an object. An output of an interface has no kind, so it stays exempt.
- A class instance is a handle, also when a pure function gives the class. Only when the field `constructors` of the overlay names a factory of the class does the parameter get a constructed input.

### A record handle

A record is an interface or a type alias of an object. A record that holds a function is not JSON, for example a tree with the functions of its summary. Such a record can be a handle too:

- A function of the package gives the record at the top of its output. A function takes it at the top of a parameter or in a union.
- The record is not JSON in an output.
- No pure factory of the package gives the record. A factory has no type parameter, and such a record keeps its constructed input.
- The kind of the handle is the module and the name of the record, for example `@mark1russell7/collections#SummaryTreeRecord`. Each instance of a generic record has this kind.
- A record that no function takes stays an exemption, because no call can use its handle.
- A parameter of a union takes a handle or a value of the other members. For example, `Tree | Iterable<number>` takes a handle or a list.
- An input of a record takes two forms: `anyOf` a handle or the inline object. The inline object is the record with a sub-program for each function field.
- The handle is the first member. An output stays a handle only.
- The generator gives no inline form in three cases. The input names more than one record, or another member of the input has a sub-program. Or the record is not JSON in an input. The input is then a handle only.
- The loader gets the record from the scope only for a value with the one key `handle`. The other values go to the function as they are, and the sub-programs of an inline record become functions.
- The functions of a record, for example the sub-programs of its input, stay in the record. The next calls of the record use them.
- A record inside an object is not a handle, as a class instance inside an object.

### An iterable input

A list is an iterable, and so is an object of an iterable class. Thus a parameter of an `Iterable` type takes a list or a handle:

- The schema is `anyOf`: first the handle of each iterable class of the package, then the list. An iterable class has the method `[Symbol.iterator]`.
- When the type of the items holds a type parameter, the input takes each iterable class. Else the class must agree with the type of the items. For example, `Iterable<number>` takes an `ArrayList<number>`.
- The loader gets the object from the scope only for a value with the form of a handle. A call with a list needs no scope.
- A sub-program has no handle scope. So the procedure stays an operator on the list, and a sub-program that gives a handle fails.
- For example, `collections.range` gives a handle of an `ArrayList`, and `collections.toArray` takes that handle.

## The wraps gate

The wraps gate fails when a public function of a package has no procedure and nobody decided why. A package names its home in the file `wrap.json`:

```json
{ "home": "@scope/stats", "namespace": ["stats"], "manifest": "src/manifest.ts" }
```

One package can wrap many entries of its home. The list `entries` gives the namespace and the manifest file of each one more entry:

```json
{
  "home": "@scope/stats",
  "namespace": ["stats"],
  "manifest": "src/manifest.ts",
  "entries": [{ "entry": "./fits", "namespace": ["stats", "fits"], "manifest": "src/manifests/fits.ts" }]
}
```

An entry can have its own `overlay`. Its `effects` and `fsRoot` have the values of the file as their defaults. In `wraps.unwrapped.json`, the key of an entry is the home and the entry, for example `@scope/stats/fits`.

The home is the package itself, or a package in `node_modules`. The bin `procedures-wraps` writes the manifest and checks it:

```sh
procedures-wraps generate   # writes src/manifest.ts from the types of the home
procedures-wraps check      # the gate of CI
procedures-wraps check --package=packages/stats   # the same gate for another folder
```

The package is the working folder, or the folder of `--package <folder>` or `--package=<folder>`. The two forms give the same folder. An unknown flag or an extra argument stops the bin with the exit code 2, and the gate does not start.

The gate has three rules:

1. The manifest is the manifest that the generator gives from the current types. A new export changes the manifest, so the check fails until `generate` writes it again.
2. Each function with no procedure has an entry in `wraps.unwrapped.json`. The entry names the item that wraps the function or keeps it unwrapped, with a reason. The field `procedure` names the procedure that covers the function, when a hand-written one or one of another entry does.
3. An entry is not stale. When the function gets a procedure, or the home does not export it, the check fails until the entry goes.

For a home in `node_modules`, the header of the manifest names the version of the home. For a package that wraps itself, the header names no version, so a release does not change the manifest. The generator reads a declaration file, or a TypeScript source file of the entry.

The entry `./wraps/module` gives the same gate as procedures, for a program, HTTP, MCP and the `mark` CLI. The bin is their command line.

| Procedure | Result |
|---|---|
| `compiler.wraps.check` | `ok` and the list `problems` |
| `compiler.wraps.generate` | `ok`, `problems`, the stale entries that the run removed (`removed`) and the `coverage` |

```typescript
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { wrapsModule, type WrapsCheckOutput } from "@procedures/compiler/wraps/module";

const client = new Client({ transport: new LocalTransport({ registry: createRegistry(wrapsModule) }) });
const { ok, problems } = await client.exec<WrapsCheckOutput>(["compiler", "wraps", "check"], { dir: "packages/stats" });
```

The field `dir` is the package folder. The old name `package` is deprecated.

Each run is one span and one point of the metric `rpc.client.call.duration`. It is also one log record, with the event name `compiler.wraps.run` and the number of problems. No signal has the folder or the text of a problem. The bin uses the API of OpenTelemetry only, so it exports nothing alone. To get the signals of a CI run, register an SDK before the bin with `node --import`. A host with a root of the files refuses the two procedures, because `wrap.json` names the file that the gate writes.

The entry `./wraps` gives the same gate as functions: `checkWrap(dir)` gives the problems and `writeWrap(dir)` writes the files. The two read the files through the API of TypeScript 5, so the package needs `typescript-api` as for the generator.

## An HTTP API operation as data

The entry `@procedures/compiler/api` reads the format `api-operation/1`. One document gives one operation of an HTTP API: the service, the input schema, the request and the response. Each value is a term of the formula kit of `@mark1russell7/coeval`, with its standard operations (`STD_OPS`).

```typescript
import { buildApiRequest, extractApiResponse, type ApiOperation, type ApiTerm } from "@procedures/compiler/api";

const ref = (...path: string[]): ApiTerm => ({ type: "ref", value: ["names", ...path] });
const op = (name: string, ...args: ApiTerm[]): ApiTerm => ({ type: ["ops", name], value: args });

const getItem: ApiOperation = {
  format: "api-operation/1",
  service: { origin: "https://api.example.com", auth: { scheme: "bearer", secret: "example", token: ref("credential", "token") } },
  input: { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-z0-9-]+$" } } },
  request: { method: "GET", path: op("concat", "/v1/items/", ref("input", "id")), headers: [["accept", "application/json"]] },
  response: { fields: [["name", ref("body", "name"), "text"], ["updatedAt", ref("body", "updated_at"), "date"]] },
};

const built = buildApiRequest(getItem, { id: "a-1" }, { example: { token } });
if (built.ok) {
  const response = await fetch(built.request.url, built.request);
  const read = extractApiResponse(getItem, { status: response.status, text: await response.text(), headers: response.headers });
}
```

- `buildApiRequest(operation, input, credentials)` checks the input against the input schema. It then evaluates the terms of the path, the query, the headers and the body. A term reads the names `input` and `credential`.
- The validator of `@cfworker/json-schema` checks each schema. The `$schema` of a schema sets the draft: 4, 7, 2019-09 or 2020-12 (the default). Each error gives the JSON Pointer of its place and its cause. For `anyOf` and `oneOf`, the error tells how many branches fit.
- The authentication names a credential binding. Its record is the name `credential`. The errors of a credential that does not fit its schema give only the paths, not the values.
- A term that gives `#N/A`, for example a reference to an absent optional input, leaves out its field. A form, a query and a header take a text, a finite number or a truth value.
- The path is a slash and segments of RFC 3986, with no dot segment. A header value has no control character. The builder refuses each other value.
- `extractApiResponse(operation, response)` does not throw. A status outside the success range gives the kind of the first status rule that holds it. The kinds are `server`, `rate-limited`, `auth` and `refused`, and the fetch adds `network` and `timeout`.
- The message and the code of an error answer come from terms of the error envelope. The retry rule gives the wait from the header `Retry-After`, as seconds or as a date. A date needs the header `Date` of the answer.
- A success body that is not JSON, or does not fit the response schema, gives a failure of the kind `server`. Each field has a decoder: `text`, `integer`, `count`, `number`, `bool`, `date` or `any`.
- `apiOperationIssues(operation)` gives the problems of the structure of a document. Both functions throw for a document with a problem.
- `apiOperationEffects(operation)`, from the root entry, gives the effects of a procedure that sends the request. The origin is a literal of the document, so the effect names it: `network:api.example.com`. A host can then permit one API and refuse each other origin.

The entry `./api/module` gives the same functions as procedures. Each one is pure: no network call starts.

| Procedure | Result |
|---|---|
| `api.issues` | `ok`, the `issues` of a document, and its `unknownKeys` |
| `api.build` | The request of an operation, or the part of the input that is not valid |
| `api.read` | The fields of an answer, or a failure with its kind and its wait |

The credential is a field of the input of `api.build`, and the headers of its output hold it. No span, metric or log record has it.

## The procedures

```typescript
import "@procedures/compiler/register";

const checked = await client.exec(["program", "check"], { program, capability: { effects: { writes: [] } } });
const compiled = await client.exec(["program", "compile"], { program, language: "ts" });
const drawn = await client.exec(["program", "diagram"], { program, direction: "LR" });
const explained = await client.exec(["program", "explain"], { program });
const document = await client.exec(["sdk", "openrpc"], { namespace: "client" });
const sdk = await client.exec(["sdk", "typescript"], {});
```

- The four `program.*` procedures take the program as data (the `raw-input` tag): nothing of it starts.
- The four `program.*` procedures take a `capability` in the input. Without it, they use the capability of the caller.
- `program.diagram` gives `ok` too: true when no diagnostic is an error.
- `program.compile` gives the source text, not the closure code.
- `sdk.openrpc` and `sdk.typescript` describe the registry of the caller, as `procedure.manifest` does. The input `namespace` selects one namespace.
- The six procedures read the registry and obey the expose rule of the host. They change nothing.
- The MCP server of `@procedures/mcp-dev-tools` gives the `program.*` procedures as tools. The namespace `sdk` is not a tool namespace.
- `createRegistry(compilerModule)` gives them without the global registry.

## The intermediate representation

The normalize pass makes the IR. Each node has the pointer of its source.

| Node | Source |
|---|---|
| `literal` | Data, a `$literal`, a `$never` call, a `$ref` outside each scope |
| `object`, `array` | Plain data with calls or references in it |
| `reference` | A `$ref` in a scope, with the binding that the scopes pass finds |
| `call` | A call that starts, with its hydrated input |
| `deferred` | A call that waits for its runner (`$parent` or a context name) |
| `chain`, `parallel`, `conditional`, `try`, `and`, `or`, `map`, `reduce` | The core control-flow procedures, explicit or implicit |
| `dynamic` | A call of a procedure that takes its input raw, and a control-flow call with an input that is not valid |
| `fail` | A step of the interpreter that throws: a hydration limit, a `fn` that is not a call |

`printIR()` gives the IR as text. The entry `./passes` has each pass and its helpers: `normalize()`, `resolveScopes()`, `inferEffects()`, `checkCalls()`, `foldProgram()`, `compileClosure()` and `emitText()`. It also has the walk of the IR (`walk()`, `childrenOf()`) and the facts (`registryFacts()`, `manifestFacts()`, `withDefinitions()`). The root entry still exports the helpers, with a deprecation mark.

The order of the diagnostics of `resolveScopes()`: first the warnings for the raw input, and then the diagnostics of the names. Before 0.26.0, the diagnostics came in the order of the program tree. Sort the diagnostics by `pointer` when the order matters.

## Tests

A property test makes hundreds of random programs. It starts each program three times: with the interpreter, with the closure code and with the source text. The three runs must give the same result or error. They must start the same procedures in the same order. A second property examines that each run has only the inferred effects.

A third property draws the flowchart of each random program and examines the grammar of each line. The golden files in `test/golden` hold the IR, the source text, the flowcharts, an OpenRPC document and an SDK. To accept an intended change, start `npx vitest run -u` in this package and examine the diff.
