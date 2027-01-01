# @procedures/fs

[![npm](https://img.shields.io/npm/v/@procedures/fs?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/fs)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22+-green.svg)](https://nodejs.org/)

File system operations as RPC procedures. Read, write, copy, move, glob files and directories via `client.call()`.

## Overview

`client-fs` provides comprehensive file system access through the client procedure ecosystem with:
- **File operations**: Read, write, stat, exists, remove
- **Directory operations**: Create, list, copy, move
- **Pattern matching**: Glob file search with one match rule for each option
- **JSON utilities**: Read and parse JSON files
- **Zod validation**: Runtime type safety on all inputs

The package has 15 procedures. Its register entry (`import "@procedures/fs/register"`) registers them:
`fs.read`, `fs.write`, `fs.exists`, `fs.stat`, `fs.mkdir`, `fs.rm`, `fs.readdir`, `fs.copy`, `fs.move`, `fs.glob`, `fs.read.json`, `fs.write.json`, `fs.hash`, `fs.temp`, `fs.watch`

## Architecture

```mermaid
graph TB
    subgraph "Client Ecosystem"
        Client["@procedures/client"]
        Registry["Procedure Registry"]
    end

    subgraph "client-fs Package"
        Register["register.ts<br/>(Auto-registers procedures)"]
        Types["types.ts<br/>(Zod Schemas + Types)"]

        subgraph "Procedure Categories"
            FileOps["File Operations<br/>read, write, exists, stat, rm"]
            DirOps["Directory Operations<br/>mkdir, readdir, copy, move"]
            PatternOps["Pattern Operations<br/>glob, read.json"]
        end
    end

    subgraph "Node.js Modules"
        NodeFs["node:fs/promises"]
        NodePath["node:path"]
        NodeGlob["@mark1russell7/files<br/>(the match of a pattern)"]
    end

    subgraph "File System"
        FS["Local File System"]
    end

    Register --> Client
    Register --> Registry

    FileOps --> NodeFs
    DirOps --> NodeFs
    PatternOps --> NodeGlob

    NodeFs --> NodePath
    NodeFs --> FS
    NodeGlob --> FS

    Types -.validates.-> FileOps
    Types -.validates.-> DirOps
    Types -.validates.-> PatternOps

    style Register fill:#e1f5ff
    style Types fill:#f0f0f0
```

### Package Dependency Flow

```mermaid
graph LR
    App["Your Application"]
    ClientFs["@procedures/fs"]
    Client["@procedures/client"]
    Zod["zod"]
    NodeModules["node:fs/promises"]

    App --> ClientFs
    ClientFs --> Client
    ClientFs --> Zod
    ClientFs --> NodeModules

    App -.client.call.-> Client
    Client -.executes.-> ClientFs
    ClientFs -.validates.-> Zod
    ClientFs -.file ops.-> NodeModules
```

## Installation

```bash
npm install @procedures/fs
```

Since 0.2.0, an import of the package registers nothing. To register its procedures in the global registry:

```ts
import "@procedures/fs/register";
```

## Confine the paths to a root

A host can give the file procedures a root folder. Then each path of each input must be in the root.

```ts
import { createRegistry } from "@procedures/client";
import { createFsModule } from "@procedures/fs/module";
import { bundleDevModule } from "@procedures/bundle-dev/module";

// The module with the root comes first: it replaces the fsModule that the bundle requires
const registry = createRegistry(createFsModule({ root: "/work/project" }), bundleDevModule);
```

`registerFsProcedures(registry, { root })` registers the procedures with the root in one registry.

A host that has a registry already starts `confineToRoot(registry, root)`. The function confines each procedure of the registry, and it adds no procedure:

```ts
import { confineToRoot } from "@procedures/fs/module";

const { root, fs, confined, programs, refused, unchanged } = confineToRoot(registry, "/work/project");
```

- Each `fs.*` procedure gets the handler of `createFsModule({ root })`.
- Each other procedure gets the decision of `rootDecisionOf(procedure)`. The decision reads the rules of `metadata.fsRoot`, or the effects of a procedure without rules.
- A confined procedure gets each path of its rules in the root. A procedure that the root cannot confine gives `FORBIDDEN` with the reason `outside-root`, as a path outside the root does.
- A program reads a `..` after a symlink from the target of the symlink. `confineToRoot()` refuses such a name when the check reads another path.
- The handler of a confined procedure and of a program procedure gets the root in `ctx.fsRoot`. A procedure that starts a program uses it to keep the program in the root, as `git.*` does.
- A nested call of another procedure finds the new handler in the registry. Thus `lib.scan`, which calls `fs.readdir`, reads only the folders in the root.
- The root must be a folder that exists. Otherwise the function throws, and the host does not start.
- An `fs.*` procedure of another package is an error, because the root cannot confine it. Rules that are not correct are an error too. The function changes nothing when it throws.
- The hosts use this function: `mark --fs-root <folder>`, `procedure-server --fs-root <folder>` and `MCP_FS_ROOT` of the MCP server.

`confineFsProcedures(registry, root)` changes only the `fs.*` procedures. It is deprecated: use `confineToRoot()`.

The rules, the default for a procedure without rules, and the table of the procedures of this repository are in [CAPABILITIES-2026-10.md](../documentation/CAPABILITIES-2026-10.md#the-root-of-the-files-roadmap-r33).

### The rules for other packages

The entry `@procedures/fs/root` has the rules of the root without the procedures. A package that confines its own paths imports them. `@procedures/archive` uses them for `createArchiveModule({ root })`.

| Export | What it gives |
| --- | --- |
| `resolveRoot()` | The root with its real path. |
| `inRoot()` | The absolute path of an input. A path outside the root is an error. |
| `entryInRoot()` | The same for an entry that a call removes, moves or replaces. It refuses the root itself. |
| `isInside()`, `isSamePath()`, `isOtherShare()` | The comparison of two absolute paths, with no read of the disk. |
| `realPathOf()`, `realPathIsInside()` | The real path of a path, and the check of it, also for a path that does not exist. |
| `outsideRoot()`, `isOutsideRoot()`, `OUTSIDE_ROOT` | The error of a path outside the root, the check of an error, and its reason. |
| `holdRoot()`, `holdRoots()`, `DEFAULT_ROOT_WAIT_MS` | The hold of one root, the hold of a list of places, and the default limit of a wait. |

### Rules

- A relative path starts at the root, not at the working folder of the process.
- An absolute path in the root is correct.
- The procedures refuse a path outside the root. The error has the code `FORBIDDEN` and the reason `outside-root`. A server sends the reason in the metadata key `reason`.
- These paths are outside the root: a path that goes up with `..`, an absolute path in another folder and a path on another drive.
- The procedures refuse a symlink or a junction that goes out of the root. The check uses the real path of the input (`fs.realpath`).
- For a path that does not exist, the check uses the real path of the nearest folder above it. Thus a write or `fs.mkdir` cannot go out of the root through a symlinked folder.
- The check follows a symlink to its target, also when the target does not exist, because a write follows the symlink too.
- Each path input of each procedure gets the check: `path`, `src`, `dest` and the `cwd` of `fs.glob`.
- `fs.glob` refuses an absolute pattern, a pattern that starts with a drive and a pattern with a `..` segment.
- The search of `fs.glob` opens no folder outside the root. The names before the first wildcard can go through a symlink in the root. A wildcard and a brace group do not enter a symlink.
- `fs.glob` leaves out a symlink that goes out of the root, and a symlink that has no real path.
- `fs.rm`, `fs.move` and the destination of `fs.copy` refuse the root itself: `.`, an empty path, `sub/..` and the absolute path of the root. `fs.write.json` refuses it too.
- `fs.rm`, `fs.move` and the destination of `fs.copy` refuse a symlink outside the root, also when it goes into the root.
- `fs.rm` can remove a symlink in the root that goes out of the root, because a delete does not open the target. The target stays.
- With a root, the procedures read `..` as text, before the system sees the path. Thus `a/b/..` is `a`, also when `a/b` is a file or does not exist. `fs.rm` of `a/b/..` then removes `a`.
- `fs.watch` gives no change of a place outside the root that a symlink goes to. With `recursive`, it also does not tell that such a symlink is new.
- `fs.readdir` with `includeStats` gives no stats for an entry that goes out of the root.
- The procedures get the absolute path, so the paths of the output are absolute.
- On Windows, the check ignores the case of the letters, and `/` and `\` are equal.
- A relative root starts at the working folder of the process when `createFsModule()` starts.
- If the root does not exist, each procedure fails with the code `ENOENT`.
- Without a root, the procedures operate on each path as before. `createFsModule()` gives `fsModule`.

### The hold of the root

The check of a path and its operation start in one hold of the root. The hold keeps the links of the root the same between the two steps, for the calls of one process.

- `fs.copy` and `fs.move` can move a link, so they have the root alone. The other procedures share the root.
- The hold covers one tree: the root, the folders in it, and the symlinks that its path goes through. Calls of two different folders do not wait for each other.
- `fs.read`, `fs.read.json` and `fs.hash` hold the root only until the file is open. A slow read thus does not stop the other calls.
- A wait for the root has a limit. At the limit, the call gives an `InvocationError` with the code `TIMEOUT`.
- The default limit is 60,000 milliseconds. Set another limit with the option `waitMs` of `createFsModule()` or `confineToRoot()`. With `waitMs: 0`, a call does not wait.
- The calls that wait start in the order of their calls. A call that needs the root alone also stops the later calls of the same folder.
- The abort of the signal of a call stops its wait. The call then gives the code `ABORTED`, and it changes nothing.
- A nested call starts in the hold of its caller, and the hold stays until the last nested call ends.
- Two loaded copies of this package in one process share the hold.

```ts
import { confineToRoot, createFsModule } from "@procedures/fs/module";

const files = createFsModule({ root: "/work/project", waitMs: 5_000 });
const result = confineToRoot(registry, "/work/project", { waitMs: 5_000 });
```

Another package takes the hold with `holdRoot(root, mode, work, options)` of `@procedures/fs/root`. The `mode` is `shared`, or `exclusive` for work that can make a link.

Each hold gives a measurement of the histogram `procedure.root_hold.wait.duration`, with the mode and the end of the wait. Each wait also gives a span `root_hold.wait`. They hold no path.

### Limits

- The check and the operation are two steps. The check does not see a symlink that another process changes between the two steps.
- A path in the root can go through a folder outside the root and back into the root. The hold does not cover the links in that other folder.
- `createFsModule({ root })` and `confineFsProcedures()` confine only the `fs.*` procedures and their nested calls. `confineToRoot()` also confines or refuses the other procedures.
- The root does not replace the permissions of the operating system.

## The limits of a host

A caller selects how much one call reads. A host with callers that it does not trust sets its own limits with the option `limits`. The smaller of the two limits applies.

```ts
import { confineToRoot, createFsModule } from "@procedures/fs/module";

const limits = { readBytes: 4 * 1024 * 1024, hashBytes: 1024 ** 3, writeBytes: 4 * 1024 * 1024, entries: 50_000 };
const files = createFsModule({ root: "/work/project", limits });
const result = confineToRoot(registry, "/work/project", { limits });
```

| Limit of the host | Procedures | Limit of the caller | Code of a call over the limit |
| --- | --- | --- | --- |
| `readBytes` | `fs.read`, `fs.read.json` | `maxBytes` (default 16 MiB) | `ERR_FS_FILE_TOO_LARGE` |
| `hashBytes` | `fs.hash` | `maxBytes` | `ERR_FS_FILE_TOO_LARGE` |
| `writeBytes` | `fs.write`, `fs.write.json` | None | `ERR_FS_CONTENT_TOO_LARGE` |
| `entries` | `fs.readdir`, `fs.glob` | `maxEntries` | `ERR_FS_TOO_MANY_ENTRIES` |

- The option `limits` operates with and without a root. A limit that is absent does not apply.
- A nested call of another procedure has the same limits.
- A limit that is not an integer of 0 or more, or that has an unknown name, is an error at the start of the host.

## The inputs and the types

An input drops a field that it does not know, for example `recursiv`. **Deprecated:** a later version refuses such a field with the code `VALIDATION_ERROR`. Give each call only the fields of its input.

The entry `@procedures/fs/types` has the input type, the output type and the schema of each procedure, with the prefix `Fs`. It registers nothing. A handler of another package gives its client the type `FsClient`:

```ts
import type { FsClient } from "@procedures/fs/types";

const files: FsClient = ctx.client;
const { content } = await files.call(["fs", "read"], { path, allowMissing: true }); // string | null
```

A wrong path, a wrong field and a wrong use of an output do not compile.

## The telemetry of an error

The message of a file error has the path, and the message of a JSON error has a part of the content. The caller gets that message. The spans, the metrics and the log records get only the name and the code of the error, for example `ENOENT`.

The caller on the other side of a transport gets the mark with the error, so its telemetry has no path too. `withPrivateMessage()` of `@procedures/client` sets the mark.

## The stop of a call

Each file procedure ends at the abort of the signal of its call. The error has the code `ABORTED`. When a time limit stopped the signal, the code is `TIMEOUT`. The stream of `fs.watch` ends without an error.

- The caller gets the answer at the abort, also when the file system gives no answer.
- An operation that the system started continues to its end, because Node.js cannot stop it. The call starts no new operation after the abort.
- The call keeps the hold of its root until that operation ends.
- A long work stops between two parts: a read, a hash, a walk, a copy or a delete of a folder. A stopped delete leaves the other entries. A stopped copy or move removes its part, and the destination stays as it was.
- A stopped `fs.write` can leave a part of the content. `fs.write.json` leaves the old file or the new file.
- A search of `fs.glob` stops between two entries, or between two ignore patterns. It lets the other work of the process run each 10 milliseconds, so the abort arrives.

## A pipe, a socket and a device

The open of a pipe waits for its other side, and Node.js cannot stop that wait. Thus the procedures refuse such a path at once, with the code `ERR_FS_NOT_A_FILE`:

- `fs.read`, `fs.read.json`, `fs.hash` and the source of `fs.copy` refuse a pipe, a socket and a device.
- `fs.write` refuses a pipe and a socket. It accepts a device, for example `/dev/null`.
- The destination of `fs.copy` and `fs.move` refuses a pipe, a socket and a device.
- `fs.copy` and `fs.move` do not follow a symlink, so a symlink to a pipe is a correct source and a correct destination.

## File helpers

The entry `@procedures/fs/files` has helpers for the files of an app: the atomic write, the NDJSON tail heal, the keyed lock and the edit. They are not procedures, and an import of the entry registers nothing. The package root exports them too.

### `writeFileAtomic(path, data, options?)` and `writeFileAtomicSync(path, data, options?)`

The function writes a temporary file next to the target, flushes it to the disk and renames it over the target. A reader sees the old file or the whole new file.

```ts
import { writeFileAtomic, writeFileAtomicSync } from "@procedures/fs/files";

await writeFileAtomic("./state.json", JSON.stringify(state));
writeFileAtomicSync("./meta.json", JSON.stringify(meta));
```

- After a failure, the function removes the temporary file.
- The file keeps the permissions of the target. The option `mode` sets other permissions.
- When the group and the others cannot read the final file, the temporary file gets `0o600` before the data. Windows ignores most of the mode.
- On Windows, an open handle of the target blocks the rename. The function tries again for `renameRetryMs` (2000 by default).
- `writeFileAtomicSync()` does the same steps. On Windows, a locked target blocks the thread for `renameRetryMs` at most.

The temporary file is in the folder of the target. Its default name is `.<name>.<16 hex digits>.tmp`. The `<name>` is the first 32 characters of the name of the target. A crash between the write and the rename leaves this file. For a `.env` file, add the pattern `..env.*.tmp` to `.gitignore`.

The option `tempName` gives a name of your own. The function gives it the absolute path of the target. A name with `/` or `\` is a `TypeError` with the code `ERR_INVALID_ARG_VALUE`. The name of a file that exists gives the error `EEXIST`.

```ts
await writeFileAtomic("./.env", text, { tempName: (target) => `${basename(target)}.${process.pid}.tmp` });
```

### `healNdjsonTail(path, options?)` and `healNdjsonTailSync(path, options?)`

The function repairs the end of an append-only NDJSON file after a crash. Start it before the next append.

```ts
import { healNdjsonTail, healNdjsonTailSync } from "@procedures/fs/files";

const { action, bytes } = await healNdjsonTail("./events.ndjson");
// "none", "truncated" (a part of a line is cut off) or "newline" (a complete record gets its newline)

const { lastLine } = healNdjsonTailSync("./chat.ndjson", { lastLine: true });
const nextSeq = lastLine === undefined ? 0 : JSON.parse(lastLine).seq + 1;
```

- The function reads only the last line, from the end of the file, up to `maxLineBytes` (16 MiB by default).
- A missing file and an empty file get no change.
- With `lastLine: true`, the result has `lastLine`: the last complete line after the repair, without its newline. It is `undefined` when the file has no complete line.
- Without `lastLine`, the function reads one byte of a file that ends in a newline. With `lastLine`, it also reads the last line.
- `healNdjsonTailSync()` makes the same repairs, with the same options, the same result and the same errors.

A last line that is longer than `maxLineBytes` stops the function, and the file does not change. The error is a `RangeError` with the code `ERR_NDJSON_LINE_TOO_LONG`, also the export `NDJSON_LINE_TOO_LONG`. Its fields `lineBytes`, `maxLineBytes` and `path` give the length, the limit and the file.

```text
A line at the end of ./ledger.ndjson has 15728640 bytes, more than the limit maxLineBytes (1048576 bytes). Set the option maxLineBytes to 15728640 or more, or to Infinity for no limit. The file did not change.
```

The function does not cut or skip a long line, because that removes data from the file. For records of more than 16 MiB, set a larger `maxLineBytes`. The value `Infinity` turns the limit off. Then the function keeps all of the last line in memory.

### `withLock(key, fn, options?)` and `KeyedLock`

One caller at a time holds a key in the process. The other callers wait in the order of their calls. With `ifHeld: "skip"`, the call does not start `fn` when the key has a holder.

```ts
import { withLock } from "@procedures/fs/files";

const report = await withLock("morning", () => runMorning());
const outcome = await withLock("morning", () => runMorning(), { ifHeld: "skip" });
if (!outcome.ran) console.log("A morning is running.");
```

- The lock gives the key back when `fn` throws.
- The option `signal` stops a wait.
- `new KeyedLock()` has keys of its own, with `acquire()`, `tryAcquire()` and `run()`.

### `editFile(path, transform, options?)`

The function reads a file, waits for `transform` and writes the result with `writeFileAtomic()`. The edits of one path run one at a time in the process.

```ts
import { editFile } from "@procedures/fs/files";

await editFile("./.env", (text) => `${text}TOKEN=abc\n`, { initial: "" });
```

- A missing file gives `initial`, or `undefined` without it.
- A transform that gives the same text or `undefined` writes nothing. For a missing file, the text of `initial` is new, so the function makes the file.
- Do not wait for an edit of the same file in the transform. Each of the two edits then waits for the other.
- The options of `writeFileAtomic()` apply to the write, also `tempName`.
- On Windows and macOS, the lock ignores the case of the letters of the path.
- The lock is for the file, and not for its name: two edits through a symlink and through its target wait for each other.
- A file that is not UTF-8 text gives the code `ERR_FS_NOT_UTF8`, and the file does not change.

## Deprecated behaviour

This release does not change these. A later release changes each one in a MINOR of its own.

- `fs.readdir` gives the type `other` for a symlink. Later, the type is `symlink`.
- An edit of the same file in the transform of `editFile()` works when the transform does not wait for it. Later, it is an error. Start it after the end of the outer edit.
- The error of `healNdjsonTail()` gives the exact length of a long line in `lineBytes`. Later, it gives a lower bound, so select the next limit in the program. A line that starts the file can have one byte more than `maxLineBytes`. Later, it has the same limit as each other line.
- With a root, `fs.rm` removes a file whose path ends with a slash. Later, the code is `ENOTDIR` and the file stays. Remove the slash.

## API Reference

### File Operations

#### `fs.read`

Read file contents as a string.

```typescript
const result = await client.exec(
  ["fs", "read"],
  {
    path: "./config.json",
    encoding: "utf8"
  }
);

console.log(result.content);
console.log(result.stats.size);
```

**Input:**
```typescript
interface ReadInput {
  path: string;              // File path (absolute or relative)
  encoding?: string;         // Default: "utf8"
  offset?: number;           // The first byte of the part. Default: 0
  length?: number;           // The bytes of the part. Default: to the end of the file
  maxBytes?: number;         // The largest count of bytes to load. Default: 16 MiB
  allowMissing?: boolean;    // A missing file gives content null and no error. Default: false
}
```

With `allowMissing: true`, a file that does not exist gives `content: null` and `stats: null`. Use it in place of a call of `fs.exists` before the read, because the file can go away between the two calls. Each other failure is an error.

A part larger than `maxBytes` fails with the code `ERR_FS_FILE_TOO_LARGE`. The default of `maxBytes` is 16 MiB. To read a larger file, give a larger `maxBytes`.

**Output:**
```typescript
interface ReadOutput {
  content: string;           // File contents, or null for a missing file with allowMissing
  path: string;              // The path of the input. With a root, the absolute path
  stats: StatOutput;         // The statistics of the file that was read, or null for a missing file with allowMissing
}
```

#### `fs.write`

Write content to a file.

```typescript
await client.exec(
  ["fs", "write"],
  {
    path: "./output.txt",
    content: "Hello, World!",
    mode: "write"  // or "append" or "create"
  }
);
```

**Input:**
```typescript
interface WriteInput {
  path: string;              // File path
  content: string;           // Content to write
  encoding?: string;         // Default: "utf8"
  mode?: "write" | "append" | "create"; // Default: "write"
}
```

- The mode `write` replaces the file in one step. A reader sees the old file or the whole new file.
- The bytes go into the file itself for a device, for a file with more than one hard link, and for a file whose folder takes no new file.
- On Windows, a file that a program holds open blocks the replacement. After about two seconds, the bytes go into the file itself.
- The mode `create` makes a new file, and an existing name gives the error `EEXIST`. Of two calls at the same time, only one makes the file.
- The mode `append` writes at the end of the file.
- A content that is not correct `hex`, `base64` or `base64url` gives the code `ERR_FS_BAD_CONTENT`, and the file does not change.
- A write through a symlink changes the file where the link leads, also when that file does not exist yet.

**Output:**
```typescript
interface WriteOutput {
  path: string;              // Written file path
  bytesWritten: number;      // Number of bytes written
}
```

#### `fs.exists`

Check if a path exists and get its type. The answer `false` tells that nothing is at the path, or that the path is a symlink that leads nowhere. When the system does not let the procedure examine the path, the call gives the error of the system, for example `EACCES` or `ELOOP`.

```typescript
const result = await client.exec(
  ["fs", "exists"],
  { path: "./my-file.txt" }
);

if (result.exists) {
  console.log(`Path exists and is a ${result.stats.type}`);
}
```

**Input:**
```typescript
interface ExistsInput {
  path: string;
}
```

**Output:**
```typescript
type ExistsOutput =
  | { exists: false }
  | { exists: true; stats: StatOutput };
```

#### `fs.stat`

Get file or directory statistics.

```typescript
const result = await client.exec(
  ["fs", "stat"],
  { path: "./my-directory" }
);

console.log(result.type);  // "file" | "directory" | "other": the type of the target of a symlink
console.log(result.size);  // Size in bytes
```

**Input:**
```typescript
interface StatInput {
  path: string;
}
```

**Output:**
```typescript
interface StatOutput {
  path: string;
  type: FileType;            // The type of the target of a symlink
  size: number;              // Size in bytes
  mtime: string;             // Modified time (ISO)
  ctime: string;             // Last status change (ISO): content, mode, owner or links
  atime: string;             // Accessed time (ISO)
  mode: number;              // Unix permissions
}

const FileType = {
  File: "file",
  Directory: "directory",
  Other: "other"
} as const;
```

#### `fs.rm`

Remove a file or directory.

```typescript
// Remove file
await client.exec(
  ["fs", "rm"],
  { path: "./old-file.txt" }
);

// Remove directory recursively
await client.exec(
  ["fs", "rm"],
  {
    path: "./old-directory",
    recursive: true,
    force: true
  }
);
```

**Input:**
```typescript
interface RmInput {
  path: string;
  recursive?: boolean;       // Default: false
  force?: boolean;           // Ignore if doesn't exist (default: false)
}
```

**Output:**
```typescript
interface RmOutput {
  path: string;
  removed: boolean;          // false if didn't exist with force=true
}
```

### Directory Operations

#### `fs.mkdir`

Create a directory.

```typescript
await client.exec(
  ["fs", "mkdir"],
  {
    path: "./new/nested/directory",
    recursive: true  // Create parents if needed
  }
);
```

**Input:**
```typescript
interface MkdirInput {
  path: string;
  recursive?: boolean;       // Default: true
}
```

**Output:**
```typescript
interface MkdirOutput {
  path: string;
  created: boolean;          // false if already existed
}
```

#### `fs.readdir`

List directory contents.

```typescript
const result = await client.exec(
  ["fs", "readdir"],
  {
    path: "./src",
    recursive: true,
    includeStats: true
  }
);

result.entries.forEach(entry => {
  console.log(`${entry.type}: ${entry.path}`);
  if (entry.stats) {
    console.log(`  Size: ${entry.stats.size} bytes`);
  }
});
```

**Input:**
```typescript
interface ReaddirInput {
  path: string;
  recursive?: boolean;       // Default: false
  includeStats?: boolean;    // Default: false
  maxEntries?: number;       // The most entries of the answer
}
```

**Output:**
```typescript
interface ReaddirOutput {
  path: string;
  entries: ReaddirEntry[];
}

interface ReaddirEntry {
  name: string;              // Entry name
  path: string;              // Full path
  type: FileType;            // "file" | "directory" | "other". A symlink has the type "other"
  stats?: StatOutput;        // If includeStats=true
}
```

The entries of each folder come in the order of their names, and a folder comes before its own entries. The list does not enter a symlink. The `stats` of a symlink are the stats of its target. An entry has no `stats` when it goes away during the call, or when it is a symlink with no target. It also has none when the system refuses the access. A subfolder that goes away before the list opens it stays in the list, with no entries of its own.

#### `fs.copy`

Copy a file, a symlink or a directory. The section [The rules of a copy and a move](#the-rules-of-a-copy-and-a-move) applies.

```typescript
// Copy file
await client.exec(
  ["fs", "copy"],
  {
    src: "./source.txt",
    dest: "./destination.txt",
    overwrite: true
  }
);

// Copy directory recursively
await client.exec(
  ["fs", "copy"],
  {
    src: "./src-dir",
    dest: "./dest-dir",
    recursive: true
  }
);
```

**Input:**
```typescript
interface CopyInput {
  src: string;
  dest: string;
  recursive?: boolean;       // Default: true
  overwrite?: boolean;       // Default: false. Without it, an existing destination is an error (EEXIST)
}
```

**Output:**
```typescript
interface CopyOutput {
  src: string;
  dest: string;
}
```

#### `fs.move`

Move or rename a file, a symlink or a directory. The section [The rules of a copy and a move](#the-rules-of-a-copy-and-a-move) applies.

```typescript
await client.exec(
  ["fs", "move"],
  {
    src: "./old-name.txt",
    dest: "./new-name.txt",
    overwrite: false
  }
);
```

**Input:**
```typescript
interface MoveInput {
  src: string;
  dest: string;
  overwrite?: boolean;       // Default: false
}
```

**Output:**
```typescript
interface MoveOutput {
  src: string;
  dest: string;
}
```

#### The rules of a copy and a move

**The same tree.** A symlink stays a symlink with the same target text. Each entry keeps its times and its mode. Some systems and Node.js versions round a time when they write it, so its last digits can differ. A move to another disk gives the same result as a move on one disk.

**An existing destination.** Without `overwrite`, it is an error with the code `EEXIST`, and the call changes nothing. The system refuses the name, so this is also true when another process makes the entry during the call.

**`overwrite` replaces the destination as a whole:**

| Source | Destination | Result |
| --- | --- | --- |
| a file or a symlink | a file or a symlink | The source replaces it. The target of an old symlink does not change. |
| a folder | a folder | The source replaces it. Files that are only in the old folder are removed. |
| a file or a symlink | a folder | An error with the code `EISDIR`. |
| a folder | a file or a symlink | An error with the code `ENOTDIR`. |

To keep the files that are only in the old folder, copy each entry of the source to its own destination.

A pipe, a socket and a device at the destination always stay, and the call gives the code `ERR_FS_NOT_A_FILE`. A symlink to one of them is a symlink.

**A failure or a stop.** The copy grows next to the destination, with a name such as `.dist.4f1c0a9be2d37586.tmp`. It gets the correct name at the end. After a failure, the call removes this part, and the source and the destination are as they were.

When the process itself stops at once, an entry with such a name can stay. **Examine it before you remove it.** It is one of these:

- A part of a copy. The source is still whole at its name.
- The old entry of a destination that has no entry. The process stopped between the two steps of a replacement.
- The old entry of a complete replacement, or the source of a complete move. The new entry is whole at the destination.

**Other rules:**

- A move to another disk deletes the source only after the whole copy has its name.
- An entry can stay when the system refuses its delete or its way back. Then the error has the path of that entry in `path`.
- A source in its destination, a destination in its source, and a copy of an entry onto itself give the code `EINVAL`.

**Limits:**

- The replacement of a folder has two renames. Between them, the destination does not exist for a short time. A file that a move from another disk replaces has the same limit.
- The owner of a file, hard links and extended attributes do not stay in a copy.
- A file system that cannot keep a time or a mode gets only the content.
- The files of the two folders use the disk together until the end of the call.

### Pattern Matching Operations

#### `fs.glob`

Find files matching a glob pattern. One search gives the matches for each combination of the options, with and without a root. Its match rule is that of `@mark1russell7/files`.

**The language of a pattern:**

| Part | Matches |
| --- | --- |
| `*`, `?` | Characters, or one character, of one name |
| `**` | Zero or more names, when it is a whole name of the pattern |
| `[abc]`, `[!abc]` | One character of the set, or one character that is not in the set |
| `{a,b}` | Each of the alternatives |
| `/` at the end | Only folders |

- `\\` and `/` are the same. Thus a pattern cannot escape a character.
- Without `dot`, a wildcard does not match a name that starts with a dot. A name of the pattern that starts with a dot matches it, also in braces: `{.github,docs}/**`.
- A wildcard of an `ignore` pattern matches each name, for both values of `dot`.
- A pattern `x/**` also gives the folder `x`. An ignore pattern keeps the search out of a folder when it matches the folder or each entry in it.
- On Windows and macOS, the case of the letters is not significant.
- A group such as `+(a|b)`, a range such as `{1..9}`, a class such as `[[:alpha:]]` and a `..` after a wildcard are not in the language. They give the code `ERR_FS_BAD_PATTERN`.
- To find a name with such characters, write one of them in a set: `a+[(]1).txt`.
- A wildcard does not go through a symlink. A name of the pattern does. Under a root, only the names before the first wildcard do.

**The limits of a search.** They hold for the pattern and for each `ignore` pattern.

| Limit | Code |
| --- | --- |
| 4,096 letters, 64 stars and 1,024 alternatives of the braces in a pattern, and 256 patterns in `ignore` | `ERR_FS_PATTERN_TOO_LARGE` |
| 100 milliseconds for one match, and 2 seconds for all the slow matches of a search | `ERR_FS_PATTERN_TOO_SLOW` |
| `maxEntries` of the caller, or `entries` of the host | `ERR_FS_TOO_MANY_ENTRIES` |

**The folders that the search cannot read.** A `cwd` that does not exist gives the error `ENOENT`, and a `cwd` that is not a folder gives `ENOTDIR`. Another folder that the system does not let the search read is in `skipped`. A link is there too when a closed folder is on the way to its target. Thus an empty list of matches with no `skipped` is the whole answer.

```typescript
const result = await client.exec(
  ["fs", "glob"],
  {
    pattern: "src/**/*.{ts,tsx}",
    cwd: "/my/project",
    absolute: true,
    dot: false
  }
);

console.log(result.matches);
// ["/my/project/src/index.ts", "/my/project/src/components/App.tsx", ...]
```

**Input:**
```typescript
interface GlobInput {
  pattern: string;           // Glob pattern (e.g., "**/*.ts")
  cwd?: string;              // Base directory (default: process.cwd())
  absolute?: boolean;        // Return absolute paths (default: false)
  dot?: boolean;             // Include dotfiles (default: false)
  ignore?: string[];         // Patterns of the paths to leave out
  maxEntries?: number;       // The most entries of the answer
}
```

**Output:**
```typescript
interface GlobOutput {
  pattern: string;
  matches: string[];         // Matching file paths, sorted
  skipped?: string[];        // The folders that the system did not let the search read, and the links into them
}
```

**Glob Pattern Examples:**
```typescript
// All TypeScript files
"**/*.ts"

// All files in src directory
"src/**/*"

// TypeScript and JavaScript files
"**/*.{ts,js}"

// The search also enters node_modules. Give `ignore: ["**/node_modules/**"]`,
// or a pattern that starts with a folder
"src/**/*.ts"

// Include test files
"**/*.{test,spec}.ts"
```

#### `fs.read.json`

Read and parse a JSON file.

```typescript
const result = await client.exec(
  ["fs", "read", "json"],
  { path: "./package.json" }
);

console.log(result.data);  // Parsed JSON object
```

**Input:**
```typescript
interface ReadJsonInput {
  path: string;
  maxBytes?: number;         // The largest count of bytes to load. Default: 16 MiB
  allowMissing?: boolean;    // A missing file gives data null and stats null, and no error. Default: false
}
```

A file larger than `maxBytes` fails with the code `ERR_FS_FILE_TOO_LARGE`. A file that is not JSON fails with the code `ERR_FS_INVALID_JSON`. The error has the path and the position, and it shows no content. The procedure removes a byte order mark at the start of the file.

**Output:**
```typescript
interface ReadJsonOutput {
  path: string;
  data: unknown;             // Parsed JSON (cast to your type)
  stats: StatOutput;
}
```

**Type-safe example:**
```typescript
interface PackageJson {
  name: string;
  version: string;
  dependencies: Record<string, string>;
}

const result = await client.exec(
  ["fs", "read", "json"],
  { path: "./package.json" }
);

const pkg = result.data as PackageJson;
console.log(pkg.name, pkg.version);
```

#### `fs.write.json`

The procedure writes a value as a JSON file, with 2 spaces of indent and a line break at the end. It writes a file next to the target first, then renames it. Thus a reader sees the old file or the whole new file. With `mode: "create"`, an existing file gives the error `EEXIST`.

```typescript
await client.exec(["fs", "write", "json"], { path: "./data.json", value: { a: 1 }, indent: 2 });
```

#### `fs.hash`

The procedure gives the hash of a file as hexadecimal text: `sha256` (the default), `sha512`, `sha1` or `md5`. It reads the file in parts, so a large file does not fill the memory. With `maxBytes`, a larger file gives the code `ERR_FS_FILE_TOO_LARGE`.

```typescript
const { hash, size } = await client.exec(["fs", "hash"], { path: "./archive.tgz" });
```

#### `fs.temp`

The procedure makes a new folder in the temporary folder of the system, and gives its path. With a root, the folder is in the folder `.tmp` of the root. The `prefix` has letters, digits, dots, underscores and hyphens only. The prefix is only the start of the name, so a prefix of `..` makes a folder in the same place.

Nothing removes the folder later. The caller removes it with `fs.rm`:

```typescript
const { path } = await client.exec(["fs", "temp"], { prefix: "build-" });
try {
  await client.exec(["fs", "write"], { path: `${path}/part.txt`, content: "part" });
} finally {
  await client.exec(["fs", "rm"], { path, recursive: true });
}
```

#### `fs.watch`

The procedure gives the changes of a file or folder as a stream. Each item has the `event` (`rename` or `change`) and the `filename`. The stream has no end: it stops when the reader stops or the call aborts. The platform decides the details, so one change can give two items.

```typescript
for await (const change of client.execStream(["fs", "watch"], { path: "./src", recursive: true })) {
  console.log(change.event, change.filename);
}
```

The watch of a file continues after another file takes its name. Thus it tells each change that an editor, `fs.write` or `fs.write.json` makes with a rename. When the watched folder goes away, the stream ends with the code `ERR_FS_WATCH_GONE`.

## Usage Examples

### Basic File Operations

```typescript
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "@procedures/fs/register"; // registers its procedures

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));

// Read a file
const { content } = await client.exec(
  ["fs", "read"],
  { path: "./README.md" }
);

// Write to a file
await client.exec(
  ["fs", "write"],
  {
    path: "./output.txt",
    content: "Generated content\n",
    mode: "write"
  }
);

// Append to a file
await client.exec(
  ["fs", "write"],
  {
    path: "./log.txt",
    content: `[${new Date().toISOString()}] Log entry\n`,
    mode: "append"
  }
);

// Check if file exists
const exists = await client.exec(
  ["fs", "exists"],
  { path: "./config.json" }
);

if (exists.exists) {
  // Get file stats
  const stats = await client.exec(
    ["fs", "stat"],
    { path: "./config.json" }
  );
  console.log(`File size: ${stats.size} bytes`);
}
```

### Directory Operations

```typescript
// Create nested directories
await client.exec(
  ["fs", "mkdir"],
  {
    path: "./build/assets/images",
    recursive: true
  }
);

// List directory contents
const { entries } = await client.exec(
  ["fs", "readdir"],
  {
    path: "./src",
    includeStats: true
  }
);

entries.forEach(entry => {
  if (entry.type === "file") {
    console.log(`File: ${entry.name} (${entry.stats?.size} bytes)`);
  } else {
    console.log(`Directory: ${entry.name}`);
  }
});

// Recursive directory listing
const { entries: allFiles } = await client.exec(
  ["fs", "readdir"],
  {
    path: "./src",
    recursive: true
  }
);

console.log(`Total items: ${allFiles.length}`);
```

### Copy and Move Operations

```typescript
// Backup a file
await client.exec(
  ["fs", "copy"],
  {
    src: "./important-data.json",
    dest: "./backups/important-data.backup.json"
  }
);

// Copy entire directory
await client.exec(
  ["fs", "copy"],
  {
    src: "./templates",
    dest: "./build/templates",
    recursive: true,
    overwrite: true
  }
);

// Rename a file
await client.exec(
  ["fs", "move"],
  {
    src: "./old-name.txt",
    dest: "./new-name.txt"
  }
);

// Move to different directory
await client.exec(
  ["fs", "move"],
  {
    src: "./temp/file.txt",
    dest: "./archive/file.txt",
    overwrite: false
  }
);
```

### Pattern Matching with Glob

```typescript
// Find all TypeScript files
const { matches: tsFiles } = await client.exec(
  ["fs", "glob"],
  {
    pattern: "**/*.ts",
    cwd: "./src",
    absolute: true
  }
);

console.log(`Found ${tsFiles.length} TypeScript files`);

// Find test files
const { matches: testFiles } = await client.exec(
  ["fs", "glob"],
  {
    pattern: "**/*.{test,spec}.{ts,js}",
    cwd: "."
  }
);

// Find config files
const { matches: configs } = await client.exec(
  ["fs", "glob"],
  {
    pattern: "**/*.config.{js,ts,json}",
    dot: true  // Include dotfiles like .eslintrc.json
  }
);
```

### JSON File Operations

```typescript
// Read package.json
const { data: pkg } = await client.exec(
  ["fs", "read", "json"],
  { path: "./package.json" }
);

console.log(`Package: ${pkg.name}@${pkg.version}`);

// Read tsconfig.json
const { data: tsconfig } = await client.exec(
  ["fs", "read", "json"],
  { path: "./tsconfig.json" }
);

console.log("Compiler options:", tsconfig.compilerOptions);

// Read and modify JSON
const { data: config } = await client.exec(
  ["fs", "read", "json"],
  { path: "./config.json" }
);

config.lastUpdated = new Date().toISOString();

await client.exec(
  ["fs", "write"],
  {
    path: "./config.json",
    content: JSON.stringify(config, null, 2)
  }
);
```

### Build Script Example

```typescript
// Clean build directory
await client.exec(
  ["fs", "rm"],
  {
    path: "./dist",
    recursive: true,
    force: true
  }
);

// Create build directory
await client.exec(
  ["fs", "mkdir"],
  { path: "./dist" }
);

// Find all source files
const { matches: sourceFiles } = await client.exec(
  ["fs", "glob"],
  {
    pattern: "**/*.ts",
    cwd: "./src"
  }
);

// Process each file...
for (const file of sourceFiles) {
  const { content } = await client.exec(
    ["fs", "read"],
    { path: `./src/${file}` }
  );

  // Transform content...
  const transformed = content.replaceAll('.ts"', '.js"');

  // fs.write does not make the folder of the file
  const target = `./dist/${file.replace(/\.ts$/, ".js")}`;
  await client.exec(
    ["fs", "mkdir"],
    { path: target.slice(0, target.lastIndexOf("/")), recursive: true }
  );
  await client.exec(
    ["fs", "write"],
    {
      path: target,
      content: transformed
    }
  );
}

// Copy assets
await client.exec(
  ["fs", "copy"],
  {
    src: "./public",
    dest: "./dist/public",
    recursive: true
  }
);
```

## Integration with Ecosystem

### Bundle Packages

`client-fs` can be included in bundle packages:

```typescript
// In bundle-dev/src/register.ts
import "@procedures/fs/register"; // registers its procedures
import "@procedures/shell/register"; // registers its procedures
import "@procedures/cli-run/register"; // registers its procedures
```

## Development

### Build

```bash
npm run build
```

### Type Check

```bash
npm run typecheck
```

### Clean

```bash
npm run clean
```

## License

MIT

## Author

Mark Russell <marktheprogrammer17@gmail.com>
