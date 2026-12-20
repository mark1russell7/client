/**
 * The procedures of `@procedures/etcdctl`.
 *
 * | Procedure | Command |
 * | --- | --- |
 * | `etcdctl.get` | `get [--prefix] [--limit] [--rev] -- <key>` |
 * | `etcdctl.put` | `put [--lease] -- <key> <value>` |
 * | `etcdctl.delete` | `del [--prefix] -- <key>` |
 * | `etcdctl.leaseGrant` | `lease grant <seconds>` |
 * | `etcdctl.leaseRevoke` | `lease revoke <id>` |
 * | `etcdctl.version` | `version` |
 *
 * Each run is a nested `shell.run` call with argv, the runner of `defineCliTool()`. So each run
 * has a span of kind CLIENT, for example `etcdctl put`, and a point of the histogram
 * `procedure.cli.duration`. A failure has a log record in the trace. No span, point or record has
 * a key, a value, an endpoint or the output.
 *
 * The TLS files and the password come from the environment of the host (`ETCDCTL_*`), not from
 * the input.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { CliToolError, defineCliTool, findProgram, programNotFound, requireProgram, type CliTool, type FindProgramOptions, type ProgramSpec } from "@procedures/shell/cli";
import * as z from "zod";
import { deleteArgs, EndpointSchema, getArgs, globalArgs, LeaseIdSchema, putArgs, TextSchema } from "./argv.js";
import { parseEtcdJson, parseGet, parseLeaseGrant, parseVersionText, revisionOf, type KeyValue } from "./parse.js";

/**
 * The `etcdctl` of etcd. The variable of the program does not start with `ETCDCTL_`, because
 * `etcdctl` reads each variable of that prefix as an option.
 */
export const ETCDCTL: ProgramSpec = {
  name: "etcdctl",
  env: ["ETCD_CTL_EXE"],
  installed: (platform) => (platform === "win32" ? [] : ["/usr/local/bin/etcdctl", "/usr/bin/etcdctl"]),
  install: "etcd: a release of github.com/etcd-io/etcd, or the package etcd-client",
};

/** The settings of the host. The procedure input cannot change them. */
export interface EtcdctlProceduresOptions extends FindProgramOptions {
  /** The program. Without it, the search finds `etcdctl` at each call. */
  readonly executable?: string | undefined;
  /** The endpoints of a call with none in its input. Without them, `etcdctl` uses its default. */
  readonly endpoints?: readonly string[] | undefined;
}

/** The verbs of the runs: the name of each span and the attribute of each metric point */
type Verb = "get" | "put" | "del" | "lease grant" | "lease revoke" | "version";

const COMMON = {
  endpoints: z.array(EndpointSchema).min(1).max(16).optional().describe("The endpoints of the cluster. The default comes from the host."),
  timeout: z.number().int().positive().default(10_000).describe("The time limit, in milliseconds (default: 10000)"),
  executable: z.never({ error: "etcdctl takes its program from the host: give executable to createEtcdctlModule()" }).optional(),
};
const key = TextSchema.describe("The key");
const prefix = z.boolean().default(false).describe("True for each key that starts with the key");

const GetInputSchema = z.object({
  key,
  prefix,
  limit: z.number().int().positive().optional().describe("The maximum count of keys"),
  revision: z.number().int().positive().optional().describe("The revision of the read"),
  encoding: z.enum(["utf8", "base64"]).default("utf8").describe("The encoding of the keys and values of the output. Use base64 for bytes that are not text."),
  ...COMMON,
});
const PutInputSchema = z.object({ key, value: TextSchema.describe("The value"), lease: LeaseIdSchema.optional().describe("The lease of the key"), ...COMMON });
const DeleteInputSchema = z.object({ key, prefix, ...COMMON });
const LeaseGrantInputSchema = z.object({ ttlSeconds: z.number().int().positive().max(9_000_000_000).describe("The time to live of the lease, in seconds"), ...COMMON });
const LeaseRevokeInputSchema = z.object({ id: LeaseIdSchema.describe("The lease id"), ...COMMON });
const VersionInputSchema = z.object(COMMON);

/** The output of `etcdctl.get` */
export interface GetOutput {
  /** The revision of the store at the read */
  revision: number;
  /** The count of the keys that match */
  count: number;
  /** True when the limit left out keys */
  more: boolean;
  kvs: KeyValue[];
}
const GetOutputSchema = z.object({
  revision: z.number(),
  count: z.number(),
  more: z.boolean(),
  kvs: z.array(z.object({ key: z.string(), value: z.string(), createRevision: z.number(), modRevision: z.number(), version: z.number(), lease: z.string().optional() })),
});
const PutOutputSchema = z.object({ revision: z.number() });
const DeleteOutputSchema = z.object({ revision: z.number(), deleted: z.number() });
const LeaseGrantOutputSchema = z.object({ id: z.string(), ttlSeconds: z.number() });
const LeaseRevokeOutputSchema = z.object({ revision: z.number() });
const VersionOutputSchema = z.object({ found: z.boolean(), version: z.string().optional(), apiVersion: z.string().optional() });

/** This function reads the revision of a response of `lease revoke`, which has no `header` object. */
function revokeRevision(stdout: string): number {
  const response = parseEtcdJson(stdout);
  const flat = response["revision"];
  return typeof flat === "number" ? flat : revisionOf(response);
}

const FS_ROOT = { refuse: "etcdctl reads TLS files of the host and calls a cluster, and a root of the files cannot confine it" };
const COMMON_META = { output: "json", calls: ["shell.run"], fsRoot: FS_ROOT } as const;
const READS = { reads: ["etcd"], writes: [], idempotent: true };

/** This function gives the procedures of this package with the settings of the host. */
export function createEtcdctlProcedures(options: EtcdctlProceduresOptions = {}): AnyProcedure[] {
  const toolOf = (verb: Verb): CliTool => defineCliTool({ name: "etcdctl", resolve: () => requireProgram(ETCDCTL, options), operation: () => verb });
  const tools: Readonly<Record<Verb, CliTool>> = {
    get: toolOf("get"),
    put: toolOf("put"),
    del: toolOf("del"),
    "lease grant": toolOf("lease grant"),
    "lease revoke": toolOf("lease revoke"),
    version: toolOf("version"),
  };

  /** This function runs a command with JSON output, and gives its standard output. */
  const run = async (verb: Verb, args: readonly string[], input: { endpoints?: string[] | undefined; timeout: number }, ctx: ProcedureContext): Promise<string> => {
    const result = await tools[verb].call([...globalArgs(input.endpoints ?? options.endpoints), ...args], { timeout: input.timeout }, ctx);
    if (result.exitCode !== 0) throw new CliToolError(`etcdctl ${verb} failed (exit ${result.exitCode}): ${result.stderr.trim().slice(-2_000)}`, result.exitCode, result.stderr);
    return result.stdout;
  };

  const get = createProcedure()
    .path(["etcdctl", "get"])
    .input(GetInputSchema)
    .output(GetOutputSchema)
    .meta({ ...COMMON_META, args: ["key"], description: "Read a key of etcd, or each key with a prefix, with its revisions and its lease", effects: READS })
    .handler(async (input: z.infer<typeof GetInputSchema>, ctx: ProcedureContext): Promise<GetOutput> => parseGet(await run("get", getArgs(input.key, input), input, ctx), input.encoding))
    .build();

  const put = createProcedure()
    .path(["etcdctl", "put"])
    .input(PutInputSchema)
    .output(PutOutputSchema)
    .meta({ ...COMMON_META, args: ["key", "value"], description: "Write a key of etcd, with an optional lease, and give the revision", effects: { reads: ["etcd"], writes: ["etcd"] } })
    .handler(async (input: z.infer<typeof PutInputSchema>, ctx: ProcedureContext) => ({
      revision: revisionOf(parseEtcdJson(await run("put", putArgs(input.key, input.value, input.lease), input, ctx))),
    }))
    .build();

  const remove = createProcedure()
    .path(["etcdctl", "delete"])
    .input(DeleteInputSchema)
    .output(DeleteOutputSchema)
    .meta({ ...COMMON_META, args: ["key"], description: "Delete a key of etcd, or each key with a prefix", effects: { reads: ["etcd"], writes: ["etcd"], idempotent: true, destructive: true } })
    .handler(async (input: z.infer<typeof DeleteInputSchema>, ctx: ProcedureContext) => {
      const response = parseEtcdJson(await run("del", deleteArgs(input.key, input.prefix), input, ctx));
      const deleted = response["deleted"];
      return { revision: revisionOf(response), deleted: typeof deleted === "number" ? deleted : 0 };
    })
    .build();

  const leaseGrant = createProcedure()
    .path(["etcdctl", "leaseGrant"])
    .input(LeaseGrantInputSchema)
    .output(LeaseGrantOutputSchema)
    .meta({ ...COMMON_META, args: ["ttlSeconds"], description: "Make a lease of etcd with a time to live, and give its id", effects: { reads: ["etcd"], writes: ["etcd"] } })
    .handler(async (input: z.infer<typeof LeaseGrantInputSchema>, ctx: ProcedureContext) => parseLeaseGrant(await run("lease grant", ["lease", "grant", String(input.ttlSeconds)], input, ctx)))
    .build();

  const leaseRevoke = createProcedure()
    .path(["etcdctl", "leaseRevoke"])
    .input(LeaseRevokeInputSchema)
    .output(LeaseRevokeOutputSchema)
    .meta({ ...COMMON_META, args: ["id"], description: "Revoke a lease of etcd, which deletes its keys", effects: { reads: ["etcd"], writes: ["etcd"], destructive: true } })
    .handler(async (input: z.infer<typeof LeaseRevokeInputSchema>, ctx: ProcedureContext) => ({
      revision: revokeRevision(await run("lease revoke", ["lease", "revoke", input.id], input, ctx)),
    }))
    .build();

  const version = createProcedure()
    .path(["etcdctl", "version"])
    .input(VersionInputSchema)
    .output(VersionOutputSchema)
    .meta({ ...COMMON_META, args: [], description: "Give the version of etcdctl, or found false when the host does not have it", effects: { reads: ["process"], writes: [], idempotent: true } })
    .handler(async (input: z.infer<typeof VersionInputSchema>, ctx: ProcedureContext) => {
      // A host with no program is an answer, not a failure: no run, and no error span
      if (findProgram(ETCDCTL, options) === undefined) return { found: false };
      const result = await tools.version.call(["version"], { timeout: input.timeout }, ctx);
      if (programNotFound(result)) return { found: false };
      if (result.exitCode !== 0) throw new CliToolError(`etcdctl version failed (exit ${result.exitCode}): ${result.stderr.trim()}`, result.exitCode, result.stderr);
      return { found: true, ...parseVersionText(result.stdout) };
    })
    .build();

  return [get, put, remove, leaseGrant, leaseRevoke, version];
}

/** The procedures of this package with the default program */
export const etcdctlProcedures: AnyProcedure[] = createEtcdctlProcedures();
