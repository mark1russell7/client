---
"@procedures/client": patch
---

The search of a catalog ranks with `bm25RankTerms` of `@mark1russell7/text/bm25`. The home merges the starts of words and scores the synonyms, so the search has no code of its own for them. The hits, their order and their scores stay the same. The first search builds the thesaurus, so the load of the package does less work.
