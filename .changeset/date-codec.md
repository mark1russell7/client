---
"@procedures/compiler": patch
"@procedures/collections": patch
"@procedures/sqlite": patch
---

A `Date` in the type of a function has a JSON form: the codec `date`.

- The decision: a `Date` is a text in the format `date-time` (ISO 8601, RFC 3339), not epoch milliseconds. It is the form that `JSON.stringify` gives, and the schema checks the calendar. An input has the offset `Z` or a numeric offset, and the loader makes a `Date` of the instant. An output is in UTC with milliseconds, as `toISOString()` gives it. A `Date` that is not valid or past the year 9999 has no text, so the check of the output fails.
- `ExportsCodec` has the new member `"date"`. The generator gives the codec to a `Date` in an input and in an output, also in a list, a record and a union. A function that took a `Date` has a procedure now, and an export with another reason for its exemption keeps it.
- `collections.dateCompare` compares two dates that come as texts.
- `sqlite.quarantine` takes its option `now` as a text. The wrap marks the procedure as destructive and not idempotent. A host with a root refuses it, because its option `folder` can name any folder.

A patch: the rule for 0.x gives a PATCH for a new feature.
