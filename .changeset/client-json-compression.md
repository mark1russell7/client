---
"@procedures/client": patch
---

`procedureHandler` of `@procedures/client/node` compresses its JSON answers. A JSON body of 1 KiB or more goes with `br` (quality 4) or `gzip` (level 6) when the `Accept-Encoding` header of the request accepts one of them. The largest q value wins, `br` wins a tie, and a coding with `q=0` is refused.

The answer has `Content-Encoding`, the compressed length in `Content-Length` and `Vary: Accept-Encoding`. The compressor of `node:zlib` operates on the thread pool of libuv, so a large body does not stop the event loop. An NDJSON stream goes without compression.

The new option `compression` changes `minBytes`, `codings` and `compressor`, and `compression: false` turns the compression off. The handler code loads no Node module: the new function `zlibCompressor({ brotliQuality, gzipLevel })` gives the compressor of Node, and another runtime gives its own `Compressor`. The new function `contentCodingOf(header)` gives the coding that a header accepts.

Each JSON answer of 1 KiB or more records its compression ratio and its coding in the histogram `procedure.http.response.compression_ratio`. The Express shim `HttpServerTransport` keeps the JSON answer of Express. The `httpFace()` of `@procedures/peer` takes the same option. A patch, as the rule for 0.x gives for a new feature.
