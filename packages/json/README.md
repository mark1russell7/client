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
| `json.merge` | It applies a JSON merge patch (RFC 7386). |
| `json.validate` | It examines a value against a JSON Schema. |
| `yaml.parse` | It parses YAML text into a JSON value. |
| `yaml.stringify` | It writes a JSON value as YAML text. |
| `csv.parse` | It parses CSV text into rows: arrays of fields, or objects with a header. |
| `csv.stringify` | It writes rows as CSV text. |

Each procedure declares `PURE_EFFECTS`, so a read-only host can start it. The MCP server of `@procedures/bundle-mcp` does not show the `csv` procedures as tools.

```ts
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "@procedures/json/register";

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));
const config = { version: 1, services: [{ image: "web:1.0" }] };

await client.exec(["json", "query"], { value: config, path: "services[*].image" });
// { found: true, value: "web:1.0", matches: [{ pointer: "/services/0/image", value: "web:1.0" }] }

await client.exec(["json", "patch"], { value: config, patch: [{ op: "replace", path: "/version", value: 2 }] });
// { value: { version: 2, services: [{ image: "web:1.0" }] } }

await client.exec(["yaml", "parse"], { text: "name: app\nports: [80, 443]" });
// { value: { name: "app", ports: [80, 443] } }
```

## Pointers and paths

`json.query` takes `pointer` or `path`. Each match has its JSON Pointer.

| Path | Meaning |
|---|---|
| `$` | The whole value. It is optional at the start. |
| `.name` or `name` | A member of an object. A name has letters, digits, `_`, `$` and `-`. |
| `["a.b"]` | A member with any key. A backslash escapes a quote or a backslash. |
| `[2]`, `[-1]` | An item of an array. `[-1]` is the last item. |
| `*` or `[*]` | Each member or each item. |
| `..name` | The same step at each depth. |

The path query has no filters and no scripts.

## The prototype keys

A pointer, a path, a JSON Patch and a merge patch cannot name `__proto__`, `constructor` or `prototype`. The error has the code `PROTOTYPE_KEY`.

- A key `__proto__` in the data stays data. Each object that a procedure makes has own data properties only.
- The patch of `json.diff` does not name a prototype key. When a difference is under such a key, the patch replaces the object that holds the key.

## Patches

- `json.patch` applies all operations or none. A failed `test` operation gives the code `TEST_FAILED`.
- `json.diff` keeps the shared start and end of an array, so an insert at the start is one `add`.
- `json.patch` of the output of `json.diff` on the first value gives the second value. A property test with random JSON values examines this rule.
- `json.merge` removes a key whose patch value is null. A patch that is not an object replaces the value.

## The three-way merge

`mergeThreeWay(base, ours, theirs)` joins two changes of one base value. It is a function, not a procedure. It has no policy: it gives the merged value and the list of its conflicts as data.

```ts
import { mergeThreeWay } from "@procedures/json";

mergeThreeWay({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 2 });
// { merged: { a: 2, b: 2 }, conflicts: [] }

mergeThreeWay({ a: 1 }, { a: 2 }, { a: 3 });
// { merged: { a: 2 }, conflicts: [{ path: "/a", base: 1, ours: 2, theirs: 3 }] }
```

- Two objects merge key by key.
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
- `minLength`, `maxLength` and `pattern`. The lengths count UTF-16 code units.
- `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum` and `multipleOf`

The check ignores `format` and the other annotations, as the standard tells. The output field `unchecked` lists each keyword of the schema that the check does not examine. Examples are `not`, `if`, `uniqueItems`, `minProperties` and a `$ref` to another document. When `unchecked` is empty, the verdict is complete. A `oneOf` in the schema goes into `unchecked` too, because its check is not complete.

## YAML

- The parse uses YAML 1.2 with the core schema of the [`yaml`](https://www.npmjs.com/package/yaml) package.
- The parse gives only JSON values. `.inf` and `.nan` are errors. A map or a list as a key is an error.
- A key that is a number, a boolean or null becomes its text in the document: `3.10` stays `3.10`, and `0777` stays `0777`. An empty key becomes `null`.
- Two keys with the same text are an error, for example `1` and `"1"`. In a JSON object, the second value takes the place of the first value.
- The merge key `<<` of YAML 1.1 stays a key with the name `<<`. The parse does not merge the map.
- A value that JSON cannot keep gives an entry in the output field `warnings`, with a code, a message, a line and a column. The field is absent when JSON has each value.
  - `NUMBER_CHANGED`: the number type of JavaScript cannot hold the digits. An integer is exact up to 9007199254740991. Put a longer identifier in quotes.
  - `TAG_DROPPED`: the value lost a tag, for example `!Ref`.
  - `DIRECTIVE_IGNORED`: the parse does not know a directive, or the document names YAML 1.1 and the parse reads YAML 1.2.
- `warnings` has the first 100 entries. With more entries, `warningCount` gives their number. The function `parseYaml` gives each warning to its option `onWarning`.
- The explicit YAML 1.1 tags (`!!binary`, `!!timestamp`) give their text.
- The parse refuses more than 100 aliases, because many aliases can fill the memory. It also refuses a duplicate key.
- `all: true` reads more than one document and gives the list of documents.
- The text of `yaml.stringify` is YAML 1.2, and a YAML 1.1 reader reads the same value. A string that YAML 1.1 reads as another type is in double quotes, for example `yes`, `no`, `on`, a date or `0777`.
- A character that a YAML 1.1 reader refuses or changes is an escape in double quotes, for example U+0085 or U+007F. A tab in a text of one line is an escape too.
- A long text in double quotes stays on one line, because a fold can change its spaces. A text with more than one line is a literal block (`|`) or is in double quotes.
- `yaml.parse` of the text of `yaml.stringify` gives the value again. A property test with random JSON values examines this rule.
- A number with an exponent has a point, for example `1.0e+21`. PyYAML reads `1e+21` as a string.

## The light entries

The root loads `@procedures/client`, `zod`, `yaml` and the check of a schema. A program that needs only the plain functions imports a light entry. Each one exports the same functions as the root, and `JsonError`.

| Entry | Functions | Packages |
| --- | --- | --- |
| `@procedures/json/value` | `assertJson`, `cloneJson`, `jsonEqual`, `isPlainObject`, `parseJsonOrUndefined` | `@mark1russell7/optional` |
| `@procedures/json/pointer` | `parsePointer`, `formatPointer`, `lookup`, `parsePath`, `queryPath` | `@mark1russell7/optional` |
| `@procedures/json/patch` | `applyPatch`, `diffJson`, `mergePatch`, `mergeThreeWay` | `@mark1russell7/optional` |
| `@procedures/json/yaml` | `parseYaml`, `stringifyYaml` | `yaml`, `@mark1russell7/optional` |
| `@procedures/json/csv` | `parseCsv`, `stringifyCsv`, `formulaSafe` | `@mark1russell7/optional` |

A test holds the packages and the size of each entry. The entry for patches has less than 13 kB of minified code, with its package.

## CSV

The functions `parseCsv(text, options)` and `stringifyCsv(rows, options)` read and write CSV text (RFC 4180). The procedures `csv.parse` and `csv.stringify` use them.

```ts
import { parseCsv, stringifyCsv } from "@procedures/json";

parseCsv('date,note\n2026-10-01,"Shop ""A"", Main St"\n', { header: true });
// [{ date: "2026-10-01", note: 'Shop "A", Main St' }]

stringifyCsv([{ date: "2026-10-01", amount: -4.5 }]);
// "date,amount\r\n2026-10-01,-4.5\r\n"
```

The entry `@procedures/json/csv` exports the same CSV functions and types, and `JsonError`. Its imports reach only `@mark1russell7/optional`.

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
- A column `__proto__` stays data in the object.

The text of `stringifyCsv`:

- The rows are all arrays or all objects. A field is a string, a finite number, a boolean or null. Null gives an empty field.
- A field gets quotes only when it has the delimiter, a quote or a line break.
- For objects, the first row has the names of the columns. The default columns are the keys, in the order that the rows first give them.
- `columns` selects the keys and gives their order. For arrays, `columns` is the first row. `header: false` removes the row of names.
- Each row ends with CRLF, as RFC 4180 tells. `lineBreak: "\n"` writes LF.
- `parseCsv` of the text gives the rows again, with the same `delimiter`. A property test with random rows examines this rule.
- `formulas: "escape"` puts a `'` before each text field and column name that starts with `=`, `+`, `-`, `@`, a tab, CR or LF. Then a spreadsheet does not calculate the text (CSV injection). A number does not change. The default is `"keep"`.

The function `formulaSafe(text)` gives the same guard for one text. Use it for the text of others in a CSV file, for example a log body.

## Errors

Each error is a `JsonError`: a mistake of the caller, not a fault of the server. A server sends it with its code and its message.

- Its field `callerStatus` is the HTTP status: 409 for `TEST_FAILED`, and 400 for each other code. The server writes no failure log for it.
- The message has no text of the caller, because a message goes into the trace. It tells the place: a line, a row or the index of an operation.
- The field `details` has the text of the caller, and stays in the process: `pointer`, `path`, `key`, `text` and `expected`.

```ts
import { JsonError, applyPatch } from "@procedures/json";

const messageOf = (run: () => unknown) => {
  try {
    return run();
  } catch (error) {
    if (!(error instanceof JsonError)) throw error;
    return [error.code, error.callerStatus, error.details];
  }
};

messageOf(() => applyPatch({ stock: 3 }, [{ op: "test", path: "/stock", value: 4 }]));
// ["TEST_FAILED", 409, { pointer: "/stock", expected: 4 }]
```

The field `code` tells the kind:

| Code | Cause |
|---|---|
| `NOT_JSON` | A value is not JSON: `undefined`, `NaN`, a date or a value that refers to itself. A value whose shared parts have more than 1,000,000 values is not JSON too. `details.pointer` has the pointer of the value. |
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
