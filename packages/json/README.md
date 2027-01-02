# @procedures/json

[![npm](https://img.shields.io/npm/v/@procedures/json?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/json)

```sh
npm install @procedures/json
```

Transforms of JSON values as procedures: a query, a patch, a diff, a merge and a schema check. Other procedures change YAML and CSV to JSON and back. Each procedure is pure. Its output comes only from its input, and it changes nothing.

## The procedures

| Procedure | What it does |
|---|---|
| `json.query` | It gives the values at a JSON Pointer (RFC 6901) or at a path query. |
| `json.patch` | It applies a JSON Patch (RFC 6902). |
| `json.diff` | It gives the JSON Patch that changes one value into another value. |
| `json.merge` | It applies a JSON merge patch (RFC 7396). |
| `json.mergeThreeWay` | It joins two changes of one value, and gives each conflict as data. |
| `json.validate` | It examines a value against a JSON Schema. |
| `yaml.parse` | It parses YAML text into a JSON value. |
| `yaml.stringify` | It writes a JSON value as YAML text. |
| `csv.parse` | It parses CSV text into rows: arrays of fields, or objects with a header. |
| `csv.stringify` | It writes rows as CSV text. |

Each procedure declares `PURE_EFFECTS`, so a read-only host can start it. The MCP server of `@procedures/bundle-mcp` does not show the `csv` procedures and `json.mergeThreeWay` as tools.

```ts
import "@procedures/json/register";

await client.call(["json", "query"], { value: config, path: "services[*].image" });
await client.call(["json", "patch"], { value: config, patch: [{ op: "replace", path: "/version", value: 2 }] });
await client.call(["yaml", "parse"], { text: "name: app\nports: [80, 443]" });
```

## Pointers and paths

`json.query` takes `pointer` or `path`. Each match has its JSON Pointer and its value, and `value` is the first match. With `matchValues: false`, a match has only its pointer, so the output has no value two times.

| Path | Meaning |
|---|---|
| `$` | The whole value. It is optional at the start. In `$ref`, the `$` is a part of the name. |
| `.name` or `name` | A member of an object. A name has letters, digits, `_`, `$` and `-`. |
| `["a.b"]` | A member with any key. The escapes are those of RFC 9535, for example `\n`, `\"` and `\u00e9`. Another escape is an error. |
| `[2]`, `[-1]` | An item of an array. `[-1]` is the last item. |
| `*` or `[*]` | Each member or each item. |
| `..name` | The same step at each depth. |

The path query has no filters and no scripts. The matches of `..` have the order of RFC 9535: a match comes before the matches in its value. Each location is in the result one time.

## The prototype keys

A JSON Patch and a merge patch cannot name `__proto__`, `constructor` or `prototype`. The error has the code `PROTOTYPE_KEY`.

- `json.query` accepts these keys, because it reads only own keys. Thus it accepts each pointer that it gives.
- The functions `parsePointer` and `parsePath` refuse these keys by default. Use the option `prototypeKeys: "read"` when the program only reads the location.
- A key `__proto__` in the data stays data. Each object that a procedure makes has own data properties only.
- The patch of `json.diff` does not name a prototype key. When a difference is under such a key, the patch replaces the object that holds the key.

## Patches

- `json.patch` applies all operations or none. A failed `test` operation gives the code `TEST_FAILED`.
- `json.diff` gives the shortest list of changes of an array (the edit script of Myers). Two items that leave a long array are two `remove` operations.
- The search of `json.diff` has a limit of 2,000,000 steps for each call. After the limit, only the shared start and end of an array stay. The patch is longer then, and it is correct.
- `json.patch` of the output of `json.diff` on the first value gives the second value. A property test with random JSON values examines this rule.
- `json.merge` removes a key whose patch value is null. A patch that is not an object replaces the value.

## The three-way merge

`mergeThreeWay(base, ours, theirs)` joins two changes of one base value. The procedure `json.mergeThreeWay` takes the three values as fields, and an absent field means no value. The merge has no policy: it gives the merged value and the list of its conflicts as data.

```ts
import { mergeThreeWay } from "@procedures/json";

mergeThreeWay({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 2 });
// { merged: { a: 2, b: 2 }, conflicts: [] }

mergeThreeWay({ a: 1 }, { a: 2 }, { a: 3 });
// { merged: { a: 2 }, conflicts: [{ path: "/a", base: 1, ours: 2, theirs: 3 }] }
```

- Two objects merge key by key. The keys have the order of `ours`, and the new keys of `theirs` come after them.
- An array is one value. It merges whole, with no merge of its items.
- `undefined` means no value, and `null` is a value.
- A removal on one side and a change on the other side is a conflict.
- At a conflict, the merged value holds the value of `ours`.

## The schema check

`json.validate` uses the validator of [`@procedures/compiler`](../compiler), the validator that `program.check` uses. It examines a subset of JSON Schema:

- `type`, `enum`, `const` and `$ref` to the same schema
- `allOf`, `anyOf` and `oneOf`. The check examines `oneOf` as `anyOf`, so a value that agrees with two branches passes.
- `properties`, `required`, `additionalProperties` and `patternProperties`
- `items`, `prefixItems`, `additionalItems`, `minItems` and `maxItems`
- `minLength`, `maxLength` and `pattern`. The lengths count code points.
- `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum` and `multipleOf`

The check ignores `format` and the other annotations, as the standard tells. The output field `unchecked` lists each keyword of the schema that the check does not examine. Examples are `not`, `if`, `uniqueItems`, `minProperties` and a `$ref` to another document. When `unchecked` is empty, the verdict is complete. A `oneOf` in the schema goes into `unchecked` too, because its check is not complete.

`unchecked` also lists each rule that the check did not apply, with its reason:

- a `$ref` with no target, or a `$ref` to itself
- a pattern that is not valid
- a pattern that can take too long on its text, for example `^(a+)+$` on a long text
- a pattern on the next texts, after all the patterns together took 5,000,000 steps
- a pattern with a back reference, a look behind or a group with its own flags
- the rest of a check that arrives at 2,000,000 steps or 500 levels of schemas

In a program, an object with `$ref` is a reference to the result of a step. Put a schema that has a `$ref` in `$literal`:

```ts
const schema = { $ref: "#/$defs/port", $defs: { port: { type: "integer" } } };

// A step of client.chain
const step = { $proc: ["json", "validate"], input: { value: 80, schema: { $literal: schema } } };
```

## YAML

- The parse uses YAML 1.2 with the core schema of the [`yaml`](https://www.npmjs.com/package/yaml) package.
- The parse gives only JSON values. `.inf` and `.nan` are errors. A map or a list as a key is an error.
- A key that is a number, a boolean or null becomes its text.
- The explicit YAML 1.1 tags (`!!binary`, `!!timestamp`) give their text.
- The parse refuses more than 100 aliases, because many aliases can fill the memory. It also refuses a duplicate key.
- `all: true` reads more than one document and gives the list of documents. An end marker `...` with no document before it gives no value.
- The text of `yaml.stringify` is YAML 1.2, and a YAML 1.1 reader reads the same value. A string that YAML 1.1 reads as another type is in double quotes, for example `yes`, `no`, `on`, a date or `0777`.
- `yaml.parse` of the text of `yaml.stringify` gives the value again. A property test with random JSON values examines this rule.
- The text has no alias. An object that is at two places of the value is in the text two times.
- `indent` is a whole number from 1 to 8, and `lineWidth` is a whole number of 0 or more. Another number gives the code `INVALID_YAML`.
- A strict YAML 1.1 reader reads a number with an exponent and without a fraction as a string, for example `1e+21`.

## CSV

The functions `parseCsv(text, options)` and `stringifyCsv(rows, options)` read and write CSV text (RFC 4180). The procedures `csv.parse` and `csv.stringify` use them.

```ts
import { parseCsv, stringifyCsv } from "@procedures/json";

parseCsv('date,note\n2026-10-01,"Shop ""A"", Main St"\n', { header: true });
// [{ date: "2026-10-01", note: 'Shop "A", Main St' }]

stringifyCsv([{ date: "2026-10-01", amount: -4.5 }]);
// "date,amount\r\n2026-10-01,-4.5\r\n"
```

The entry `@procedures/json/csv` exports the same CSV functions and types, and `JsonError`. Its imports reach no other package, so a program that only reads CSV starts faster.

The parse:

- A field in double quotes can have the delimiter, a line break and a quote. Two quotes (`""`) in the field give one quote.
- A line break is CRLF, LF or CR. A line break at the end of the text does not start a row.
- The parse removes a byte order mark at the start of the text.
- A quote in a field without quotes is a normal character.
- The parse skips each empty line. With `skipEmptyLines: false`, an empty line gives a row with one empty field.
- `delimiter` sets the character between two fields, for example `;` or a tab. The default is a comma.
- `quote` sets the quote character, for example `'` for files that put each field in single quotes. The default is a double quote. With another quote, a double quote is a normal character.
- With `trim: true`, the parse removes the white space at the start and at the end of each field, also in quotes.
- With `header: true`, the first row gives the names of the columns, and each other row is an object.
- A row with fewer fields than the header gets empty text for the missing columns. A row with more fields is an error.
- A header with an equal name two times is an error. For such a file, read the rows without `header` and give each column its own name.
- A column `__proto__` stays data in the object.

The text of `stringifyCsv`:

- The rows are all arrays or all objects. A field is a string, a finite number, a boolean or null. Null gives an empty field.
- A field gets quotes when it has the delimiter, a quote or a line break. A row with one empty field gets quotes, so that the parse keeps the row.
- A byte order mark at the start of the first field gets quotes too. Without them, the parse removes the mark.
- A row with no field is an error. In a text with a row of names, a row with more fields than names is an error. An equal name two times is an error too.
- For objects, the first row has the names of the columns. The default columns are the keys, in the order that the rows first give them.
- `columns` selects the keys and gives their order. For arrays, `columns` is the first row. `header: false` removes the row of names.
- Each row ends with CRLF, as RFC 4180 tells. `lineBreak: "\n"` writes LF.
- `parseCsv` of the text gives the rows again, with the same `delimiter`. A property test with random rows examines this rule.
- `formulas: "escape"` puts a `'` before each text field and column name that starts with `=`, `+`, `-`, `@`, a tab, CR or LF. Then a spreadsheet does not calculate the text (CSV injection). A number does not change. The default is `"keep"`.
- In the text, a sign after a `;`, a comma, a tab or a line break gets a `'` too. The guard knows the full-width forms of the four signs.
- The guard does not know another separator, for example `|`. For a file with such a separator, do not put the text of others in it.

The function `formulaSafe(text)` gives the same guard for one text. Use it for the text of others in a CSV file, for example a log body.

## The check of the input

Each procedure examines its input. Some functions examine it too, and others do not:

| Functions | The rule |
|---|---|
| `applyPatch`, `diffJson`, `mergePatch`, `mergeThreeWay`, `stringifyYaml` | They refuse a value that is not JSON, with the code `NOT_JSON`. |
| `lookup`, `queryPath`, `validateJson`, `cloneJson`, `jsonEqual` | They do not examine the value. Start `assertJson(value, label)` first when the value is not from a parse. |

The inputs have the type `JsonInput`, which accepts read-only data. The results have the type `JsonValue`.

## Errors

Each error is a `JsonError`. A server sends it with its code and its message, and HTTP gives it the status 500. The field `code` tells the kind:

| Code | Cause |
|---|---|
| `NOT_JSON` | A value is not JSON: `undefined`, `NaN`, a date or a value that refers to itself. A value whose shared parts have more than 1,000,000 values is not JSON too. The message has the pointer of the value. |
| `INVALID_POINTER` | A pointer or a path is not correct. |
| `PROTOTYPE_KEY` | A pointer, a path or a patch names a prototype key. |
| `INVALID_PATCH` | An operation is not correct, or its location does not exist. |
| `TEST_FAILED` | A `test` operation found another value. |
| `INVALID_YAML` | The YAML text is not correct, or it has a value that JSON does not have. |
| `INVALID_SCHEMA` | The schema is not an object or a boolean. |
| `INVALID_CSV` | The CSV text is not correct, for example a quote without its closing quote. A row, a field or a delimiter of the writer is not correct. The message tells the line or the row. |

## Related packages

- [`@procedures/client`](../client): the core, with `PURE_EFFECTS`.
- [`@procedures/compiler`](../compiler): the validator of the schema check.
- [`@procedures/http`](../http): the HTTP procedures.
