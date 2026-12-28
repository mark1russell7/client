# @procedures/better-auth

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [d00f877]
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- a631fca: The diagnostics of these packages are log records with the trace context, and they do not go to the console.
  
  - `@procedures/shell`, `@procedures/peer`, `@procedures/mcp`, `@procedures/mcp-server`, `@procedures/lib` and `@procedures/better-auth` give their diagnostics to `diagnostics()` of `@mark1russell7/otel-ts/log`. A program with no logger provider gets no line.
  - The default of `warn` of `SessionPrincipals` is a log record of the severity WARN.
  - `lib.rename` gives its progress as log records. The first and the last record have the severity INFO.
  - The servers and `mark` write their lines for a person through the printer of `@mark1russell7/text/print`. The printer hides each known form of a token.
  - `mark --verbose` writes its lines about the load of the packages to stderr. Before, some lines went to stdout.
  - The debug line of the MCP server with its configuration does not show the token of the HTTP endpoint.
  
  A patch: no export and no type changes.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- 20898a9: The single sign-on of an organization with one OpenID Connect provider: `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_EMAIL_DOMAINS` and `OIDC_NAME`. The provider signs in only the persons of the named email domains. PATCH: a new optional setting before 1.0.0.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [a87cdda]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1

## 0.47.0

### Patch Changes

- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0

## 0.35.1

### Patch Changes

- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0

## 0.34.0

### Patch Changes

- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7

## 0.27.6

### Patch Changes

- d322bef: Fixes for the findings of the first code scan (roadmap O54).
  
  PATCH: bug fixes. A caller that used the documented behavior sees no change.
  
  - The route of `HttpServerTransport` now matches each character of `basePath` only as itself. Before, the route escaped only `/`, so a backslash or another special character of a regular expression in the base path changed the paths that the route took, and a parenthesis made the constructor throw. The test in `route.test.ts` pins this.
  - `betterAuthHandler()` and `createBrowserAuth()` of `@procedures/better-auth` remove the slashes at the end of `basePath` and `baseURL` with a loop, not with a regular expression. A long base path now takes linear time.
  - `@procedures/llm` removes the slashes at the end of `baseUrl` with a loop. `parseAnswer()` removes a code fence around the answer with a small parser, not with a regular expression. The results for each valid answer stay the same, and a long answer now takes linear time.
  - `mark` reads a number and a negative number with regular expressions that have one match for each text. The numbers that `mark` takes stay the same, and a long run of digits now takes linear time.
  - `procedure.new` of `@procedures/procedure` escapes each special character of a variable name in its search for the array of the procedures. It reads the names of an import without a regular expression that takes polynomial time on a long run of spaces.
  - The lockfile now resolves `zod` 4.6.7 and `body-parser` 2.4.0 (through `express`), which fix two published advisories. The dependency ranges do not change.
- Updated dependencies [d322bef]
  - @procedures/client@0.27.6

## 0.27.5

### Patch Changes

- @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4

## 0.27.3

### Patch Changes

- @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0

## 0.14.1

### Patch Changes

- fc968f6: Fixed: `@procedures/geo`, `@procedures/ics` and `@procedures/splay` import `@procedures/client/browser`, not the root of `@procedures/client` (CLI-39). The root also exports `HttpServerTransport`, which imports `http`. Thus a browser build with Vite found `http` and gave a warning. The exports of the packages do not change.
  
  New: each package that operates in a browser names its browser entries in the field `client.browser` of its `package.json`. A CI check bundles each of these entries for a browser with esbuild. The check fails when an import reaches a Node built-in, with or without the prefix `node:`. The root of `@procedures/client` joins the check after CLI-6. `@procedures/splay` joins it when `splay.bridge.info` reads its version without `node:fs/promises`.
- e091108: New: credentialed CORS for the auth routes, from the trusted origins of the host (CLI-49). The handler of Better Auth sends no CORS headers, so a page on another origin got no session and failed POST requests. `betterAuthHandler(auth, { allowedOrigins })` gives the Node handler of the auth routes with credentialed CORS. `betterAuthFace(auth)` gives it as a face of a procedures host, with `browser.allowedOrigins` of the host policy. Thus one list of trusted origins drives `procedureHandler` and the auth routes. A response for a trusted origin names that one origin, with `Access-Control-Allow-Credentials: true` and `Vary: Origin`. The handler answers each preflight. An origin that is not trusted gets no CORS header. The CORS is `credentialedCors()` of `@procedures/client/node`, on the CORS code of `procedureHandler`. It refuses `"*"` (CSRF). The new option `crossSiteCookies` of the configuration (`AUTH_CROSS_SITE_COOKIES=1`) gives the cookies `SameSite=None` and `Secure` for a page on another site. Without the new functions and options, nothing changes.
- 66ab24c: New: the requests of the auth face go through the request tracking of the procedures host (CLI-54). Before, `betterAuthFace()` served its routes outside the tracking, so the stop of the host could cut a sign-in after Better Auth wrote the session and before the answer. The context of each face of `createProcedureHost()` now has `track`: a function that does the work of one HTTP request through `life.request`, on the route `<face> <key>` of the controller of the host. Thus the route pattern of the face (`auth *`) applies. A request after the stop of the intake gets 503, the drain waits for a request in flight, and the readiness of the controller applies. `httpTracker()` gives this function, and `betterAuthHandler()` has the new option `track`. A preflight does not go through the tracking. Without a service, each request starts directly, as before.
- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2

## 0.13.1

### Patch Changes

- 746dee6: New: the browser entry `@procedures/better-auth/browser`. `createBrowserAuth({ baseURL })` gives the calls of a page to the auth routes: the session, the sign-in with a provider, the sign-out, the passkeys, and the sign-in with a password on a test server. It has no framework. The passkeys load `@simplewebauthn/browser` only when they operate.
- @procedures/client@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2

## 0.12.1

### Patch Changes

- 06291ae: New package `@procedures/better-auth`: the sign-in of a procedures server with Better Auth over MongoDB (GitHub, Google, passkeys and the organizations as groups), and the request hook `betterAuthPrincipalOf`. The hook gives the principal of a session cookie or of an agent token. The agent can act for a user when the `actAs` policy permits it. A request without a user is refused, unless the option `anonymous` gives its narrowing. `betterAuthConfig` reads the environment, `createBetterAuth` makes the server, and `SessionPrincipals` gives the user of a session with a short memo.
- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
