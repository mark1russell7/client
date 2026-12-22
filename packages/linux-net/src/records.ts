/** The parsers of the output of `tc` and `iptables`, as pure functions with no process. */

import { isRecord, numberOf, textOf } from "@mark1russell7/optional/read";
import { parseJsonOutput } from "@procedures/shell/cli";

/** One qdisc of a device, with its counts */
export interface QdiscRecord {
  readonly kind: string;
  readonly device?: string | undefined;
  readonly handle?: string | undefined;
  readonly parent?: string | undefined;
  readonly root: boolean;
  /** The settings in the words of `tc`: a time in seconds, a part from 0 to 1, a rate in bytes per second */
  readonly options: Readonly<Record<string, unknown>>;
  readonly packets: number;
  readonly bytes: number;
  readonly drops: number;
  /** The packets in the queue */
  readonly queued: number;
}

const amount = (value: unknown, key: string): number => numberOf(value, key) ?? 0;

/** This function reads the output of `tc -statistics -json qdisc show`. A device with no qdisc gives an empty list. */
export function parseQdiscs(stdout: string): QdiscRecord[] {
  if (stdout.trim() === "") return [];
  const value = parseJsonOutput(stdout);
  if (!Array.isArray(value)) throw new Error("tc gave no list of qdiscs");
  return value.filter(isRecord).flatMap((qdisc) => {
    const kind = textOf(qdisc, "kind");
    if (kind === undefined) return [];
    return {
      kind,
      device: textOf(qdisc, "dev"),
      handle: textOf(qdisc, "handle"),
      parent: textOf(qdisc, "parent"),
      root: qdisc["root"] === true,
      options: isRecord(qdisc["options"]) ? qdisc["options"] : {},
      packets: amount(qdisc, "packets"),
      bytes: amount(qdisc, "bytes"),
      drops: amount(qdisc, "drops"),
      queued: amount(qdisc, "qlen"),
    };
  });
}

/** One chain of a table. Only a chain of the kernel has a policy. */
export interface ChainRecord {
  readonly name: string;
  readonly policy?: string | undefined;
}
/** One rule: its chain and its words after the chain */
export interface RuleRecord {
  readonly chain: string;
  readonly rule: string;
}
/** The chains and the rules of a table, in their order */
export interface TableRecord {
  readonly chains: ChainRecord[];
  readonly rules: RuleRecord[];
}

/** This function reads the output of `iptables --list-rules`. */
export function parseTable(stdout: string): TableRecord {
  const table: TableRecord = { chains: [], rules: [] };
  for (const line of stdout.split("\n")) {
    const [, option, name = "", rest = ""] = /^-([PNA]) (\S+)(?: (.*))?$/.exec(line.trim()) ?? [];
    if (option === "P") table.chains.push({ name, policy: rest.split(" ")[0] });
    else if (option === "N") table.chains.push({ name });
    else if (option === "A") table.rules.push({ chain: name, rule: rest });
  }
  return table;
}
