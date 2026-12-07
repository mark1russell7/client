# @procedures/text

[![npm](https://img.shields.io/npm/v/@procedures/text?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/text)

A text search as procedures. `text.load` reads the text files of a folder. `text.search` ranks their passages for a question with BM25 and gives the best passages as a numbered context for a prompt.

## Install

```bash
pnpm add @procedures/text @procedures/client
```

A host registers the procedures with `createRegistry(textModule)`, or with `import "@procedures/text/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Procedure | Effects | What it does |
| --- | --- | --- |
| `text.load` | reads `fs` | Reads the files of a folder that match the patterns. The defaults are `**/*.md` and `**/*.txt`. |
| `text.search` | none | Divides each source into passages, ranks them with BM25 and gives the best passages. |

- `text.load` stops with an error at more than `maxFiles` files or `maxBytes` bytes. It does not read part of the files.
- A host with a root of the files (`--fs-root`) confines the input `folder` of `text.load` to it.
- A passage of `text.search` has at most `maxWords` words. The default is 120. A paragraph with more words becomes windows.
- A passage with no word of the question is not a hit. Two hits with the same score keep the order of the sources.

## Example

```ts
const { sources } = await client.exec(["text", "load"], { folder: "./guides" });
const { hits, context } = await client.exec(["text", "search"], {
  query: "How long do I boil water?",
  sources,
  limit: 3,
});
// context: "[1] water/boil.md\nBoil the water for one minute.\n\n[2] ..."
```

Give `context` and the question to `llm.complete`, and tell the model to cite each passage by its number `[n]`. Each hit gives its `start` and `end` in the source text, so a page can show the cited passage.

## The home of the functions

The split (`splitPassages`), the search words (`searchWords`) and the rank (`bm25Index`, `bm25Rank`) are in `@mark1russell7/text`. This package wraps them as procedures, and adds only the read of the files and the format of the context.
