---
"@procedures/gh": patch
---

The installation tokens of a GitHub App: `installationTokenRequest` (it needs at least one repository and one permission), `extractInstallationToken`, `createInstallationToken`, `repositoryInstallationRequest`, `extractInstallationId` and `installationTokenGood`. The new entry `@procedures/gh/app-token/node` signs the JWT of the App with RS256 (`signAppJwt`, `appJwtClaims`).
