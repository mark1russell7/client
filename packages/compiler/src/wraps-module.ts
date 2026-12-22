/**
 * The procedures of the wraps gate as data: `compiler.wraps.check` and `compiler.wraps.generate`.
 * Importing this file registers nothing. The bin `procedures-wraps` is their command line.
 *
 * - The gate reads the types with the optional peer `typescript-api`, so a handler loads the gate at its
 *   first call. This module loads no TypeScript.
 * - Each call has the span and the duration metric of the client or the host that starts it. Each run
 *   also gives one log record in the context of the active span, with the counts of the run. No span, point
 *   or record has a folder or the text of a problem.
 * - The two procedures are for Node.js, so they are not in the module of the package root.
 */

import { context, logs, SeverityNumber, type Attributes } from "@opentelemetry/api";
import {
  createProcedure,
  registerModules,
  PROCEDURE_REGISTRY,
  type AnyProcedure,
  type FsRootRules,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client/browser";
import * as z from "zod";
import type * as WrapFiles from "./exports/wrap-files.js";

/** The text of a failed load of the peer `typescript-api`, with the command that installs it. */
export const NO_TYPESCRIPT =
  "The wraps gate reads the types with the package typescript-api, and it is not installed. Install it with: pnpm add -D typescript-api@npm:typescript@5";

/** The code of the error of a run with no `typescript-api`. */
export const NO_TYPESCRIPT_CODE = "TYPESCRIPT_NOT_INSTALLED";

/** The name of the logger of the wraps gate. */
export const WRAPS_SCOPE = "@procedures/compiler/wraps";

/** The event name of the log record of each run. */
export const WRAPS_RUN_EVENT = "compiler.wraps.run";

/** The names of the attributes of the log record of a run. */
export const WRAPS_ATTRIBUTES = {
  /** The procedure of the run. It is the name of the RPC semantic conventions. */
  method: "rpc.method",
  /** The number of problems. A run that passes has 0. */
  problems: "compiler.wraps.problems",
  /** The number of stale list entries that a write removed. */
  removed: "compiler.wraps.removed",
  /** The code or the class of the error of a run that did not end. */
  errorType: "error.type",
} as const;

/** The load of the gate. */
export type WrapsGateLoad = () => Promise<typeof WrapFiles>;

/** The options of `createWrapsModule()`. */
export interface WrapsModuleOptions {
  /** The load of the gate. The default imports it at the first call. */
  readonly load?: WrapsGateLoad | undefined;
}

/** The input of the two procedures. */
export interface WrapsInput {
  package: string;
  label?: string | undefined;
}

/** The output of `compiler.wraps.check`. */
export interface WrapsCheckOutput {
  ok: boolean;
  problems: string[];
}

/** The output of `compiler.wraps.generate`. */
export interface WrapsGenerateOutput extends WrapsCheckOutput {
  removed: string[];
  coverage: { procedures: number; functions: number };
}

/** The schema of the input of the two procedures. */
export const WrapsInputSchema: z.ZodType<WrapsInput> = z.object({
  package: z.string().min(1).describe("The package folder: the folder of its wrap.json. A relative folder starts at the working folder of the process."),
  label: z.string().min(1).optional().describe("The name of the package folder in the problems. The default is the folder."),
}) as z.ZodType<WrapsInput>;

const okField = z.boolean().describe("True: the gate has no problem");
const problemsField = z.array(z.string()).describe("Each problem of the gate as one text. An empty list is a pass.");

/** The schema of the output of `compiler.wraps.check`. */
export const WrapsCheckOutputSchema: z.ZodType<WrapsCheckOutput> = z.object({ ok: okField, problems: problemsField });

/** The schema of the output of `compiler.wraps.generate`. */
export const WrapsGenerateOutputSchema: z.ZodType<WrapsGenerateOutput> = z.object({
  ok: okField,
  problems: problemsField,
  removed: z.array(z.string()).describe("The stale entries that the run removed from wraps.unwrapped.json"),
  coverage: z
    .object({
      procedures: z.number().int().describe("The number of functions with a procedure"),
      functions: z.number().int().describe("The number of functions of the home"),
    })
    .describe("The coverage of the wrap, over each entry of its wrap.json"),
});

/** A root refuses the gate: the paths that it uses come from files, not from the input. */
const UNDER_A_ROOT: FsRootRules = {
  refuse: "wrap.json names the file that the gate writes, and the types of the home can be behind a link of node_modules",
};

/** True when the error is a failed import of the optional peer `typescript-api`. */
export function isMissingTypeScript(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "ERR_MODULE_NOT_FOUND" && error instanceof Error && error.message.includes("typescript-api");
}

const loadGate: WrapsGateLoad = () => import("./exports/wrap-files.js");

/** This function writes the log record of a run: INFO for a pass, WARN for problems, ERROR for a run that did not end. */
function recordRun(method: string, severity: "INFO" | "WARN" | "ERROR", body: string, attributes: Attributes): void {
  logs.getLogger(WRAPS_SCOPE).emit({
    eventName: WRAPS_RUN_EVENT,
    severityNumber: SeverityNumber[severity],
    severityText: severity,
    body,
    attributes: { [WRAPS_ATTRIBUTES.method]: method, ...attributes },
    context: context.active(),
  });
}

/** This function gives the short name of an error for a record: its code, else its class. */
function errorTypeOf(error: Error): string {
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && code !== "" ? code : error.name;
}

/** This function starts one run of the gate, and it writes the log record of the run. */
async function runGate<T extends WrapsCheckOutput>(method: string, load: WrapsGateLoad, run: (gate: typeof WrapFiles) => T): Promise<T> {
  try {
    const out = run(await load());
    const removed = (out as Partial<WrapsGenerateOutput>).removed;
    recordRun(method, out.ok ? "INFO" : "WARN", out.ok ? `${method} passed` : `${method} found ${out.problems.length} problems`, {
      [WRAPS_ATTRIBUTES.problems]: out.problems.length,
      ...(removed === undefined ? {} : { [WRAPS_ATTRIBUTES.removed]: removed.length }),
    });
    return out;
  } catch (error) {
    const known = isMissingTypeScript(error) ? Object.assign(new Error(NO_TYPESCRIPT, { cause: error }), { code: NO_TYPESCRIPT_CODE }) : error instanceof Error ? error : new Error(String(error));
    recordRun(method, "ERROR", `${method} failed: ${errorTypeOf(known)}`, { [WRAPS_ATTRIBUTES.errorType]: errorTypeOf(known) });
    throw known;
  }
}

/** The options of the gate from the input of a procedure. */
const optionsOf = (input: WrapsInput): { label?: string } => (input.label === undefined ? {} : { label: input.label });

/**
 * This function makes the module of the wraps gate with the procedures `compiler.wraps.check` and
 * `compiler.wraps.generate`. A host or a test can give its own load of the gate.
 */
export function createWrapsModule(options: WrapsModuleOptions = {}): ProcedureModule {
  const load = options.load ?? loadGate;
  const check = createProcedure()
    .path(["compiler", "wraps", "check"])
    .input(WrapsInputSchema)
    .output(WrapsCheckOutputSchema)
    .meta({
      description: "Check the wrap of a package: its manifest is current, and each function with no procedure names an item",
      tags: ["compiler", "wraps"],
      effects: { reads: ["fs"], writes: [] },
      fsRoot: UNDER_A_ROOT,
      args: ["package"],
      shorts: {},
      output: "json",
    })
    .handler(
      async (input: WrapsInput): Promise<WrapsCheckOutput> =>
        runGate("compiler.wraps.check", load, (gate) => {
          const problems = gate.checkWrap(input.package, optionsOf(input));
          return { ok: problems.length === 0, problems };
        }),
    )
    .build();
  const generate = createProcedure()
    .path(["compiler", "wraps", "generate"])
    .input(WrapsInputSchema)
    .output(WrapsGenerateOutputSchema)
    .meta({
      description: "Write the manifests of the wrap of a package from the types of its home, and remove the stale entries of its list",
      tags: ["compiler", "wraps"],
      // It replaces only the files that it made, and a second run writes the same text
      effects: { reads: ["fs"], writes: ["fs"], idempotent: true },
      fsRoot: UNDER_A_ROOT,
      args: ["package"],
      shorts: {},
      output: "json",
    })
    .handler(
      async (input: WrapsInput): Promise<WrapsGenerateOutput> =>
        runGate("compiler.wraps.generate", load, (gate) => {
          const written = gate.writeWrap(input.package, optionsOf(input));
          return { ok: written.problems.length === 0, problems: [...written.problems], removed: [...written.removed], coverage: { ...written.coverage } };
        }),
    )
    .build();
  return { name: "@procedures/compiler/wraps", procedures: [check as AnyProcedure, generate as AnyProcedure] };
}

/** The module of the wraps gate, for `createRegistry()`. */
export const wrapsModule: ProcedureModule = createWrapsModule();

export default wrapsModule;

/** This function registers the procedures of the wraps gate in a registry. The default is the global registry. */
export function registerWrapsProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [wrapsModule]);
}
