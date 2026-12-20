# @procedures/proxy

[![npm](https://img.shields.io/npm/v/@procedures/proxy?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/proxy)

The functions of [`@mark1russell7/rigor-proxy`](https://www.npmjs.com/package/@mark1russell7/rigor-proxy) as procedures: the reads of HTTP heads and WebSocket frames. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/proxy @procedures/client
```

A host registers the procedures with `createRegistry(proxyModule)`, or with `import "@procedures/proxy/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 2 procedures in the namespace `proxy`.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

Each procedure has no effects. A procedure cannot start a fault proxy: `startFaultProxy` takes a function.

The input of `readHttpHead` and of `webSocketFrameLength` is an HTTP response. The procedure makes its bytes with `answerBytes`.

`proxyManifest` gives the names, the schemas and the effects of each procedure.

## The functions with no procedure

12 functions of the library have no procedure. The manifest gives each one with its reason:

| Function | Reason | The cause |
| --- | --- | --- |
| `answerBytes` | `output-not-json` | The result is bytes. |
| `applierOf` | `output-not-json` | The result is an applier with the method `push`. |
| `chunkFramer` | `output-not-json` | The result is a framer with the method `push`. |
| `connectionOf` | `output-not-json` | The result is a connection with the method `read`. |
| `encodeWebSocketFrame` | `input-not-json` | The mask and the result are bytes. |
| `frameLinkOf` | `input-not-json` | It needs a clock with the method `now`. |
| `httpFramers` | `output-not-json` | The result is two framers with the method `push`. |
| `readWebSocketFrame` | `output-not-json` | The mask of the frame is bytes. |
| `splitBytes` | `output-not-json` | The result is bytes. |
| `startFaultProxy` | `function-parameter` | It needs the function `framers`, which makes the framers of each connection. |
| `tcpFramers` | `output-not-json` | The result is two framers with the method `push`. |
| `webSocketFramer` | `output-not-json` | The result is a framer with the method `push`. |

## Update the manifest

After an update of `@mark1russell7/rigor-proxy`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package proxy
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
