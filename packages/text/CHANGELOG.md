# @procedures/text

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/compiler@0.73.0

## 0.72.0

### Patch Changes

- 2511ece: `@procedures/text` gives the functions of the root entry of `@mark1russell7/text` as procedures, in the namespace `text`.
  
  - The generator of `@procedures/compiler` writes each procedure from the types of the entry: the six escapes, `countOf`, `searchKey`, `wordSearch` and `errorMessage`. Each procedure has no effects.
  - `text.wordSearch` takes the query and the text in one input, and tells if the text has each word of the query.
  - The new exports `textManifest` and `textHomeProcedures` give the manifest and the generated procedures.
  - `text.load` and `text.search` do not change.
  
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

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4

## 0.71.3

### Patch Changes

- a832ddb: The new package `@procedures/text` has a text search as procedures:
  
  - `text.load` reads the text files of a folder that match glob patterns, with limits of files and bytes. It declares a read of the files, and a host with a root of the files confines its folder.
  - `text.search` divides each source into passages, ranks them for a question with BM25, and gives the best passages with a numbered context for a prompt. It has no effects.
  
  The split, the words and the rank come from `@mark1russell7/text`. A workflow that answers from documents is the first user: load, search, then a completion that cites the passages.
- @procedures/client@0.71.3
