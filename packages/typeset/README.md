# @procedures/typeset

[![npm](https://img.shields.io/npm/v/@procedures/typeset?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/typeset)

The functions of [`@mark1russell7/typeset`](https://www.npmjs.com/package/@mark1russell7/typeset) as procedures. They split a text into its characters and words, and break a paragraph into lines. They also find the hyphens of a word, and measure a text from the bytes of its font. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifests. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/typeset @procedures/client
```

A host registers the procedures with `createRegistry(typesetModule)`, or with `import "@procedures/typeset/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Entry of the library | Namespace | Generated procedures |
| --- | --- | --- |
| `./breaking` | `typeset.breaking` | 10 |
| `./segmentation` | `typeset.segmentation` | 5 |
| `./bidi` | `typeset.bidi` | 6 |
| `./hyphen` | `typeset.hyphen` | 1 |
| `./hyphen/en-us` | `typeset.hyphen.enUs` | 1 |
| `./hyphen/de` | `typeset.hyphen.de` | 1 |
| `./hyphen/es` | `typeset.hyphen.es` | 1 |
| `./hyphen/fr` | `typeset.hyphen.fr` | 1 |
| `./measurer` | `typeset.measurer` | 3 |
| `./fonts` | `typeset.fonts` | 3 |
| `./fonts/inspect` | `typeset.fonts.inspect` | 4 |

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `typeset.segmentation.graphemes, .wordBreaks, .lineBreaks` | The characters of a text, and the places where a word or a line can end. |
| `typeset.breaking.paragraphOf` | The boxes, the glue and the penalties of a text. |
| `typeset.breaking.breaks` | The breaks of a paragraph at a width, with a named breaker. |
| `typeset.breaking.linesOf` | The lines of the breaks. |
| `typeset.bidi.resolveText, .visualIndexes` | The levels of a text in two directions, and its visual order. |
| `typeset.hyphen.enUs.hyphenate, .de, .es, .fr` | The places for a hyphen in a word of a language. |
| `typeset.measurer.fontAdvance` | The width of a text in a CSS font, from the bytes of the font files. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The hook `widthOf` of the library is a call of a pure procedure as data: `{ "$proc": [...], "input": { "text": { "$ref": "text" } }, "$when": "$never" }`.
- The procedure `typeset.breaking.breaks` is written by hand. The library gives a breaker as an object with a method, so the input has the name of the breaker: `greedy`, `total-fit` or `balanced`.

`typesetManifest`, `typesetSegmentationManifest`, `typesetBidiManifest`, `typesetHyphenManifest`, `typesetHyphenEnUsManifest`, `typesetHyphenDeManifest`, `typesetHyphenEsManifest`, `typesetHyphenFrManifest`, `typesetMeasurerManifest`, `typesetFontsManifest`, `typesetFontsInspectManifest` give the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { typesetModule } from "@procedures/typeset";

const registry = createRegistry(typesetModule);
const input = { text: "The quick brown fox" };
const output = await invokePath(["typeset", "segmentation", "graphemes"], input, { registry });
const characters = await outputValue(output);
```

## The functions with no procedure

6 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifests

After an update of `@mark1russell7/typeset`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package typeset
```

The command writes the manifests. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
