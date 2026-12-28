# Changesets

A changeset records a change to the published packages and the version step that it needs. To add one, start `pnpm changeset` and answer the questions. The release workflow reads the changesets, sets the versions and writes the change logs.

- Each package has a version of its own. Name only the packages that change, and each package whose public API the change breaks.
- For a break of `@procedures/client`, name only the client. `pnpm version:packages` adds each package that needs it.
- `pnpm release:plan` prints the next version of each package. Make a version commit with `pnpm version:packages`, not with `changeset version`.
- `held-packages.json` names the packages that no release publishes, with the reason. They are private, and they get versions as the other packages do.
- The other private packages (`site`, `documentation` and the repository tool) get no version and no change log.

[RELEASE.md](../packages/documentation/RELEASE.md) tells how to publish.
