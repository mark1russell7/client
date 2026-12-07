# @procedures/text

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
