/**
 * The resource model of a procedure, and the interceptor that runs its commands under a lease.
 *
 * A heavy command (an install, a test run, a build) needs memory that other jobs of the computer also need. A broker of
 * leases knows the free memory and the past peaks, but it does not know the job. The procedure knows the job. Thus the
 * two parts have one small contract:
 *
 * - `metadata.job` (`JobModel`) is data. It gives the kind of the job, and the names of the inputs that change its memory.
 * - `jobCallOf` makes the typed call of an invocation: the procedure, the kind, the package filter and those inputs. The
 *   broker uses the call as an exact key of the past runs. Nobody reads a command line.
 * - `jobLeaseInterceptor` asks the host for the lease of the call: the first words of a command that runs a command, for
 *   example `lease run --`. That command predicts the memory, waits for it, runs the job and records the peak.
 * - The runner of the commands (`defineCliTool()` of `@procedures/shell/cli`) puts the words before the program.
 *
 * A host with no interceptor runs each command directly, as before.
 */

import { trace } from "@opentelemetry/api";
import type { Interceptor, Invocation } from "./invoke.js";
import { pathToKey, type JobKind, type JobModel, type ProcedurePath } from "./types.js";

/** The kinds of a job. Jobs of one kind use the memory in a similar way. */
export const JOB_KINDS: readonly JobKind[] = ["install", "test", "typecheck", "build", "lint", "browser", "other"];

/** A value of an input in a call. */
export type JobCallValue = string | number | boolean | readonly string[];

/** The typed call of a job: the exact key of its past runs. */
export interface JobCall {
  /** The path of the procedure with dots, for example `pnpm.install`. */
  readonly procedure: string;
  /** The kind of the job. */
  readonly kind: JobKind;
  /** The packages that the call selects. It is absent for a call with no selection. */
  readonly filter?: readonly string[];
  /** The inputs that change the memory or the run time, by their names. */
  readonly input: Readonly<Record<string, JobCallValue>>;
}

/**
 * The metadata key of the lease of an invocation. The key starts with `__`, so each transport removes it from a request:
 * only an interceptor of the host can set it.
 */
export const JOB_LEASE_METADATA_KEY = "__jobLease";

/** The names of the attributes that the interceptor puts on the active span. */
export const JOB_ATTRIBUTES = {
  /** The kind of the job, for example `test`. */
  kind: "procedure.job.kind",
  /** True when a lease runs the commands of the call. */
  leased: "procedure.job.leased",
} as const;

/** This function tells if a value is a list of texts. */
function isTexts(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((each) => typeof each === "string");
}

/** This function gives the value of an input for a call, or undefined for a value that says nothing or is not plain. */
function callValue(value: unknown): JobCallValue | undefined {
  if (isTexts(value)) return value.length === 0 ? undefined : [...value];
  if (typeof value === "string") return value === "" ? undefined : value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  return value === true ? true : undefined;
}

/** This function gives the resource model of a procedure, or undefined for no model or a model of a wrong shape. */
export function jobModelOf(procedure: { readonly metadata?: unknown }): JobModel | undefined {
  const model = (procedure.metadata as { job?: unknown } | undefined)?.job;
  if (model === null || typeof model !== "object") return undefined;
  const { kind, inputs, filter } = model as Record<string, unknown>;
  if (!(JOB_KINDS as readonly unknown[]).includes(kind)) return undefined;
  if (inputs !== undefined && !isTexts(inputs)) return undefined;
  if (filter !== undefined && typeof filter !== "string") return undefined;
  return model as JobModel;
}

/**
 * This function gives the typed call of a procedure with an input, or undefined for a procedure with no resource model.
 * An input with `false`, an empty text or an empty list is the same as no input, so it does not make a second key.
 */
export function jobCallOf(procedure: { readonly path: ProcedurePath; readonly metadata?: unknown }, input: unknown): JobCall | undefined {
  const model = jobModelOf(procedure);
  if (model === undefined) return undefined;
  const given: Readonly<Record<string, unknown>> = input !== null && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const values: Record<string, JobCallValue> = {};
  for (const name of model.inputs ?? []) {
    const value = Object.hasOwn(given, name) ? callValue(given[name]) : undefined;
    if (value !== undefined) values[name] = value;
  }
  const selected = model.filter !== undefined && Object.hasOwn(given, model.filter) ? callValue(given[model.filter]) : undefined;
  const filter = typeof selected === "string" ? [selected] : isTexts(selected) ? [...selected].sort() : undefined;
  return { procedure: pathToKey(procedure.path), kind: model.kind, ...(filter === undefined ? {} : { filter }), input: values };
}

/** This function gives the words of a lease after a check. It throws for a lease with no program or an empty word. */
export function checkJobLease(lease: readonly string[]): readonly [string, ...string[]] {
  if (!isTexts(lease) || lease.length === 0 || lease.some((word) => word === "")) {
    throw new Error("The lease of a job is a list of words with text: the program, then its first arguments");
  }
  return [...lease] as unknown as readonly [string, ...string[]];
}

/** This function gives the lease of an invocation from its metadata: the words before its command. Undefined: no lease. */
export function jobLeaseOf(metadata: Readonly<Record<string, unknown>> | undefined): readonly [string, ...string[]] | undefined {
  const lease = metadata?.[JOB_LEASE_METADATA_KEY];
  return lease === undefined ? undefined : checkJobLease(lease as readonly string[]);
}

/** A program with its arguments. */
export interface JobCommand {
  readonly command: string;
  readonly args: string[];
}

/** This function puts the words of a lease before a command. Without a lease, it gives the command. */
export function leasedCommand(lease: readonly [string, ...string[]] | undefined, command: string, args: readonly string[]): JobCommand {
  if (lease === undefined) return { command, args: [...args] };
  const [program, ...first] = lease;
  return { command: program, args: [...first, command, ...args] };
}

/** The options of `jobLeaseInterceptor`. */
export interface JobLeaseOptions {
  /**
   * This function gives the lease of a call: the program and the first arguments of a command that runs the command of
   * the job. Each word is one argument, and no shell reads them. Undefined: the job runs with no lease.
   */
  readonly lease: (call: JobCall, invocation: Invocation) => readonly string[] | undefined;
}

/**
 * This function makes the interceptor that runs the commands of each procedure with a resource model under a lease. The
 * lease is for the commands of that procedure only. A nested call gets its own lease from its own model, or none.
 *
 * ```ts
 * new ProcedureServer({ interceptors: [jobLeaseInterceptor({ lease: headroomLease() })] });
 * ```
 *
 * The time limit of a call includes the wait for its lease.
 */
export function jobLeaseInterceptor(options: JobLeaseOptions): Interceptor {
  return (invocation, next) => {
    const call = jobCallOf(invocation.procedure, invocation.input);
    const lease = call === undefined ? undefined : options.lease(call, invocation);
    if (call !== undefined) trace.getActiveSpan()?.setAttributes({ [JOB_ATTRIBUTES.kind]: call.kind, [JOB_ATTRIBUTES.leased]: lease !== undefined });
    const { [JOB_LEASE_METADATA_KEY]: outer, ...metadata } = invocation.metadata;
    if (lease === undefined) return outer === undefined ? next() : next({ metadata });
    return next({ metadata: { ...metadata, [JOB_LEASE_METADATA_KEY]: checkJobLease(lease) } });
  };
}

/** The options of `headroomLease`. */
export interface HeadroomLeaseOptions {
  /**
   * The program of headroom and its first arguments. The default is `["headroom"]`. On Windows, that name is a `.cmd`
   * file, and Node starts no such file without a shell. Give Node and the script of the CLI there.
   */
  readonly command?: readonly string[] | undefined;
  /** The holder of the leases, for example the name of the host. The default is the holder that headroom finds. */
  readonly holder?: string | undefined;
  /** The longest wait for the lease, for example `10m`. The default is the default of headroom. */
  readonly wait?: string | undefined;
}

/**
 * This function gives the leases of [headroom](https://github.com/mark1russell7/headroom), the broker of the memory of
 * one computer. `headroom run --mem auto` predicts the memory from the past runs of the call and waits for room. It then
 * runs the command and records its peak. With no daemon, headroom runs the command with no lease.
 */
export function headroomLease(options: HeadroomLeaseOptions = {}): (call: JobCall) => readonly string[] {
  const program = checkJobLease(options.command ?? ["headroom"]);
  const settings = [...(options.holder === undefined ? [] : ["--holder", options.holder]), ...(options.wait === undefined ? [] : ["--wait", options.wait])];
  return (call) => [...program, "run", "--mem", "auto", "--key", JSON.stringify(call), ...settings, "--"];
}
