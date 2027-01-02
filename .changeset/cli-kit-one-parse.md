---
"@procedures/cli-kit": patch
---

A command reads its input with the schema one time.

- The program examined the input with the schema, and sent the result to the client. The procedure read it with the same schema again, so a transform had effect two times or gave an error.
- The client gets the input of the command line. The program uses its own result only for the error text and for the hook `format`.

PATCH: a repair, before 1.0.0.
