/**
 * The argument lists of `tc` and `iptables`, as pure functions with no process. Each value has a schema that refuses a
 * first `-`. So no program can read a value as an option.
 */

import * as z from "zod";

/** The name of a network device: the rule of Linux, with no first `-` */
export const DeviceSchema: z.ZodString = z.string().max(15).regex(/^[A-Za-z0-9][A-Za-z0-9._@-]*$/, "a device name starts with a letter or a digit, for example eth0");

/** The name or the id of a container: the rule of Docker */
export const ContainerSchema: z.ZodString = z.string().max(255).regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, "a container is a name or an id");

/** The name of a chain. The limit of iptables is 28 characters. */
export const ChainSchema: z.ZodString = z.string().max(28).regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, "a chain name starts with a letter or a digit");

const share = (what: string): z.ZodOptional<z.ZodNumber> => z.number().min(0).max(100).optional().describe(`The part of the packets that ${what}, in percent`);

/** The settings of the qdisc `netem`: the faults of a link */
export interface Netem {
  readonly delayMs?: number | undefined;
  readonly jitterMs?: number | undefined;
  readonly lossPercent?: number | undefined;
  readonly duplicatePercent?: number | undefined;
  readonly corruptPercent?: number | undefined;
  readonly reorderPercent?: number | undefined;
  readonly rateBits?: number | undefined;
  readonly limit?: number | undefined;
}
/** The schema of the settings of `netem` */
export const NetemSchema: z.ZodType<Netem> = z
  .strictObject({
    delayMs: z.number().min(0).max(3_600_000).optional().describe("The delay of each packet, in milliseconds"),
    jitterMs: z.number().min(0).max(3_600_000).optional().describe("The change of the delay up and down, in milliseconds"),
    lossPercent: share("get lost"),
    duplicatePercent: share("go two times"),
    corruptPercent: share("get one wrong bit"),
    reorderPercent: share("go with no delay, before the packets that wait"),
    rateBits: z.number().int().positive().max(1e12).optional().describe("The rate of the link, in bits per second"),
    limit: z.number().int().min(1).max(10_000_000).optional().describe("The most packets in the queue (default of Linux: 1000)"),
  })
  .refine((netem) => Object.values(netem).some((value) => value !== undefined), "give one setting of netem or more")
  .refine((netem) => (netem.jitterMs === undefined && netem.reorderPercent === undefined) || netem.delayMs !== undefined, "jitterMs and reorderPercent need delayMs");

/** The settings of the qdisc `tbf`: a link with a rate and a bucket */
export interface Tbf {
  readonly rateBits: number;
  readonly burstBytes: number;
  readonly latencyMs?: number | undefined;
  readonly limitBytes?: number | undefined;
}
/** The schema of the settings of `tbf` */
export const TbfSchema: z.ZodType<Tbf> = z
  .strictObject({
    rateBits: z.number().int().positive().max(1e12).describe("The rate of the link, in bits per second"),
    burstBytes: z.number().int().min(1).max(1e9).describe("The size of the bucket, in bytes. It must be longer than one frame."),
    latencyMs: z.number().positive().max(3_600_000).optional().describe("The most time of a packet in the queue, in milliseconds"),
    limitBytes: z.number().int().min(1).max(1e9).optional().describe("The size of the queue, in bytes"),
  })
  .refine((tbf) => (tbf.latencyMs === undefined) !== (tbf.limitBytes === undefined), "give exactly one of latencyMs and limitBytes");

/** This function gives a number with no exponent, because `tc` reads no `1e-7`. */
const decimal = (value: number): string => (Number.isInteger(value) ? String(value) : value.toFixed(6).replace(/\.?0+$/, ""));
/** This function gives the words of one setting, or no word without a value. */
const words = (name: string, value: number | undefined, unit = ""): string[] => (value === undefined ? [] : [name, `${decimal(value)}${unit}`]);

/** This function gives the words of a qdisc `netem`. */
export function netemArgs(netem: Netem): string[] {
  return [
    "netem",
    ...words("delay", netem.delayMs, "ms"),
    ...(netem.jitterMs === undefined ? [] : [`${decimal(netem.jitterMs)}ms`]),
    ...words("loss", netem.lossPercent, "%"),
    ...words("duplicate", netem.duplicatePercent, "%"),
    ...words("corrupt", netem.corruptPercent, "%"),
    ...words("reorder", netem.reorderPercent, "%"),
    ...words("rate", netem.rateBits, "bit"),
    ...words("limit", netem.limit),
  ];
}

/** This function gives the words of a qdisc `tbf`. The unit `b` is a byte for `tc`. */
export function tbfArgs(tbf: Tbf): string[] {
  return ["tbf", ...words("rate", tbf.rateBits, "bit"), ...words("burst", tbf.burstBytes, "b"), ...words("latency", tbf.latencyMs, "ms"), ...words("limit", tbf.limitBytes, "b")];
}

const AddressSchema = z.union([z.cidrv4(), z.ipv4(), z.cidrv6(), z.ipv6()]);
const PortSchema = z.number().int().min(1).max(65_535);

/** One packet rule. A rule takes a packet that agrees with each given field. */
export interface Rule {
  readonly chain: string;
  readonly protocol?: "tcp" | "udp" | "icmp" | undefined;
  readonly source?: string | undefined;
  readonly destination?: string | undefined;
  readonly sourcePort?: number | undefined;
  readonly destinationPort?: number | undefined;
  readonly inDevice?: string | undefined;
  readonly outDevice?: string | undefined;
  readonly states?: readonly ("NEW" | "ESTABLISHED" | "RELATED" | "INVALID")[] | undefined;
  readonly percent?: number | undefined;
  readonly jump: string;
  readonly rejectWith?: string | undefined;
}
/** The schema of a packet rule */
export const RuleSchema: z.ZodType<Rule> = z
  .strictObject({
    chain: ChainSchema.describe("The chain, for example INPUT, OUTPUT, FORWARD or a chain of your own"),
    protocol: z.enum(["tcp", "udp", "icmp"]).optional().describe("The protocol. Without it, the rule takes each protocol."),
    source: AddressSchema.optional().describe("The address or the network that sends, for example 10.0.0.0/8"),
    destination: AddressSchema.optional().describe("The address or the network that gets the packet"),
    sourcePort: PortSchema.optional(),
    destinationPort: PortSchema.optional(),
    inDevice: DeviceSchema.optional().describe("The device on which the packet comes in"),
    outDevice: DeviceSchema.optional().describe("The device on which the packet goes out"),
    states: z.array(z.enum(["NEW", "ESTABLISHED", "RELATED", "INVALID"])).min(1).max(4).optional().describe("The states of the connection"),
    percent: z.number().gt(0).max(100).optional().describe("The part of the packets that the rule takes, in percent"),
    jump: ChainSchema.describe("The target: ACCEPT, DROP, REJECT, RETURN or a chain of your own"),
    rejectWith: z.enum(["tcp-reset", "icmp-port-unreachable", "icmp-host-unreachable", "icmp-net-unreachable", "icmp-admin-prohibited", "icmp6-port-unreachable", "icmp6-adm-prohibited"]).optional().describe("The answer of REJECT"),
  })
  .refine((rule) => (rule.sourcePort === undefined && rule.destinationPort === undefined) || rule.protocol === "tcp" || rule.protocol === "udp", "a port needs the protocol tcp or udp")
  .refine((rule) => rule.rejectWith === undefined || rule.jump === "REJECT", "rejectWith needs the jump REJECT")
  .refine((rule) => rule.rejectWith !== "tcp-reset" || rule.protocol === "tcp", "tcp-reset needs the protocol tcp");

const pair = (name: string, value: string | number | undefined): string[] => (value === undefined ? [] : [name, String(value)]);

/** This function gives the words of one rule, after its chain. `iptables` finds a rule again only from the same words. */
export function ruleArgs(rule: Rule): string[] {
  return [
    ...pair("--protocol", rule.protocol),
    ...pair("--source", rule.source),
    ...pair("--destination", rule.destination),
    ...pair("--in-interface", rule.inDevice),
    ...pair("--out-interface", rule.outDevice),
    ...pair("--sport", rule.sourcePort),
    ...pair("--dport", rule.destinationPort),
    ...(rule.states === undefined ? [] : ["--match", "conntrack", "--ctstate", rule.states.join(",")]),
    ...(rule.percent === undefined ? [] : ["--match", "statistic", "--mode", "random", "--probability", decimal(rule.percent / 100)]),
    "--jump",
    rule.jump,
    ...pair("--reject-with", rule.rejectWith),
  ];
}
