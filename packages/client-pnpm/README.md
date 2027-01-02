# @procedures/pnpm

[![npm version](https://img.shields.io/npm/v/@procedures/pnpm.svg)](https://www.npmjs.com/package/@procedures/pnpm)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> PNPM package manager wrapper - exposes `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.link`, `pnpm.run`, `pnpm.exec`, `pnpm.list`, `pnpm.why`, `pnpm.outdated`, `pnpm.update`, `pnpm.pack` and `pnpm.store.path` as type-safe RPC procedures.

## Overview

`@procedures/pnpm` wraps pnpm package manager commands as RPC procedures through the client system. It provides 12 procedures for package management operations including installation, adding/removing packages, linking local packages, running scripts and programs, the dependency tree, updates, tarballs, and accessing the pnpm store.

This package follows the **CLI Wrapper Pattern** using `client-shell` for command execution with full type safety via Zod schemas.

## Architecture

```mermaid
graph TB
    A[client-pnpm] -->|uses| B[client-shell]
    A -->|depends on| C[@procedures/client]
    A -->|validates with| D[zod]

    E[Application] -->|calls| F[pnpm.* procedures]
    F -->|builds command| G[pnpm CLI]
    F -->|calls| H[shell.run]
    H -->|executes| G

    I[pnpm.install] -.-> F
    J[pnpm.add/remove] -.-> F
    K[pnpm.link] -.-> F
    L[pnpm.run] -.-> F
    M[pnpm.store.path] -.-> F

    style A fill:#e1f5ff
    style B fill:#ffe1e1
    style F fill:#e1ffe1
```

### Procedure Categories

```mermaid
graph LR
    A[client-pnpm<br/>12 Procedures] --> B[Package Management<br/>pnpm.install<br/>pnpm.add<br/>pnpm.remove<br/>pnpm.update]
    A --> C[Development<br/>pnpm.link<br/>pnpm.run<br/>pnpm.exec<br/>pnpm.pack]
    A --> E[Dependency Tree<br/>pnpm.list<br/>pnpm.why<br/>pnpm.outdated]
    A --> D[Store Management<br/>pnpm.store.path]

    style A fill:#e1f5ff
    style B fill:#ffe1e1
    style C fill:#fff4e1
    style D fill:#e1ffe1
```

## Installation

```bash
# Using pnpm (recommended)
pnpm add @procedures/pnpm

# Using npm
npm install @procedures/pnpm

# Using yarn
yarn add @procedures/pnpm
```

## Quick Start

```typescript
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "@procedures/pnpm/register"; // registers its procedures

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));

// Install all dependencies
await client.exec(["pnpm", "install"], {
  cwd: "/path/to/project",
});

// Add a dev dependency
await client.exec(["pnpm", "add"], {
  packages: ["typescript", "@types/node"],
  dev: true,
});

// Run a script
await client.exec(["pnpm", "run"], {
  script: "build",
});
```

## API Reference

### Procedures

#### `pnpm.install`

Install dependencies from package.json or specific packages.

**Path:** `["pnpm", "install"]`

```typescript
interface PnpmInstallInput {
  /** Packages to install. If not provided, installs from package.json */
  packages?: string[];

  /** Save as dev dependency */
  dev?: boolean;

  /** Use frozen lockfile (--frozen-lockfile) */
  frozen?: boolean;

  /** Change the lockfile when it does not fit package.json, also in CI (--no-frozen-lockfile) */
  noFrozen?: boolean;

  /** Read the packages from the store only, and fail for a package that is not there (--offline) */
  offline?: boolean;

  /** Ask the registry only for the data that the store does not have (--prefer-offline) */
  preferOffline?: boolean;

  /** Start no lifecycle script (--ignore-scripts) */
  ignoreScripts?: boolean;

  /** Write the lockfile, and change no node_modules (--lockfile-only) */
  lockfileOnly?: boolean;

  /** Working directory */
  cwd?: string;

  /** Timeout in milliseconds */
  timeout?: number;
}

interface PnpmCommandOutput {
  /** Exit code of the command */
  exitCode: number;

  /** Standard output */
  stdout: string;

  /** Standard error */
  stderr: string;

  /** Whether command succeeded (exit code 0) */
  success: boolean;

  /** Duration in milliseconds */
  duration: number;
}
```

**Examples:**
```typescript
// Install all from lockfile (CI mode)
await client.exec(["pnpm", "install"], {
  frozen: true,
  cwd: "/my/project",
});

// Install specific packages
await client.exec(["pnpm", "install"], {
  packages: ["lodash", "zod"],
  dev: true,
});

// Install all dependencies
await client.exec(["pnpm", "install"], {});
```

#### `pnpm.add`

Add packages to the project.

**Path:** `["pnpm", "add"]`

```typescript
interface PnpmAddInput {
  /** Packages to add */
  packages: string[];

  /** Save as dev dependency */
  dev?: boolean;

  /** Install globally */
  global?: boolean;

  /** Working directory */
  cwd?: string;

  /** Timeout in milliseconds */
  timeout?: number;
}
```

**Examples:**
```typescript
// Add production dependencies
await client.exec(["pnpm", "add"], {
  packages: ["express", "cors"],
});

// Add dev dependencies
await client.exec(["pnpm", "add"], {
  packages: ["vitest", "@vitest/coverage-v8", "typescript"],
  dev: true,
});

// Add global tool
await client.exec(["pnpm", "add"], {
  packages: ["typescript"],
  global: true,
});

// Add with version
await client.exec(["pnpm", "add"], {
  packages: ["react@18", "react-dom@18"],
});
```

#### `pnpm.remove`

Remove packages from the project.

**Path:** `["pnpm", "remove"]`

```typescript
interface PnpmRemoveInput {
  /** Packages to remove */
  packages: string[];

  /** Remove from global */
  global?: boolean;

  /** Working directory */
  cwd?: string;

  /** Timeout in milliseconds */
  timeout?: number;
}
```

**Examples:**
```typescript
// Remove packages
await client.exec(["pnpm", "remove"], {
  packages: ["old-package", "unused-lib"],
});

// Remove global package
await client.exec(["pnpm", "remove"], {
  packages: ["typescript"],
  global: true,
});
```

#### `pnpm.link`

Link local packages for development.

**Path:** `["pnpm", "link"]`

```typescript
interface PnpmLinkInput {
  /** Path to package to link. If not provided, links current directory globally */
  path?: string;

  /** Link globally */
  global?: boolean;

  /** Working directory */
  cwd?: string;

  /** Timeout in milliseconds */
  timeout?: number;
}
```

**Examples:**
```typescript
// Link current directory globally
await client.exec(["pnpm", "link"], {
  global: true,
  cwd: "/path/to/my-package",
});

// Link a local package into current project
await client.exec(["pnpm", "link"], {
  path: "../my-local-package",
});

// Link from global to current project
await client.exec(["pnpm", "link"], {
  path: "my-global-package",
  global: true,
});
```

#### `pnpm.run`

Run package.json scripts.

**Path:** `["pnpm", "run"]`

```typescript
interface PnpmRunInput {
  /** Script name to run */
  script: string;

  /** Additional arguments to pass to the script */
  args?: string[];

  /** Working directory */
  cwd?: string;

  /** Timeout in milliseconds */
  timeout?: number;
}
```

**Examples:**
```typescript
// Run build script
await client.exec(["pnpm", "run"], {
  script: "build",
});

// Run test with arguments
await client.exec(["pnpm", "run"], {
  script: "test",
  args: ["--coverage", "--watch"],
});

// Run custom script in specific directory
await client.exec(["pnpm", "run"], {
  script: "deploy",
  cwd: "/path/to/project",
  timeout: 600000, // 10 minutes
});
```

#### `pnpm.store.path`

Get the pnpm store path for snapshot/restore operations.

**Path:** `["pnpm", "store", "path"]`

```typescript
interface PnpmStorePathInput {
  /** Working directory (affects store path on some configurations) */
  cwd?: string;
}

interface PnpmStorePathOutput {
  /** Absolute path to the pnpm store */
  path: string;

  /** Whether store exists */
  exists: boolean;

  /** Platform (win32, darwin, linux) */
  platform: string;
}
```

**Example:**
```typescript
const store = await client.exec(["pnpm", "store", "path"], {});
console.log(`PNPM store: ${store.path}`);
console.log(`Exists: ${store.exists}`);
console.log(`Platform: ${store.platform}`);
```

### Workspace selection, and more commands (roadmap R41)

`pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.run`, `pnpm.exec`, `pnpm.list`, `pnpm.why`, `pnpm.outdated` and `pnpm.update` take two more fields:

- `filter`: a list of pnpm selectors. Each one becomes `--filter=<selector>` before the command. With `=`, a selector that starts with `-` or `!` stays a selector.
- `recursive`: `true` adds `--recursive`. The command runs in each package of the workspace.

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `pnpm.exec` | `command`, `args` | the result of pnpm | reads fs and network, writes fs and process |
| `pnpm.list` | `packages`, `depth`, `prod`, `dev` | the result, and `data`: the JSON of `pnpm list --json` | reads fs and network, writes fs and process |
| `pnpm.why` | `packages` (one or more), `depth`, `prod`, `dev` | the result, and `data`: the JSON of `pnpm why --json` | reads fs and network, writes fs and process |
| `pnpm.outdated` | `packages`, `prod`, `dev` | the result, and `data`: the JSON of `pnpm outdated --format json` | reads fs and network, writes fs and process |
| `pnpm.update` | `packages`, `latest`, `prod`, `dev` | the result of pnpm | reads fs and network, writes fs and process |
| `pnpm.pack` | `destination`, `dryRun` | the result, and `data`: the JSON of `pnpm pack --json` | reads fs and network, writes fs and process |

- Each pnpm procedure has the same effects, also a procedure that only reads. Before each command, pnpm installs the config dependencies of the project and loads its `.pnpmfile.cjs`. It can also start the pnpm that `packageManager` names. A host without `process` refuses each pnpm procedure.
- The result of pnpm has `exitCode`, `stdout`, `stderr`, `success` and `duration`. A failed command does not throw.
- A stopped command has `success: false` and the cause, for example `timedOut`, `aborted` or `signal`.
- `pnpm.run` gives each word of `args` to the script, with no `--` before them.
- A package, a script, a program and a path must have text. Without this rule, `pnpm add` with an empty name has no end.
- The commands have no time limit of their own. Give `timeout` for a command that must end.
- `pnpm.exec` puts `--` before the program. pnpm reads no option after it, and no shell reads the arguments.
- `pnpm.outdated` gives `success: true` for exit code 1 when the output is a list and nothing stopped pnpm. pnpm exits with 1 when a package is outdated.
- pnpm 12 writes its own failure as a JSON error document. The result then has `success: false`, no `data`, and the text of the error in `dataError`.
- `data` is the JSON document at the end of the output, so a script of `pnpm.pack` can write text before it. A success with no JSON has a `dataError`.
- `pnpm.pack` runs the `prepack`, `prepare` and `postpack` scripts of the package. With `dryRun`, pnpm writes no tarball.

```typescript
await client.exec(["pnpm", "run"], { script: "build", filter: ["@scope/app..."] });
await client.exec(["pnpm", "exec"], { command: "tsc", args: ["--noEmit"], recursive: true });
const { data } = await client.exec(["pnpm", "outdated"], { recursive: true });
```

### A lease for the commands that change the dependencies

A host can run `pnpm.install`, `pnpm.add`, `pnpm.remove` and `pnpm.update` under a lease. A lease is a program that starts pnpm, for example a program that waits for free memory first.

```typescript
import { createRegistry } from "@procedures/client";
import { createPnpmModule } from "@procedures/pnpm/module";

// pnpm.install starts: lease run --mem auto -- <pnpm> install
const registry = createRegistry(createPnpmModule({ lease: ["lease", "run", "--mem", "auto", "--"] }));
```

- The lease is a list of words: the program, then its first arguments. Each word is one argument, and no shell reads them.
- `createPnpmModule()` with no lease gives `pnpmModule`. The module with a lease has the same name, procedures, schemas and effects.
- In `createRegistry()`, the first module of a name counts. Put the module with the lease before a bundle that has `pnpmModule`.
- The other eight commands run with no lease, for example `pnpm.list`, `pnpm.why` and `pnpm.run`.
- The result of the command is the result of the lease. A lease that refuses gives its exit code, and `success` is `false`.
- The `timeout` of the input includes the wait for the lease.
- `createPnpmModule()` throws for a lease with no word, and for a word with no text.
- In code, the four functions take the lease as a third parameter: `pnpmInstall(input, ctx, { lease })`.

The four procedures also have a resource model (`metadata.job`). A host with `jobLeaseInterceptor` of `@procedures/client` gives each of them a lease with its typed call. The lease of `createPnpmModule()` comes first, so pnpm never gets two leases. [CAPABILITIES.md](../client/docs/CAPABILITIES.md#declare-the-job-of-a-procedure) tells more.

### The telemetry of the commands

Each pnpm command gives the telemetry of a CLI tool of `@procedures/shell/cli`. It gives a span and a point of the histogram `procedure.cli.duration`. A failure also gives a log record.

- The span name is `pnpm` and the pnpm command, for example `pnpm install`. Its parent is the span of the procedure call.
- `pnpmOperation(args)` gives the pnpm command of an argument list. `PNPM_OPERATIONS` lists the twelve commands of the package.
- The attribute `procedure.pnpm.lease` (`PNPM_LEASE_ATTRIBUTE`) is `true` for a command under a lease, and `false` for a command with no lease.
- Thus a query of the histogram gives the count of the installs with no lease.
- Exit code 1 of `pnpm.outdated` is an answer, not a failure. It gives no `error.type`.
- No span, point or record holds a package name, a selector, a path or the output.

## Complete Procedure List

| Procedure | Description |
|-----------|-------------|
| `pnpm.install` | Install dependencies from package.json/lockfile |
| `pnpm.add` | Add packages to project |
| `pnpm.remove` | Remove packages from project |
| `pnpm.link` | Link local packages for development |
| `pnpm.run` | Run package.json scripts |
| `pnpm.exec` | Run a program of the dependencies |
| `pnpm.list` | List the installed packages as JSON |
| `pnpm.why` | Show the packages that depend on a package |
| `pnpm.outdated` | List the outdated packages |
| `pnpm.update` | Update packages |
| `pnpm.pack` | Make a tarball of the package |
| `pnpm.store.path` | Get pnpm store path |

## Usage Examples

### CI/CD Pipeline

```typescript
// Frozen install for reproducible builds
const install = await client.exec(["pnpm", "install"], {
  frozen: true,
  cwd: "./project",
});

if (!install.success) {
  throw new Error(`Install failed: ${install.stderr}`);
}

// Run tests
await client.exec(["pnpm", "run"], {
  script: "test",
  args: ["--coverage"],
});

// Build
await client.exec(["pnpm", "run"], {
  script: "build",
});
```

### Development Workflow

```typescript
// Add dependencies
await client.exec(["pnpm", "add"], {
  packages: ["react", "react-dom"],
});

await client.exec(["pnpm", "add"], {
  packages: ["@types/react", "@types/react-dom", "vite"],
  dev: true,
});

// Link local packages
await client.exec(["pnpm", "link"], {
  path: "../shared-components",
});

// Start dev server
await client.exec(["pnpm", "run"], {
  script: "dev",
});
```

### Monorepo Package Management

```typescript
// Install all workspace packages
await client.exec(["pnpm", "install"], {
  cwd: "/monorepo/root",
});

// Add dependency to specific package
await client.exec(["pnpm", "add"], {
  packages: ["lodash"],
  cwd: "/monorepo/root/packages/utils",
});

// Build all packages in dependency order
await client.exec(["pnpm", "run"], {
  script: "build",
  args: ["--recursive"],
  cwd: "/monorepo/root",
});
```

### Global Package Management

```typescript
// Install global tool
await client.exec(["pnpm", "add"], {
  packages: ["typescript", "ts-node"],
  global: true,
});

// Link package globally for testing
await client.exec(["pnpm", "link"], {
  global: true,
  cwd: "/path/to/my-cli-tool",
});

// Remove global package
await client.exec(["pnpm", "remove"], {
  packages: ["old-cli"],
  global: true,
});
```

### Store Management

```typescript
// Get store path for backup/restore
const store = await client.exec(["pnpm", "store", "path"], {});
console.log(`Backing up store: ${store.path}`);

// Could be used to:
// - Backup store for faster CI builds
// - Share store between CI jobs
// - Clean old cached packages
if (store.exists) {
  // Perform backup/cleanup operations
}
```

## Types & Schemas

All input types have corresponding Zod schemas for validation:

```typescript
import {
  PnpmInstallInputSchema,
  PnpmAddInputSchema,
  PnpmRemoveInputSchema,
  PnpmLinkInputSchema,
  PnpmRunInputSchema,
  PnpmStorePathInputSchema,
  type PnpmInstallInput,
  type PnpmAddInput,
  type PnpmRemoveInput,
  type PnpmLinkInput,
  type PnpmRunInput,
  type PnpmStorePathInput,
  type PnpmCommandOutput,
  type PnpmStorePathOutput,
} from "@procedures/pnpm";
```

## Functions

```typescript
// Low-level procedure functions
export async function pnpmInstall(
  input: PnpmInstallInput,
  ctx: ProcedureContext
): Promise<PnpmCommandOutput>;

export async function pnpmAdd(
  input: PnpmAddInput,
  ctx: ProcedureContext
): Promise<PnpmCommandOutput>;

export async function pnpmRemove(
  input: PnpmRemoveInput,
  ctx: ProcedureContext
): Promise<PnpmCommandOutput>;

export async function pnpmLink(
  input: PnpmLinkInput,
  ctx: ProcedureContext
): Promise<PnpmCommandOutput>;

export async function pnpmRun(
  input: PnpmRunInput,
  ctx: ProcedureContext
): Promise<PnpmCommandOutput>;

export async function pnpmStorePath(
  input: PnpmStorePathInput,
  ctx: ProcedureContext
): Promise<PnpmStorePathOutput>;

// Registration function
export function registerPnpmProcedures(): void;
```

## Configuration

### Package.json Client Field

```json
{
  "client": {
    "procedures": "./dist/register.js"
  }
}
```

The `mark` CLI finds the package by this field. An app registers the procedures with `import "@procedures/pnpm/register"`.

### Build Scripts

```bash
# Build the package
pnpm build

# Type check
pnpm typecheck

# Clean build artifacts
pnpm clean
```

## Dependencies

```mermaid
graph LR
    A[@procedures/pnpm] --> B[@procedures/client]
    A --> C[@procedures/shell]
    A --> D[zod]

    B -.->|provides| E[Client & Procedure System]
    C -.->|provides| F[shell.run procedure]
    D -.->|provides| G[Schema Validation]

    style A fill:#e1f5ff
    style B fill:#ffe1e1
    style C fill:#ffe1e1
    style D fill:#fff4e1
```

- **`@procedures/client`** - Core client library providing the procedure system
- **`@procedures/shell`** - Generic shell execution wrapper
- **`zod`** - Schema validation library

## Integration with Ecosystem

### Used By

```typescript
// bundle-dev/src/register.ts
import "@procedures/pnpm/register"; // registers its procedures

// client-lib uses pnpm procedures for package management
import { pnpmInstall, pnpmRun } from "@procedures/pnpm";
```

### Usage in client-lib

The `client-lib` package uses pnpm procedures for ecosystem package management:

```typescript
// Install dependencies in a package
await ctx.client.call(["pnpm", "install"], {
  cwd: packagePath,
  frozen: true,
});

// Build a package
await ctx.client.call(["pnpm", "run"], {
  script: "build",
  cwd: packagePath,
});
```

## CLI Wrapper Pattern

`client-pnpm` follows the ecosystem's **CLI Wrapper Pattern**:

1. **Multiple Focused Procedures** - Each procedure wraps a specific pnpm command
2. **Shell Delegation** - Uses `client-shell` for command execution
3. **Consistent Output** - Returns standardized `PnpmCommandOutput`
4. **Type Safety** - Full TypeScript types and Zod validation

This pattern is also used by:
- `client-cli` - Mark CLI wrapper
- `client-git` - Git operations wrapper

## Advanced Usage

### Direct Function Imports

The handlers start pnpm through `ctx.client.call(["shell", "run"], ...)`, so they need a procedure context. A `Client` is not a procedure context. Start the procedures through a client:

```typescript
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "@procedures/pnpm/register"; // registers pnpm.* and shell.*

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));

await client.exec(["pnpm", "install"], { frozen: true });
await client.exec(["pnpm", "add"], { packages: ["lodash"] });
await client.exec(["pnpm", "run"], { script: "build" });
```

### Custom Registration

```typescript
import { createProcedure, registerProcedures } from "@procedures/client";
import { pnpmInstall, PnpmInstallInputSchema } from "@procedures/pnpm";

// Register under custom namespace
const customInstallProcedure = createProcedure()
  .path(["custom", "pnpm", "install"])
  .input(PnpmInstallInputSchema)
  .handler(pnpmInstall)
  .build();

registerProcedures([customInstallProcedure]);
```

### Error Handling

```typescript
try {
  const result = await client.exec(["pnpm", "install"], {
    frozen: true,
  });

  if (!result.success) {
    console.error(`Install failed with exit code ${result.exitCode}`);
    console.error(`stderr: ${result.stderr}`);

    if (result.stderr.includes("ERR_PNPM_OUTDATED_LOCKFILE")) {
      console.log("Lockfile is outdated. Run pnpm install without --frozen-lockfile.");
    }
  }
} catch (error) {
  console.error("Procedure call failed:", error);
}
```

## Performance Considerations

- **Process Spawning**: Each call spawns a pnpm process
- **Lockfile Parsing**: Large lockfiles may slow down operations
- **Frozen Installs**: Use `frozen: true` in CI for faster, reproducible installs
- **Workspace Filtering**: Use pnpm's native workspace filtering for monorepos
- **Store Location**: Consider store location for performance (local vs network drive)

## Troubleshooting

### PNPM Not Found

Ensure pnpm is installed and in PATH:
```bash
pnpm --version
```

Install pnpm:
```bash
npm install -g pnpm
```

### Lockfile Issues

If you get lockfile errors:
```typescript
// Update lockfile
await client.exec(["pnpm", "install"], {
  // Don't use frozen: true
});

// Or delete lockfile and reinstall
await client.exec(["pnpm", "install"], {});
```

### Permission Errors

Check directory permissions:
```bash
ls -la node_modules
```

### Store Issues

Check store path and permissions:
```typescript
const store = await client.exec(["pnpm", "store", "path"], {});
console.log(`Store: ${store.path}, Exists: ${store.exists}`);
```

## PNPM Features

### Workspace Support

PNPM workspaces are supported through the `cwd` parameter:

```typescript
// Install all workspace packages
await client.exec(["pnpm", "install"], {
  cwd: "/workspace/root",
});

// Add to specific workspace package
await client.exec(["pnpm", "add"], {
  packages: ["lodash"],
  cwd: "/workspace/root/packages/utils",
});
```

### Script Arguments

Pass arguments to pnpm scripts:

```typescript
await client.exec(["pnpm", "run"], {
  script: "test",
  args: ["--coverage", "--watch"],
});
// Runs: pnpm run test --coverage --watch
```

### Version Specifiers

Use standard pnpm version syntax:

```typescript
await client.exec(["pnpm", "add"], {
  packages: [
    "react@^18.0.0",
    "lodash@latest",
    "@types/node@*",
    "my-package@workspace:*", // Workspace package
  ],
});
```

## License

MIT

## Related Packages

- [@procedures/client](https://github.com/mark1russell7/client) - Core client library
- [@procedures/shell](https://github.com/mark1russell7/client-shell) - Shell execution wrapper
- [@procedures/lib](https://github.com/mark1russell7/client-lib) - Library management (uses pnpm procedures)
- [@procedures/cli-run](https://github.com/mark1russell7/client-cli) - CLI wrapper
- [@procedures/git](https://github.com/mark1russell7/client-git) - Git operations wrapper
- [@procedures/bundle-dev](https://github.com/mark1russell7/bundle-dev) - Development bundle
