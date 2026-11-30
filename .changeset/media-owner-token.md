---
"@procedures/media": minor
---

`@procedures/media` binds each upload to its owner. A name of a document is not a secret, so the procedures do not trust it as one.

- `media.put` gives an owner token. For a new name, the store takes the `token` of the input, or makes 32 random bytes in hex.
- `media.chunk`, `media.status` and `media.want` take the field `token`. A document with an owner needs it. A put that replaces the document needs it too.
- A wrong or missing token gives the new code `NOT_OWNER`. An unknown name gives the same code, so the answer does not tell if a name exists.
- The store of `./store` keeps only the SHA-256 of a token. Each owner has its own upload of a file, so a bad chunk drops only the parts of its owner.
- `media.read` does not change. The host guards it.
- `uploadMedia` sends the token on each call. Its option `token` resumes an upload in a new process, and its result gives the token. The root and `./upload` export `createOwnerToken`. The root exports `isOwnerToken`.
- A document of an earlier version has no owner. It takes calls with no token until its next put.

The version is a MINOR: before 1.0.0, a breaking change raises MINOR. A caller that sends no token gets `NOT_OWNER` for a new document. The store of `./store` gives `NOT_OWNER` in place of `NO_DOCUMENT` and `NO_UPLOAD`. A host with its own `MediaStore` gets the token as a new last argument.

Migration:

- A client that uses `uploadMedia` changes nothing. To resume after a restart, make a token with `createOwnerToken()`, keep it, and give it as `token`.
- A client that calls the procedures directly keeps the `token` of the answer of `media.put`, and sends it with each `media.chunk`, `media.status` and `media.want`.
- A client that acts on `NO_DOCUMENT` or `NO_UPLOAD` acts on `NOT_OWNER`.
- A host with its own `MediaStore` reads the new argument `token` of `putDocument`, `putChunk` and `status`, and gives `token` in the answer of `putDocument`.
