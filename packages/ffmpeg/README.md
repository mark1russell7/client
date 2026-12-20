# @procedures/ffmpeg

[![npm](https://img.shields.io/npm/v/@procedures/ffmpeg?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/ffmpeg)

The programs `ffmpeg` and `ffprobe` as typed procedures. Each procedure starts its program with argv, not through a shell. A probe gives the streams of a file as data.

## Install

```bash
pnpm add @procedures/ffmpeg @procedures/client
```

A host registers the procedures with `createRegistry(ffmpegModule)`, or with `import "@procedures/ffmpeg/register"` for the global registry. The package root and `./module` register nothing. The host must have FFmpeg.

## Procedures

| Procedure | Program | Effects |
| --- | --- | --- |
| `ffmpeg.convert` | `ffmpeg` | reads `fs`, writes `fs` and `process` |
| `ffmpeg.probe` | `ffprobe` | reads `fs`, idempotent |
| `ffmpeg.version` | `ffmpeg -version` | reads `process`, idempotent |

`ffmpeg.convert` takes a list of inputs, the filters, the codecs and one output file. It keeps an output file that exists, unless the input has `overwrite: true`.

Each file is a local path. The procedures refuse a file that starts with `-` or that has a URL scheme, for example `http:` or `pipe:`. A filter or a playlist can still name a file, so a root of the files refuses each procedure.

## Example

```ts
await client.exec(["ffmpeg", "convert"], {
  inputs: [{ file: "frames/f%04d.png", framerate: 25 }],
  videoFilter: "scale=640:-1:flags=lanczos",
  output: "hero.gif",
  overwrite: true,
});
const { streams } = await client.exec(["ffmpeg", "probe"], { file: "hero.gif", countFrames: true });
```

## The programs

The programs come from the host, not from the input. The procedures use the `ffmpeg` and `ffprobe` options of `createFfmpegModule()`. Then they use the variables `FFMPEG_EXE` and `FFPROBE_EXE`, the install paths and the `PATH`.

## Observability

Each run has a span of kind CLIENT in the trace of the procedure call, for example `ffmpeg convert`. Each run also gives a point of the histogram `procedure.cli.duration`. Each failure gives a log record in the trace. No span, point or record has a file, a filter or the output.

## Tests

The parser tests use fixtures in the JSON format of FFmpeg 6. A person wrote these fixtures, so they are not the output of a real run. The other tests use the fake shell of `@procedures/shell/testing`. No test starts the real programs.
