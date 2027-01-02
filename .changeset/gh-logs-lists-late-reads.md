---
"@procedures/gh": patch
---

`@procedures/gh` reads logs, lists and late answers with fewer gaps.

- The text of a log line has no byte order mark and no control sequence of a terminal.
- `outputLines` and the steps of a log take a group as an echo only when it has the form of the runner. The start of a group ends the group before it.
- `ghLogAnswers` is the reader with a memory: it asks for the escape option one time.
- A list with a `total_count` is read to its count, also when GitHub gives fewer items on a page.
- One late read has a limit of 30 seconds, and `readLimitMs` changes it. A closed pull request is `closed` also when it has a merge value.
- `readCommitPulls` reads all the pages. A list with an entry that it cannot read is no answer.
- The entry `/incidents` loads the HTTP client only for the default send.

PATCH: additions and repairs, before 1.0.0.
