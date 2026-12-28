# @procedures/text

[![npm](https://img.shields.io/npm/v/@procedures/text?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/text)

Text helpers as procedures. `text.load` reads the text files of a folder. `text.search` ranks their passages for a question with BM25 and gives the best passages as a numbered context for a prompt. The other procedures are the functions of [`@mark1russell7/text`](https://www.npmjs.com/package/@mark1russell7/text), from its root entry and from its other entries, for example `/bm25`, `/redact` and `/passage`.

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
| `text.wordIndex.open` | writes `handles` | Opens an empty word index in the memory of the host, and gives its handle. |
| `text.wordIndex.set` | reads and writes `handles` | Puts documents into the index, or changes them. |
| `text.wordIndex.delete` | reads and writes `handles` | Removes documents by their ids. |
| `text.wordIndex.search` | reads `handles` | Gives the ids of the documents that have each word of the search, the best first. |

- `text.load` stops with an error at more than `maxFiles` files or `maxBytes` bytes. It does not read part of the files.
- A host with a root of the files (`--fs-root`) confines the input `folder` of `text.load` to it.
- A passage of `text.search` has at most `maxWords` words. The default is 120. A paragraph with more words becomes windows.
- A passage with no word of the question is not a hit. Two hits with the same score keep the order of the sources.

### A word index that stays open

`text.search` makes its index for one call. A word index stays open, and a change of one document costs only the words of that document. The class is `WordIndex` of `@mark1russell7/text/word-index`.

```ts
import { HandleScope } from "@procedures/client";

const handles = new HandleScope();
const index = await client.exec(["text", "wordIndex", "open"], {}, { handles });
await client.exec(["text", "wordIndex", "set"], {
  index,
  documents: [{ id: "boil", group: "water", texts: [{ text: "Boil the water", weight: 8 }, { text: "One minute is enough." }] }],
}, { handles });
const { hits } = await client.exec(["text", "wordIndex", "search"], { index, query: "boil wat", groups: ["water"] }, { handles });
await handles.end();
```

- The host keeps the handle in the scope of the caller: a session, a connection, or one HTTP call. In one HTTP call, use `client.chain`. A different caller cannot use the handle.
- `set` takes all of its documents or none of them. A document takes the place of the document with the same id.
- An index has at most 2,000,000 words (`WORD_INDEX_MAX_WORDS`). Each different word of each document counts one time. A call over the limit gives the code `RATE_LIMITED`.
- A document agrees with a search when it has each word, or a longer word with the same start. With `near`, a word with a typo also agrees.
- Each call has a span with its counts, and one point of the histogram `procedures.text.word_index.duration`. Each failure has a log record `procedures.text.word_index.failure` with the trace link. No signal has an id, a group, a text or a word of the caller.

## The procedures of the home

The generator of `@procedures/compiler` reads the types of each entry of `@mark1russell7/text` and writes one manifest for each entry. No procedure of this part is written by hand, so it cannot drift from its function. Each procedure has no effects.

The functions of the root entry have the path `text.<function>`:

- The escapes: `text.escapeHtml`, `text.escapeAttribute`, `text.escapeRegExp`, `text.escapeMarkdown`, `text.escapeWorkflowData` and `text.escapeWorkflowProperty`.
- The word forms: `text.countOf` gives a count with its noun, for example `3 files`.
- The word search: `text.searchKey` gives the search form of a text. `text.wordSearch` takes a query and a text, and tells if the text has each word of the query.
- The thrown value: `text.errorMessage` gives the text of a thrown value. It does not throw an error.
- The input is an object with one property for each parameter of the function, by its name.

The functions of each other entry have the path `text.<entry>.<function>`. The file `wrap.json` lists the entries.

| Entry | Procedures |
| --- | --- |
| `/base64` | `text.base64.base64Size`, `text.base64.decodeBase64`, `text.base64.decodeBase64Url`, `text.base64.encodeBase64`, `text.base64.encodeBase64Url` |
| `/bm25` | `text.bm25.bm25Index`, `text.bm25.bm25Rank`, `text.bm25.bm25RankTerms` |
| `/case` | `text.case.camelCase`, `text.case.caseWords`, `text.case.kebabCase`, `text.case.lowerFirst`, `text.case.pascalCase`, `text.case.sentenceCase`, `text.case.snakeCase`, `text.case.titleCase`, `text.case.upperFirst` |
| `/chain` | `text.chain.errorChain` |
| `/class-names` | `text.classNames.classNames` |
| `/css` | `text.css.cssColor` |
| `/english` | `text.english.agoOf`, `text.english.durationOf`, `text.english.listOf` |
| `/english-search` | `text.englishSearch.sStem` |
| `/html` | `text.html.scanHtml` |
| `/join` | `text.join.joinPresent` |
| `/length` | `text.length.pad`, `text.length.textLength`, `text.length.truncate` |
| `/lines` | `text.lines.textLines` |
| `/links` | `text.links.textLinks` |
| `/order` | `text.order.compareCodePoints`, `text.order.compareCodeUnits` |
| `/parts` | `text.parts.partsAt`, `text.parts.partsOf` |
| `/passage` | `text.passage.findPassage`, `text.passage.passageKey`, `text.passage.splitPassages` |
| `/plain-text` | `text.plainText.plainText` |
| `/plural` | `text.plural.pluralOf` |
| `/redact` | `text.redact.findHomeFolders`, `text.redact.findSecretShapes`, `text.redact.findSecretShapesInValue`, `text.redact.isSecretName`, `text.redact.redactHomeFolders`, `text.redact.redactSecretShapes`, `text.redact.redactSecrets` |
| `/references` | `text.references.decodeReferences` |
| `/search` | `text.search.cosineSimilarity`, `text.search.inverseDocumentFrequency`, `text.search.matchKey`, `text.search.rankDocuments`, `text.search.rankerOf`, `text.search.searchWords`, `text.search.termVector` |
| `/shell` | `text.shell.escapeShell` |
| `/space` | `text.space.foldSpace` |
| `/template` | `text.template.fillTemplate`, `text.template.templateVariables` |
| `/typo` | `text.typo.editDistance`, `text.typo.typoEdits`, `text.typo.typoSearch` |
| `/unicode` | `text.unicode.utf8Size` |
| `/word-index` | `text.wordIndex.markRanges`, `text.wordIndex.searchTerms`, `text.wordIndex.snippetOf`, `text.wordIndex.termsIn`, `text.wordIndex.textWords`, `text.wordIndex.wordAgrees`, `text.wordIndex.wordCounts` |

- A `Map` is a list of entries in JSON, and a `Set` is a list of values. An example is the IDF of `text.search.termVector`.
- The path `text.search` is a procedure, and it is also the namespace of the entry `/search`.
- Bytes are a list of numbers from 0 to 255 in JSON. `text.base64.encodeBase64` takes them, and `text.base64.decodeBase64` gives them.
- The class `WordIndex` of the entry `/word-index` has the four hand-written procedures of the section "A word index that stays open".
- `text.lines.textLines` gives a list of the lines. A text with more than 100,000 lines is an error.
- The secret shapes of the home hold a `RegExp`, and JSON has no form for it. So `findSecretShapes`, `findSecretShapesInValue` and `redactSecretShapes` use the shapes of the home, and they take no `shapes`.
- An index of `text.bm25.bm25Index` drops the word `__proto__`, because the check of a value drops that key. To find that word, use `text.search`, which makes its index in process.

These functions have no procedure of their own:

- `countOf` of `/english`, and `searchKey` and `wordSearch` of `/search`. The procedures of the root entry cover them.
- `createPrinter` of `/print`. It gives an object with methods.
- The functions of `/vector`. That entry moves to a home of its own, and the wrap of that home covers them.

`textManifest` gives the names, the schemas and the effects of the procedures of the root entry. `textEntryManifests` gives the manifest of each other entry, with the reason for each function that has no procedure.

After an update of `@mark1russell7/text`, start `node scripts/wraps.ts generate --package text` from the root of the repository. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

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
