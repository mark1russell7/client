---
"@procedures/json": minor
---

The YAML procedures keep each value, or they tell of the change.

`yaml.parse`:

- Two keys of a map with the same text are now an error, for example `1` and `"1"`. Before, the first value went away with no message.
- A key that is not a string has its text in the document. `3.10` stays `3.10`, and before it was `3.1`.
- The output has the field `warnings` for a value that JSON cannot keep: an integer with too many digits, a tag such as `!Ref`, an unknown directive, or the directive `%YAML 1.1`. `parseYaml` has the option `onWarning`.

`yaml.stringify`:

- A control character, U+0085, U+FFFE or a tab is an escape in double quotes, so a YAML 1.1 reader reads the same value.
- A number with an exponent has a point: `1.0e+21`. Before, the text was `1e+21`, which PyYAML reads as a string.
- A long text stays the same at each depth and each line width. Before, a deep text could get one more line break.
- A long text at the root can have `---` or `...`. Before, a fold could put such a word at the start of a line, where it ends the document.

Each procedure takes a value that has one object at two places. Before, the error told that the object refers to itself. A real cycle is still an error, and so is a value whose shared parts have more than 1,000,000 values in a copy.

MINOR: a breaking change before 1.0.0. To migrate:

- Does your code read a key that was a number, for example `3.1` for `3.10` or `511` for `0o777`? Read the text of the document.
- Does a text have two equal keys, for example `1` and `"1"`? Remove one of them.
