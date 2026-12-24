# Changesets

A changeset records a change to the published packages and the version step that it needs. To add one, start `pnpm changeset` and answer the questions. The release workflow reads the changesets, sets the versions and writes the change logs.

- The public packages have one version together. The `fixed` group of `config.json` names each one.
- A new public package must go into the `fixed` group. `node scripts/check-packages.ts` fails when one is missing.
- `held-packages.json` names the packages that no release publishes, with the reason. They are private, and they keep the version of the group.
- The other private packages (`site`, `documentation` and the repository tool) get no version and no change log.

[RELEASE.md](../packages/documentation/RELEASE.md) tells how to publish.
