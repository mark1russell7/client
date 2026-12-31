/**
 * The procedures of `@procedures/kube`.
 *
 * | Procedure | Command |
 * | --- | --- |
 * | `kube.get` | `kubectl get <kind>[/<name>] --output=json` |
 * | `kube.nodes`, `kube.pods`, `kube.workloads`, `kube.services`, `kube.events` | the same read, as records |
 * | `kube.apply` | `kubectl apply --filename=-`, with the objects on the standard input |
 * | `kube.delete` | `kubectl delete` |
 * | `kube.wait` | `kubectl wait --for=<condition>` |
 * | `kube.rollout` | `kubectl rollout status` or `kubectl rollout restart` |
 * | `kube.scale` | `kubectl scale --replicas=<n>` |
 * | `kube.logs` | `kubectl logs` |
 * | `kube.mark` | `kubectl label` or `kubectl annotate` |
 * | `kube.cordon` | `kubectl cordon` or `kubectl uncordon` |
 * | `kube.drain` | `kubectl drain` |
 * | `kube.version` | `kubectl version --output=json` |
 * | `kind.clusters`, `kind.create`, `kind.delete`, `kind.load`, `kind.version` | `kind` |
 *
 * Each run is a nested `shell.run` call with argv, the runner of `defineCliTool()`. So each run has a span of kind
 * CLIENT, for example `kubectl apply`, and a point of the histogram `procedure.cli.duration`. A failure has a log
 * record in the trace. No span, point or record has a name, a selector, an object or the output.
 *
 * The kubeconfig file comes from the host, not from the input, because a kubeconfig file can start programs. The host
 * can also give the list of the contexts that a call can use.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { answerCode, commandFailure, defineCliTool, findProgram, programNotFound, requireProgram, type CliTool, type CliToolError, type CliToolOutput, type FindProgramOptions, type ProgramSpec } from "@procedures/shell/cli";
import * as z from "zod";
import {
  applyArgs,
  ClusterNameSchema,
  connectionArgs,
  createClusterArgs,
  deleteArgs,
  drainArgs,
  getArgs,
  ImageSchema,
  KindSchema,
  logsArgs,
  markArgs,
  MarksSchema,
  NameSchema,
  SelectorSchema,
  targetArgs,
  waitArgs,
  type GetOptions,
} from "./argv.js";
import {
  eventRecord,
  nodeRecord,
  parseApplied,
  parseClusters,
  parseKindVersion,
  parseKubectlVersion,
  parseNames,
  parseObjects,
  podRecord,
  serviceRecord,
  workloadRecord,
  type AppliedRecord,
  type EventRecord,
  type KubeObject,
  type NodeRecord,
  type PodRecord,
  type ServiceRecord,
  type WorkloadRecord,
} from "./records.js";

/** The `kubectl` program */
export const KUBECTL: ProgramSpec = {
  name: "kubectl",
  env: ["KUBECTL_EXE"],
  installed: (platform) => (platform === "win32" ? [] : ["/usr/local/bin/kubectl", "/usr/bin/kubectl", "/opt/homebrew/bin/kubectl"]),
  install: "kubectl: a release of Kubernetes, or the package kubectl",
};

/** The `kind` program: Kubernetes in Docker */
export const KIND: ProgramSpec = {
  name: "kind",
  env: ["KIND_EXE"],
  installed: (platform) => (platform === "win32" ? [] : ["/usr/local/bin/kind", "/usr/bin/kind", "/opt/homebrew/bin/kind"]),
  install: "kind: a release of github.com/kubernetes-sigs/kind",
};

/** The settings of the host. The procedure input cannot change them. */
export interface KubeProceduresOptions extends FindProgramOptions {
  /** The `kubectl` program. Without it, the search finds `kubectl` at each call. */
  readonly kubectl?: string | undefined;
  /** The `kind` program. Without it, the search finds `kind` at each call. */
  readonly kind?: string | undefined;
  /** The path of the kubeconfig file. Without it, the programs use their default. */
  readonly kubeconfig?: string | undefined;
  /**
   * The contexts that a call can use. The first one is the default of a call with no context. Without the list, a call
   * can use each context of the file, and its default is the current context.
   */
  readonly contexts?: readonly string[] | undefined;
}

/** The verbs of the runs: the name of each span and the attribute of each metric point */
type Verb = "get" | "apply" | "delete" | "wait" | "rollout status" | "rollout restart" | "scale" | "logs" | "label" | "annotate" | "cordon" | "uncordon" | "drain" | "version";
type KindVerb = "get clusters" | "create cluster" | "delete cluster" | "load docker-image" | "version";

const SECRETS = /^secrets?(\.|$)/i;
/** The text of a timeout of `kubectl wait` and `kubectl rollout status` */
const TIMED_OUT = /timed out waiting|exceeded its progress deadline/;

const timeoutSeconds = (seconds: number): z.ZodDefault<z.ZodNumber> => z.number().int().min(1).max(3_600).default(seconds).describe(`The time limit of the command, in seconds (default: ${seconds})`);
const HOST_ONLY = {
  executable: z.never({ error: "kubectl and kind come from the host: give kubectl and kind to createKubeModule()" }).optional(),
  kubeconfig: z.never({ error: "the kubeconfig file comes from the host: give kubeconfig to createKubeModule()" }).optional(),
};
const CLUSTER = { context: NameSchema.optional().describe("The context of the kubeconfig file. The default comes from the host."), ...HOST_ONLY };
const NAMESPACE = { namespace: NameSchema.optional().describe("The namespace. The default is the namespace of the context.") };
const FILTER = {
  ...NAMESPACE,
  allNamespaces: z.boolean().default(false).describe("True for the objects of each namespace"),
  selector: SelectorSchema.optional().describe("A selector of labels, for example app=web"),
  fieldSelector: SelectorSchema.optional().describe("A selector of fields, for example spec.nodeName=worker"),
};
const TARGET = {
  kind: KindSchema.describe("The kind of the object, for example pod or deployment"),
  name: NameSchema.optional().describe("The name of one object"),
  selector: SelectorSchema.optional().describe("A selector of labels, for many objects"),
  all: z.literal(true).optional().describe("True for each object of the kind in the namespace"),
};
const WORKLOAD = { kind: z.enum(["deployment", "statefulset", "daemonset"]).default("deployment").describe("The kind of the workload"), name: NameSchema.describe("The name of the workload") };

/** This function refuses a target that is not exactly one of a name, a selector or `all`. */
const oneTarget = (input: { name?: string | undefined; selector?: string | undefined; all?: true | undefined }): boolean => [input.name, input.selector, input.all].filter((value) => value !== undefined).length === 1;
const ONE_TARGET = "give exactly one of name, selector and all";

const GetInputSchema = z.object({
  kind: KindSchema.refine((kind) => !SECRETS.test(kind), "kube.get does not read secrets").describe("The kind of the objects, for example pods or leases.coordination.k8s.io"),
  name: NameSchema.optional().describe("The name of one object"),
  ...FILTER,
  timeoutSeconds: timeoutSeconds(30),
  ...CLUSTER,
});
const NodesInputSchema = z.object({ selector: FILTER.selector, timeoutSeconds: timeoutSeconds(30), ...CLUSTER });
const ListInputSchema = z.object({ ...FILTER, timeoutSeconds: timeoutSeconds(30), ...CLUSTER });
const ApplyInputSchema = z.object({
  objects: z.array(z.record(z.string(), z.unknown())).min(1).max(5_000).describe("The objects of the Kubernetes API, as JSON"),
  dryRun: z.boolean().default(false).describe("True to check the objects at the server with no change"),
  ...NAMESPACE,
  timeoutSeconds: timeoutSeconds(120),
  ...CLUSTER,
});
const DeleteInputSchema = z.object({ ...TARGET, ...NAMESPACE, wait: z.boolean().default(true).describe("True to wait for the end of the objects"), timeoutSeconds: timeoutSeconds(120), ...CLUSTER }).refine(oneTarget, ONE_TARGET);
const WaitInputSchema = z
  .object({
    ...TARGET,
    ...NAMESPACE,
    condition: z
      .string()
      .max(1_000)
      .regex(/^(?:condition=[A-Za-z0-9./-]+(?:=[A-Za-z]+)?|delete|create|jsonpath=[^\0]+)$/, "a condition is condition=<name>, delete, create or jsonpath=<expression>=<value>")
      .default("condition=Ready")
      .describe("The condition, for example condition=Available or delete (default: condition=Ready)"),
    timeoutSeconds: timeoutSeconds(120),
    ...CLUSTER,
  })
  .refine(oneTarget, ONE_TARGET);
const RolloutInputSchema = z.object({ ...WORKLOAD, ...NAMESPACE, restart: z.boolean().default(false).describe("True to restart the pods before the wait"), timeoutSeconds: timeoutSeconds(300), ...CLUSTER });
const ScaleInputSchema = z.object({ kind: z.enum(["deployment", "statefulset"]).default("deployment").describe("The kind of the workload"), name: WORKLOAD.name, replicas: z.number().int().min(0).max(10_000).describe("The count of the pods"), ...NAMESPACE, timeoutSeconds: timeoutSeconds(30), ...CLUSTER });
const LogsInputSchema = z
  .object({
    kind: z.enum(["pod", "deployment", "statefulset", "daemonset", "job"]).default("pod").describe("The kind of the object of name"),
    name: NameSchema.optional().describe("The name of the pod or the workload"),
    selector: SelectorSchema.optional().describe("A selector of labels, for the logs of many pods"),
    container: NameSchema.optional().describe("One container. Without it, the logs are of each container."),
    tail: z.number().int().min(1).max(100_000).default(200).describe("The most lines of each container, from the end (default: 200)"),
    sinceSeconds: z.number().int().positive().optional().describe("Only the lines of the last seconds"),
    previous: z.boolean().default(false).describe("True for the logs of the container before its last restart"),
    timestamps: z.boolean().default(false).describe("True to start each line with its time"),
    ...NAMESPACE,
    timeoutSeconds: timeoutSeconds(30),
    ...CLUSTER,
  })
  .refine((input) => (input.name === undefined) !== (input.selector === undefined), "give exactly one of name and selector");
const MarkInputSchema = z
  .object({ mark: z.enum(["label", "annotation"]).describe("Labels or annotations"), values: MarksSchema.describe("The new values. The value null removes the key."), ...TARGET, ...NAMESPACE, timeoutSeconds: timeoutSeconds(30), ...CLUSTER })
  .refine(oneTarget, ONE_TARGET)
  .refine((input) => Object.keys(input.values).length > 0, "give one value or more");
const CordonInputSchema = z.object({ node: NameSchema.describe("The name of the node"), on: z.boolean().default(true).describe("False to let the node get new pods again"), timeoutSeconds: timeoutSeconds(30), ...CLUSTER });
const DrainInputSchema = z.object({
  node: NameSchema.describe("The name of the node"),
  podSelector: SelectorSchema.optional().describe("Only the pods with these labels"),
  deleteEmptyDirData: z.boolean().default(false).describe("True to also move pods with an emptyDir volume, whose data is lost"),
  timeoutSeconds: timeoutSeconds(300),
  ...CLUSTER,
});
const VersionInputSchema = z.object({ server: z.boolean().default(false).describe("True to ask the API server for its version too"), timeoutSeconds: timeoutSeconds(10), ...CLUSTER });

const KindInputSchema = z.object({ timeoutSeconds: timeoutSeconds(30), ...HOST_ONLY });
const KIND_NAME = ClusterNameSchema.default("kind").describe("The name of the cluster (default: kind)");
const CreateClusterInputSchema = z.object({
  name: KIND_NAME,
  image: ImageSchema.optional().describe("The node image, for example kindest/node:v1.34.0"),
  config: z.record(z.string(), z.unknown()).optional().describe("The cluster configuration of kind, as JSON. It can mount folders of the host."),
  waitSeconds: z.number().int().min(0).max(3_600).default(120).describe("The wait for the control plane, in seconds (default: 120)"),
  timeoutSeconds: timeoutSeconds(900),
  ...HOST_ONLY,
});
const DeleteClusterInputSchema = z.object({ name: ClusterNameSchema.describe("The name of the cluster"), timeoutSeconds: timeoutSeconds(120), ...HOST_ONLY });
const LoadInputSchema = z.object({ name: KIND_NAME, images: z.array(ImageSchema).min(1).max(64).describe("The images of the local Docker"), timeoutSeconds: timeoutSeconds(900), ...HOST_ONLY });

const text = z.string();
const count = z.number();
const created = text.optional().describe("The time of the creation, in ISO 8601");
const ObjectSchema = z.record(text, z.unknown());
const NodeSchema: z.ZodType<NodeRecord> = z.object({ name: text, ready: z.boolean(), schedulable: z.boolean(), roles: z.array(text), version: text.optional(), internalIp: text.optional(), problems: z.array(text), created }) as never;
const PodSchema: z.ZodType<PodRecord> = z.object({
  namespace: text,
  name: text,
  phase: text,
  node: text.optional(),
  ip: text.optional(),
  containers: count,
  ready: count,
  restarts: count,
  waiting: text.optional(),
  owner: z.object({ kind: text, name: text }).optional(),
  created,
}) as never;
const WorkloadSchema: z.ZodType<WorkloadRecord> = z.object({ kind: text, namespace: text, name: text, desired: count, ready: count, updated: count, available: count, images: z.array(text), created }) as never;
const ServiceSchema: z.ZodType<ServiceRecord> = z.object({
  namespace: text,
  name: text,
  type: text,
  clusterIp: text.optional(),
  external: z.array(text),
  ports: z.array(z.object({ name: text.optional(), port: count, protocol: text, nodePort: count.optional() })),
  selector: z.record(text, text),
  created,
}) as never;
const EventSchema: z.ZodType<EventRecord> = z.object({ namespace: text, type: text, reason: text, message: text, count, object: z.object({ kind: text, name: text }), last: text.optional() }) as never;
const AppliedSchema: z.ZodType<AppliedRecord> = z.object({ object: text, action: z.enum(["created", "configured", "unchanged", "serverside-applied"]) });
const DoneSchema = z.object({ objects: z.array(text).describe("The objects of the command, for example pod/web") });
const WaitedSchema = z.object({ met: z.boolean().describe("False when the time limit came first"), objects: z.array(text) });
const VersionSchema = z.object({ found: z.boolean(), client: text.optional(), server: text.optional() });

const FS_ROOT = { refuse: "kubectl and kind read a kubeconfig file of the host and change a cluster, and a root of the files cannot confine them" };
const META = { calls: ["shell.run"], fsRoot: FS_ROOT, output: "json" } as const;
const READS = { reads: ["kubernetes"], writes: [], idempotent: true };
const CHANGES = { reads: ["kubernetes"], writes: ["kubernetes"], idempotent: true, destructive: true };
const KIND_CHANGES = { reads: ["docker", "fs"], writes: ["docker", "kubernetes", "fs"], destructive: true };

/** The connection that the input of each `kube` procedure has */
interface Connection {
  context?: string | undefined;
  namespace?: string | undefined;
  timeoutSeconds: number;
}

/** This function gives the procedures of this package with the settings of the host. */
export function createKubeProcedures(options: KubeProceduresOptions = {}): AnyProcedure[] {
  const { kubectl, kind: kindProgram, kubeconfig, contexts, ...search } = options;
  const kubectlSearch = { ...search, executable: kubectl };
  const kindSearch = { ...search, executable: kindProgram };

  /** This function runs a program one time. The limit of the process is longer than the limit of the command, so the program tells its own timeout. */
  const runTool = (tool: CliTool, args: readonly string[], seconds: number, ctx: ProcedureContext, stdin?: string): Promise<CliToolOutput> =>
    tool.call(args, { timeout: (seconds + 10) * 1_000, ...(stdin === undefined ? {} : { stdin }) }, ctx);
  const failure = (command: string, result: CliToolOutput): CliToolError => commandFailure(`${command} failed`, result, result.stderr.trim().slice(-2_000));

  const contextOf = (asked: string | undefined): string | undefined => {
    if (contexts === undefined) return asked;
    const context = asked ?? contexts[0];
    if (context === undefined || !contexts.includes(context)) throw new Error("The host does not permit this context of the kubeconfig file");
    return context;
  };
  const tryKube = (verb: Verb, args: readonly string[], input: Connection, ctx: ProcedureContext, stdin?: string): Promise<CliToolOutput> => {
    const tool = defineCliTool({ name: "kubectl", resolve: () => requireProgram(KUBECTL, kubectlSearch), operation: () => verb });
    return runTool(tool, [...connectionArgs({ kubeconfig, context: contextOf(input.context), namespace: input.namespace }), ...args], input.timeoutSeconds, ctx, stdin);
  };
  const kube = async (verb: Verb, args: readonly string[], input: Connection, ctx: ProcedureContext, stdin?: string): Promise<string> => {
    const result = await tryKube(verb, args, input, ctx, stdin);
    if (!result.success) throw failure(`kubectl ${verb}`, result);
    return result.stdout;
  };
  /** This function runs a command that waits. The end of the time limit of kubectl is an answer, not an error. A kubectl that something stopped gave no answer. */
  const waited = async (verb: Verb, args: readonly string[], input: Connection, ctx: ProcedureContext): Promise<{ met: boolean; stdout: string }> => {
    const result = await tryKube(verb, args, input, ctx);
    if (result.success) return { met: true, stdout: result.stdout };
    if (answerCode(result) !== undefined && TIMED_OUT.test(result.stderr)) return { met: false, stdout: result.stdout };
    throw failure(`kubectl ${verb}`, result);
  };
  const objectsOf = async (target: GetOptions, input: Connection, ctx: ProcedureContext): Promise<KubeObject[]> => parseObjects(await kube("get", getArgs(target), input, ctx));

  const kindRun = async (verb: KindVerb, args: readonly string[], seconds: number, ctx: ProcedureContext, stdin?: string): Promise<string> => {
    const tool = defineCliTool({ name: "kind", resolve: () => requireProgram(KIND, kindSearch), operation: () => verb });
    const result = await runTool(tool, args, seconds, ctx, stdin);
    if (!result.success) throw failure(`kind ${verb}`, result);
    return result.stdout;
  };

  /** This function makes the procedure of a list of records. */
  const lists = <T>(name: string, kinds: string, schema: z.ZodType<T>, record: (object: KubeObject) => T, description: string): AnyProcedure =>
    createProcedure()
      .path(["kube", name])
      .input(ListInputSchema)
      .output(z.array(schema))
      .meta({ ...META, args: [], description, effects: READS })
      .handler(async (input: z.infer<typeof ListInputSchema>, ctx: ProcedureContext) => (await objectsOf({ ...input, kind: kinds }, input, ctx)).map(record))
      .build();

  const get = createProcedure()
    .path(["kube", "get"])
    .input(GetInputSchema)
    .output(z.array(ObjectSchema))
    .meta({ ...META, args: ["kind", "name"], description: "Read the objects of one kind of a Kubernetes cluster as JSON. It does not read secrets.", effects: READS })
    .handler(async (input: z.infer<typeof GetInputSchema>, ctx: ProcedureContext) => objectsOf(input, input, ctx))
    .build();

  const nodes = createProcedure()
    .path(["kube", "nodes"])
    .input(NodesInputSchema)
    .output(z.array(NodeSchema))
    .meta({ ...META, args: [], description: "List the nodes of a cluster with their state, roles, version and problems", effects: READS })
    .handler(async (input: z.infer<typeof NodesInputSchema>, ctx: ProcedureContext) => (await objectsOf({ kind: "nodes", selector: input.selector }, input, ctx)).map(nodeRecord))
    .build();

  const apply = createProcedure()
    .path(["kube", "apply"])
    .input(ApplyInputSchema)
    .output(z.array(AppliedSchema))
    .meta({ ...META, args: [], description: "Apply objects to a cluster, and give what happened to each one", effects: CHANGES })
    .handler(async (input: z.infer<typeof ApplyInputSchema>, ctx: ProcedureContext) => parseApplied(await kube("apply", applyArgs(input.dryRun), input, ctx, JSON.stringify({ apiVersion: "v1", kind: "List", items: input.objects }))))
    .build();

  const remove = createProcedure()
    .path(["kube", "delete"])
    .input(DeleteInputSchema)
    .output(DoneSchema)
    .meta({ ...META, args: ["kind", "name"], description: "Delete objects of a cluster. An object that is not there is no error.", effects: CHANGES })
    .handler(async (input: z.infer<typeof DeleteInputSchema>, ctx: ProcedureContext) => ({ objects: parseNames(await kube("delete", deleteArgs(input, input), input, ctx)) }))
    .build();

  const wait = createProcedure()
    .path(["kube", "wait"])
    .input(WaitInputSchema)
    .output(WaitedSchema)
    .meta({ ...META, args: ["kind", "name"], description: "Wait until objects have a condition. At the time limit, met is false.", effects: READS })
    .handler(async (input: z.infer<typeof WaitInputSchema>, ctx: ProcedureContext) => {
      const { met, stdout } = await waited("wait", waitArgs(input, input.condition, input.timeoutSeconds), input, ctx);
      return { met, objects: parseNames(stdout) };
    })
    .build();

  const rollout = createProcedure()
    .path(["kube", "rollout"])
    .input(RolloutInputSchema)
    .output(z.object({ met: z.boolean().describe("False when the time limit came first") }))
    .meta({ ...META, args: ["name"], description: "Wait for the end of the rollout of a workload, with an optional restart of its pods first", effects: { ...CHANGES, idempotent: false } })
    .handler(async (input: z.infer<typeof RolloutInputSchema>, ctx: ProcedureContext) => {
      const target = `${input.kind}/${input.name}`;
      if (input.restart) await kube("rollout restart", ["rollout", "restart", target], input, ctx);
      const { met } = await waited("rollout status", ["rollout", "status", target, `--timeout=${input.timeoutSeconds}s`], input, ctx);
      return { met };
    })
    .build();

  const scale = createProcedure()
    .path(["kube", "scale"])
    .input(ScaleInputSchema)
    .output(DoneSchema)
    .meta({ ...META, args: ["name", "replicas"], description: "Set the count of the pods of a workload", effects: CHANGES })
    .handler(async (input: z.infer<typeof ScaleInputSchema>, ctx: ProcedureContext) => ({ objects: parseNames(await kube("scale", ["scale", ...targetArgs(input), `--replicas=${input.replicas}`, "--output=name"], input, ctx)) }))
    .build();

  const logs = createProcedure()
    .path(["kube", "logs"])
    .input(LogsInputSchema)
    .output(z.object({ text }))
    .meta({ ...META, args: ["name"], description: "Read the last log lines of a pod, of a workload or of the pods of a selector", effects: READS })
    .handler(async (input: z.infer<typeof LogsInputSchema>, ctx: ProcedureContext) => ({ text: await kube("logs", logsArgs(input), input, ctx) }))
    .build();

  const mark = createProcedure()
    .path(["kube", "mark"])
    .input(MarkInputSchema)
    .output(DoneSchema)
    .meta({ ...META, args: ["mark", "kind", "name"], description: "Set or remove labels or annotations of objects", effects: CHANGES })
    .handler(async (input: z.infer<typeof MarkInputSchema>, ctx: ProcedureContext) => {
      const verb = input.mark === "label" ? "label" : "annotate";
      return { objects: parseNames(await kube(verb, markArgs(verb, input, input.values), input, ctx)) };
    })
    .build();

  const cordon = createProcedure()
    .path(["kube", "cordon"])
    .input(CordonInputSchema)
    .output(z.object({ schedulable: z.boolean() }))
    .meta({ ...META, args: ["node"], description: "Stop new pods on a node, or let them come again", effects: { ...CHANGES, destructive: false } })
    .handler(async (input: z.infer<typeof CordonInputSchema>, ctx: ProcedureContext) => {
      const verb = input.on ? "cordon" : "uncordon";
      await kube(verb, [verb, input.node], input, ctx);
      return { schedulable: !input.on };
    })
    .build();

  const drain = createProcedure()
    .path(["kube", "drain"])
    .input(DrainInputSchema)
    .output(z.object({ drained: z.boolean().describe("False when the time limit came first") }))
    .meta({ ...META, args: ["node"], description: "Move the pods of a node to other nodes, and stop new pods on it. The pods of daemon sets stay.", effects: CHANGES })
    .handler(async (input: z.infer<typeof DrainInputSchema>, ctx: ProcedureContext) => {
      const result = await tryKube("drain", drainArgs(input.node, input), input, ctx);
      if (!result.success && (answerCode(result) === undefined || !/global timeout reached|timed out/.test(result.stderr))) throw failure("kubectl drain", result);
      return { drained: result.success };
    })
    .build();

  const version = createProcedure()
    .path(["kube", "version"])
    .input(VersionInputSchema)
    .output(VersionSchema)
    .meta({ ...META, args: [], description: "Give the version of kubectl and of the API server, or found false when the host does not have kubectl", effects: { reads: ["process", "kubernetes"], writes: [], idempotent: true } })
    .handler(async (input: z.infer<typeof VersionInputSchema>, ctx: ProcedureContext) => {
      // A host with no program is an answer, not a failure: no run, and no error span
      if (findProgram(KUBECTL, kubectlSearch) === undefined) return { found: false };
      const result = await tryKube("version", ["version", ...(input.server ? [] : ["--client"]), "--output=json"], input, ctx);
      if (programNotFound(result)) return { found: false };
      if (!result.success) throw failure("kubectl version", result);
      return { found: true, ...parseKubectlVersion(result.stdout) };
    })
    .build();

  const clusters = createProcedure()
    .path(["kind", "clusters"])
    .input(KindInputSchema)
    .output(z.array(text))
    .meta({ ...META, args: [], description: "List the kind clusters of the local Docker", effects: { reads: ["docker"], writes: [], idempotent: true } })
    .handler(async (input: z.infer<typeof KindInputSchema>, ctx: ProcedureContext) => parseClusters(await kindRun("get clusters", ["get", "clusters"], input.timeoutSeconds, ctx)))
    .build();

  const createCluster = createProcedure()
    .path(["kind", "create"])
    .input(CreateClusterInputSchema)
    .output(z.object({ name: text, context: text.describe("The context of the new cluster in the kubeconfig file") }))
    .meta({ ...META, args: ["name"], description: "Make a Kubernetes cluster in the local Docker with kind", effects: KIND_CHANGES })
    .handler(async (input: z.infer<typeof CreateClusterInputSchema>, ctx: ProcedureContext) => {
      const config = input.config === undefined ? undefined : JSON.stringify({ kind: "Cluster", apiVersion: "kind.x-k8s.io/v1alpha4", ...input.config });
      await kindRun("create cluster", createClusterArgs({ ...input, config: config !== undefined, kubeconfig }), input.timeoutSeconds, ctx, config);
      return { name: input.name, context: `kind-${input.name}` };
    })
    .build();

  const deleteCluster = createProcedure()
    .path(["kind", "delete"])
    .input(DeleteClusterInputSchema)
    .output(z.object({ name: text }))
    .meta({ ...META, args: ["name"], description: "Delete a kind cluster and its context", effects: { ...KIND_CHANGES, idempotent: true } })
    .handler(async (input: z.infer<typeof DeleteClusterInputSchema>, ctx: ProcedureContext) => {
      await kindRun("delete cluster", ["delete", "cluster", `--name=${input.name}`, ...(kubeconfig === undefined ? [] : [`--kubeconfig=${kubeconfig}`])], input.timeoutSeconds, ctx);
      return { name: input.name };
    })
    .build();

  const load = createProcedure()
    .path(["kind", "load"])
    .input(LoadInputSchema)
    .output(z.object({ images: z.array(text) }))
    .meta({ ...META, args: ["images"], description: "Copy images of the local Docker to each node of a kind cluster", effects: { ...KIND_CHANGES, idempotent: true, destructive: false } })
    .handler(async (input: z.infer<typeof LoadInputSchema>, ctx: ProcedureContext) => {
      await kindRun("load docker-image", ["load", "docker-image", `--name=${input.name}`, ...input.images], input.timeoutSeconds, ctx);
      return { images: input.images };
    })
    .build();

  const kindVersion = createProcedure()
    .path(["kind", "version"])
    .input(KindInputSchema)
    .output(z.object({ found: z.boolean(), version: text.optional() }))
    .meta({ ...META, args: [], description: "Give the version of kind, or found false when the host does not have it", effects: { reads: ["process"], writes: [], idempotent: true } })
    .handler(async (input: z.infer<typeof KindInputSchema>, ctx: ProcedureContext) => {
      if (findProgram(KIND, kindSearch) === undefined) return { found: false };
      return { found: true, version: parseKindVersion(await kindRun("version", ["version"], input.timeoutSeconds, ctx)) };
    })
    .build();

  return [
    get,
    nodes,
    lists("pods", "pods", PodSchema, podRecord, "List the pods of a cluster with their phase, node, restarts and wait reason"),
    lists("workloads", "deployments.apps,statefulsets.apps,daemonsets.apps", WorkloadSchema, workloadRecord, "List the deployments, stateful sets and daemon sets with their counts of pods"),
    lists("services", "services", ServiceSchema, serviceRecord, "List the services of a cluster with their addresses and ports"),
    lists("events", "events", EventSchema, eventRecord, "List the events of a cluster with their reason and object"),
    apply,
    remove,
    wait,
    rollout,
    scale,
    logs,
    mark,
    cordon,
    drain,
    version,
    clusters,
    createCluster,
    deleteCluster,
    load,
    kindVersion,
  ];
}

/** The procedures of this package with the default programs */
export const kubeProcedures: AnyProcedure[] = createKubeProcedures();
