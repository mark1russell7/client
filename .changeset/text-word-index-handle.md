---
"@procedures/text": patch
---

New procedures keep a word index behind a handle: `text.wordIndex.open`, `text.wordIndex.set`, `text.wordIndex.delete` and `text.wordIndex.search`. A change of one document costs only the words of that document. An index has at most 2,000,000 words. Each call has a span with counts, a duration point and, for a failure, a log record with the trace link.
