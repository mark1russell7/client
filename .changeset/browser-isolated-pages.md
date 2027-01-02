---
"@procedures/browser": minor
---

This release has breaking changes. Each page of a browser session has its own cookies and its own storage. Before, the pages of one session shared them.

Migration: give `sharedStorage: true` to `openBrowserSession` or `withBrowserSession` when one page needs the login of a page before it.

Consumers: no package of this repository shares a login between the pages of a session.
