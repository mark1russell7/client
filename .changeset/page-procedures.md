---
"@procedures/pages": patch
---

Three procedures for page documents: `pages.read`, `pages.change` and `pages.draw`. The store of the pages is a parameter of the host.

- A read through a page is the intersection of the rights of the caller and the rights of the workspace of the page. A source outside of it gives the reason and no rows.
- The key of a cached source holds the class of rights of the reader.
- `pages.change` saves typed changes as a version, keeps them as a proposal, or decides a proposal change by change. An old base gives `CONFLICT`. No procedure makes or removes a page.
- `pages.draw` checks the output of a call against the JSON Schema of its state field. An output that does not fit gives `BAD_OUTPUT`, and the state stays the same.
- Each call has a span, a duration point and a log record for a failure. Each read of a source has a child span.

A patch: the rule for 0.x gives a PATCH for a new feature.
