---
"@procedures/mcp-server": minor
---

`@procedures/mcp-server` has no dependency now: its files have the code of the packages that they need, with the license texts in `dist/THIRD-PARTY-NOTICES.txt`. The bin `procedures-mcp` has its server in one file, so a first start with npx installs one package in place of 124. `dist/bundle.json` names the packages whose code is in the files.

This is a breaking change for an install of the library:

- `@procedures/client` is now an optional peer dependency. npm does not install it for you: add it to your project, as the README tells.
- `@modelcontextprotocol/sdk` and `@procedures/mcp` are optional peer dependencies, only for their types. Add them to the `devDependencies` of a TypeScript project that uses the types of the host.
- A program that imports `@modelcontextprotocol/sdk`, `zod` or another old dependency of this package must declare it.
