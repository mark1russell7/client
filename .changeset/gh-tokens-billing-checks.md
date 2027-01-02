---
"@procedures/gh": patch
---

`@procedures/gh` reads tokens, budgets, calls and checks with fewer wrong answers.

- `requestInstallationToken` throws an `InstallationTokenError` with the status and the message of GitHub. `createInstallationToken` is deprecated, because it gives `undefined` with no reason.
- `installationTokenGrant` gives the grant function for a token store.
- A request of an installation token takes the access `admin`, and the signer takes each form of a client ID.
- A login of a managed user, which has an underscore, is a valid login in each request.
- `readOrganizationBudgets` reads all the pages of the budgets.
- `urlTemplate` gives the name of a path of the API with no id, and a call that throws writes its WARN record.
- `newestState` and the check readers tell a state that they do not know, and take the newest result of a check.

PATCH: additions and repairs, before 1.0.0.
