# The JSON Schema Test Suite

This folder holds a part of the official JSON Schema Test Suite. The test `src/schema.suite.test.ts` starts each test case of draft 2020-12 in it.

| Item | Value |
| --- | --- |
| Source | [json-schema-org/JSON-Schema-Test-Suite](https://github.com/json-schema-org/JSON-Schema-Test-Suite) |
| Commit | `e2a68a15cd490750fd6b95e604e4054d7d978d1f`, the branch `main` on 2026-12-07 |
| License | MIT. The file `LICENSE` is the license of the suite. |

## The files

At this commit, the suite has no folder `draft2020-12`. The folder `validation/tests` holds the test cases of all drafts. The field `compatibility` of a test case names its drafts. The test file reads this field with the algorithm of the README of the suite.

The folder `tests` holds each file of `validation/tests` that has a test case for draft 2020-12. These files are not in it:

- The files with no test case for draft 2020-12, for example `id-legacy.json`.
- The folder `proposals`. A proposal is not a part of draft 2020-12.
- The files of `SKIP_FILES` in the test file. Each entry gives the reason.

The test file also skips each test case of `SKIP_TAGS` and `SKIP_CASES`. Each entry gives the reason. Vitest shows each skipped test case with its reason.

## Update

1. Get the suite at a newer commit.
2. Copy each file of `validation/tests` that has a test case for draft 2020-12 to `tests`. Keep the folder `optional`.
3. Remove the files of `SKIP_FILES`.
4. Write the new commit in this file.
5. Start the tests. A new failure is a fault of the checker, or a new entry of a skip list with its reason.
