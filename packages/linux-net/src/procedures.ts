/**
 * The procedures of `@procedures/linux-net`.
 *
 * | Procedure | Command |
 * | --- | --- |
 * | `tc.show` | `tc -statistics -json qdisc show dev <device>` |
 * | `tc.set` | `tc qdisc replace dev <device> root netem` or `tbf` |
 * | `tc.clear` | `tc qdisc delete dev <device> root` |
 * | `iptables.list` | `iptables --list-rules` |
 * | `iptables.add` | `iptables --check`, then `--insert` or `--append` |
 * | `iptables.remove` | `iptables --check`, then `--delete` |
 * | `iptables.chain` | `iptables --new-chain`, `--flush` or `--delete-chain` |
 *
 * With `container`, each command goes through `docker exec`, so it changes only the network namespace of that container.
 * Without it, the command changes the host. A host must permit that with the option `host`.
 *
 * Each run is a nested `shell.run` call with argv, the runner of `defineCliTool()`. So each run has a span of kind
 * CLIENT, for example `tc qdisc replace`, and a point of the histogram `procedure.cli.duration`. A failure has a log
 * record in the trace. No span, point or record has a container, a device, an address or the output.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { answerCode, commandFailure, defineCliTool, requireProgram, type CliProgram, type CliToolError, type CliToolOutput, type FindProgramOptions, type ProgramSpec } from "@procedures/shell/cli";
import * as z from "zod";
import { ChainSchema, ContainerSchema, DeviceSchema, netemArgs, NetemSchema, ruleArgs, RuleSchema, tbfArgs, TbfSchema, type Rule, type Tbf } from "./argv.js";
import { parseQdiscs, parseTable } from "./records.js";

const linux = (name: string, install: string): ProgramSpec => ({ name, env: [`${name.toUpperCase()}_EXE`], installed: (platform) => (platform === "linux" ? [`/usr/sbin/${name}`, `/sbin/${name}`] : []), install });

/** The `tc` program */
export const TC: ProgramSpec = linux("tc", "tc: the package iproute2");
/** The `iptables` program */
export const IPTABLES: ProgramSpec = linux("iptables", "iptables: the package iptables");
/** The `ip6tables` program */
export const IP6TABLES: ProgramSpec = linux("ip6tables", "ip6tables: the package iptables");
/** The `docker` program, for the commands in a container */
export const DOCKER: ProgramSpec = {
  name: "docker",
  env: ["DOCKER_EXE"],
  installed: (platform) => (platform === "win32" ? [] : ["/usr/bin/docker", "/usr/local/bin/docker", "/opt/homebrew/bin/docker"]),
  install: "docker: Docker Engine or Docker Desktop",
};

/** The settings of the host. The procedure input cannot change them. */
export interface LinuxNetProceduresOptions extends FindProgramOptions {
  /** True to let a call with no `container` change the network of this host. The default is false. */
  readonly host?: boolean | undefined;
  /** The containers that a call can use. Without the list, a call can use each container of Docker. */
  readonly containers?: readonly string[] | undefined;
  /** The `docker` program. Without it, the search finds `docker` at each call. */
  readonly docker?: string | undefined;
  /** The `tc` program of the host. In a container, the program comes from the `PATH` of the container. */
  readonly tc?: string | undefined;
  /** The `iptables` program of the host */
  readonly iptables?: string | undefined;
  /** The `ip6tables` program of the host */
  readonly ip6tables?: string | undefined;
}

/** The verbs of the runs: the name of each span and the attribute of each metric point */
type Verb = "qdisc show" | "qdisc replace" | "qdisc delete" | "list" | "check" | "insert" | "append" | "delete" | "new-chain" | "flush" | "delete-chain";
type Program = "tc" | "iptables" | "ip6tables";

/** The texts of `tc` and the kernel for a device with no qdisc to delete */
const NO_QDISC = /handle of zero|No such file or directory|Cannot find specified qdisc|Invalid handle/i;

const PLACE = {
  container: ContainerSchema.optional().describe("The container whose network the command uses. Without it, the command uses the network of the host."),
  timeoutSeconds: z.number().int().min(1).max(600).default(30).describe("The time limit of the command, in seconds (default: 30)"),
  executable: z.never({ error: "the programs come from the host: give them to createLinuxNetModule()" }).optional(),
};
const DEVICE = { device: DeviceSchema.default("eth0").describe("The network device (default: eth0)") };
const TABLE = {
  table: z.enum(["filter", "nat", "mangle", "raw"]).default("filter").describe("The table (default: filter)"),
  family: z.enum(["ipv4", "ipv6"]).default("ipv4").describe("The family of the addresses. ipv6 uses ip6tables."),
};

const ShowInputSchema = z.object({ device: DeviceSchema.optional().describe("One network device. Without it, the list has the qdiscs of each device."), ...PLACE });
const SetInputSchema = z.object({ ...DEVICE, netem: NetemSchema.optional().describe("The faults of the link"), tbf: TbfSchema.optional().describe("A link with a rate and a bucket"), ...PLACE }).refine((input) => (input.netem === undefined) !== (input.tbf === undefined), "give exactly one of netem and tbf");
const ClearInputSchema = z.object({ ...DEVICE, ...PLACE });
const ListInputSchema = z.object({ chain: ChainSchema.optional().describe("One chain. Without it, the list has each chain of the table."), ...TABLE, ...PLACE });
const RuleInput = { rule: RuleSchema.describe("The packet rule"), ...TABLE, ...PLACE };
const sameFamily = (input: { family: "ipv4" | "ipv6"; rule: { source?: string | undefined; destination?: string | undefined } }): boolean =>
  [input.rule.source, input.rule.destination].every((address) => address === undefined || address.includes(":") === (input.family === "ipv6"));
const FAMILY = "the addresses of the rule are not of the family";
const AddInputSchema = z.object({ ...RuleInput, position: z.enum(["first", "last"]).default("first").describe("The place of the rule in its chain (default: first)") }).refine(sameFamily, FAMILY);
const RemoveInputSchema = z.object(RuleInput).refine(sameFamily, FAMILY);
const ChainInputSchema = z.object({
  chain: ChainSchema.describe("The name of the chain"),
  action: z.enum(["create", "flush", "delete"]).describe("Make the chain, remove its rules, or remove its rules and the chain"),
  ...TABLE,
  ...PLACE,
});

const text = z.string();
const count = z.number();
const QdiscSchema = z.object({
  kind: text,
  device: text.optional(),
  handle: text.optional(),
  parent: text.optional(),
  root: z.boolean(),
  options: z.record(text, z.unknown()).describe("The settings in the words of tc: a time in seconds, a part from 0 to 1, a rate in bytes per second"),
  packets: count,
  bytes: count,
  drops: count,
  queued: count,
});
const TableSchema = z.object({ chains: z.array(z.object({ name: text, policy: text.optional() })), rules: z.array(z.object({ chain: text, rule: text })) });

const FS_ROOT = { refuse: "tc and iptables change the network of a container or of the host, and a root of the files cannot confine them" };
const META = { calls: ["shell.run"], fsRoot: FS_ROOT, output: "json" } as const;
const READS = { reads: ["network", "docker"], writes: [], idempotent: true };
const CHANGES = { reads: ["network", "docker"], writes: ["network", "docker"], idempotent: true, destructive: true };

/** The place of a command: the network of a container or of the host */
interface Place {
  container?: string | undefined;
  timeoutSeconds: number;
}
interface Table {
  table: string;
  family: "ipv4" | "ipv6";
}

/** This function gives the procedures of this package with the settings of the host. */
export function createLinuxNetProcedures(options: LinuxNetProceduresOptions = {}): AnyProcedure[] {
  const { host = false, containers, docker, tc: tcProgram, iptables, ip6tables, ...search } = options;
  const programs: Record<Program, () => string> = {
    tc: () => requireProgram(TC, { ...search, executable: tcProgram }),
    iptables: () => requireProgram(IPTABLES, { ...search, executable: iptables }),
    ip6tables: () => requireProgram(IP6TABLES, { ...search, executable: ip6tables }),
  };

  const programOf = (name: Program, container: string | undefined): CliProgram | string => {
    if (container === undefined) return programs[name]();
    return { command: requireProgram(DOCKER, { ...search, executable: docker }), prefix: ["exec", container, name] };
  };
  const tryRun = async (name: Program, verb: Verb, args: readonly string[], place: Place, ctx: ProcedureContext, answer?: (exitCode: number) => boolean): Promise<CliToolOutput> => {
    const { container } = place;
    if (container === undefined && !host) throw new Error("The host does not permit a change of its own network. Give container.");
    if (container !== undefined && containers !== undefined && !containers.includes(container)) throw new Error("The host does not permit this container");
    const tool = defineCliTool({ name, resolve: () => programOf(name, container), operation: () => verb, answerExitCode: answer });
    return tool.call(args, { timeout: place.timeoutSeconds * 1_000 }, ctx);
  };
  const failure = (name: Program, verb: Verb, result: CliToolOutput): CliToolError => commandFailure(`${name} ${verb} failed`, result, result.stderr.trim().slice(-2_000));
  const run = async (name: Program, verb: Verb, args: readonly string[], place: Place, ctx: ProcedureContext): Promise<string> => {
    const result = await tryRun(name, verb, args, place, ctx);
    if (!result.success) throw failure(name, verb, result);
    return result.stdout;
  };

  const programFor = (input: Table): Program => (input.family === "ipv6" ? "ip6tables" : "iptables");
  /** This function gives the first words: a wait of 5 s for the lock of the tables, and the table. */
  const tableArgs = (input: Table): string[] => ["--wait", "5", "--table", input.table];
  const change = (verb: Verb, words: readonly string[], input: Table & Place, ctx: ProcedureContext): Promise<string> => run(programFor(input), verb, [...tableArgs(input), `--${verb}`, ...words], input, ctx);
  /** This function tells if a chain has a rule. The exit code 1 of `--check` is the answer no. A check that something stopped, or that did not start, is a failure. */
  const has = async (input: Table & Place & { rule: Rule }, ctx: ProcedureContext): Promise<boolean> => {
    const name = programFor(input);
    const result = await tryRun(name, "check", [...tableArgs(input), "--check", input.rule.chain, ...ruleArgs(input.rule)], input, ctx, (exitCode) => exitCode === 1);
    const code = answerCode(result);
    if (code !== 0 && code !== 1) throw failure(name, "check", result);
    return code === 0;
  };

  return [
    createProcedure()
      .path(["tc", "show"])
      .input(ShowInputSchema)
      .output(z.array(QdiscSchema))
      .meta({ ...META, args: ["device"], description: "List the qdiscs of a network device with their settings, packets and drops", effects: READS })
      .handler(async (input: z.infer<typeof ShowInputSchema>, ctx: ProcedureContext) => parseQdiscs(await run("tc", "qdisc show", ["-statistics", "-json", "qdisc", "show", ...(input.device === undefined ? [] : ["dev", input.device])], input, ctx)))
      .build(),
    createProcedure()
      .path(["tc", "set"])
      .input(SetInputSchema)
      .output(z.object({ device: text }))
      .meta({ ...META, args: ["device"], description: "Give the packets that leave a network device a delay, a loss, a rate or another fault. It replaces the root qdisc.", effects: CHANGES })
      .handler(async (input: z.infer<typeof SetInputSchema>, ctx: ProcedureContext) => {
        const qdisc = input.netem === undefined ? tbfArgs(input.tbf as Tbf) : netemArgs(input.netem);
        await run("tc", "qdisc replace", ["qdisc", "replace", "dev", input.device, "root", ...qdisc], input, ctx);
        return { device: input.device };
      })
      .build(),
    createProcedure()
      .path(["tc", "clear"])
      .input(ClearInputSchema)
      .output(z.object({ cleared: z.boolean().describe("False when the device had no qdisc to remove") }))
      .meta({ ...META, args: ["device"], description: "Remove the root qdisc of a network device, with the packets in its queue", effects: CHANGES })
      .handler(async (input: z.infer<typeof ClearInputSchema>, ctx: ProcedureContext) => {
        const result = await tryRun("tc", "qdisc delete", ["qdisc", "delete", "dev", input.device, "root"], input, ctx);
        if (!result.success && (answerCode(result) === undefined || !NO_QDISC.test(result.stderr))) throw failure("tc", "qdisc delete", result);
        return { cleared: result.success };
      })
      .build(),
    createProcedure()
      .path(["iptables", "list"])
      .input(ListInputSchema)
      .output(TableSchema)
      .meta({ ...META, args: ["chain"], description: "List the chains and the packet rules of a table", effects: READS })
      .handler(async (input: z.infer<typeof ListInputSchema>, ctx: ProcedureContext) => parseTable(await run(programFor(input), "list", [...tableArgs(input), "--list-rules", ...(input.chain === undefined ? [] : [input.chain])], input, ctx)))
      .build(),
    createProcedure()
      .path(["iptables", "add"])
      .input(AddInputSchema)
      .output(z.object({ added: z.boolean().describe("False when the chain had the rule") }))
      .meta({ ...META, args: [], description: "Add a packet rule to a chain. A rule that is there stays, and it is not added again.", effects: CHANGES })
      .handler(async (input: z.infer<typeof AddInputSchema>, ctx: ProcedureContext) => {
        if (await has(input, ctx)) return { added: false };
        await change(input.position === "first" ? "insert" : "append", [input.rule.chain, ...ruleArgs(input.rule)], input, ctx);
        return { added: true };
      })
      .build(),
    createProcedure()
      .path(["iptables", "remove"])
      .input(RemoveInputSchema)
      .output(z.object({ removed: z.boolean().describe("False when the chain did not have the rule") }))
      .meta({ ...META, args: [], description: "Remove a packet rule from a chain. A rule that is not there is no error.", effects: CHANGES })
      .handler(async (input: z.infer<typeof RemoveInputSchema>, ctx: ProcedureContext) => {
        if (!(await has(input, ctx))) return { removed: false };
        await change("delete", [input.rule.chain, ...ruleArgs(input.rule)], input, ctx);
        return { removed: true };
      })
      .build(),
    createProcedure()
      .path(["iptables", "chain"])
      .input(ChainInputSchema)
      .output(z.object({ chain: text }))
      .meta({ ...META, args: ["action", "chain"], description: "Make a chain, remove its rules, or remove the chain", effects: { ...CHANGES, idempotent: false } })
      .handler(async (input: z.infer<typeof ChainInputSchema>, ctx: ProcedureContext) => {
        if (input.action === "create") await change("new-chain", [input.chain], input, ctx);
        else await change("flush", [input.chain], input, ctx);
        if (input.action === "delete") await change("delete-chain", [input.chain], input, ctx);
        return { chain: input.chain };
      })
      .build(),
  ];
}

/** The procedures of this package with the default settings */
export const linuxNetProcedures: AnyProcedure[] = createLinuxNetProcedures();
