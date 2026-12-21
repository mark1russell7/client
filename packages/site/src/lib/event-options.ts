/**
 * The state of the page of the event switches: the switches in the query of the URL, so a link keeps a set, and the
 * conflict of each value with the other switches. The switches, the rules and the promises come from
 * `@procedures/eventlog/options`.
 */

import { previewOptions, SWITCHES, type EventOptions, type SwitchInfo, type SwitchName } from "@procedures/eventlog/options";

/** The sets that a reader can start from. */
export const PRESETS: readonly { readonly title: string; readonly options: EventOptions }[] = [
  { title: "The defaults", options: {} },
  { title: "A payment", options: { delivery: { option: "effectively-once" }, order: { option: "key" }, durability: { option: "replica" }, failure: { option: "stop" } } },
  { title: "A work queue", options: { order: { option: "none" }, fanout: { option: "queue" }, retry: { option: "backoff", params: { tries: 8 } } } },
  {
    title: "A live gauge",
    options: { delivery: { option: "at-most-once" }, durability: { option: "file" }, backpressure: { option: "drop-oldest" }, retention: { option: "latest" }, retry: { option: "none" }, failure: { option: "skip" } },
  },
];

type SwitchValue = SwitchInfo["values"][number];

/** This function gives the value of a switch in a set. An absent switch has its first value. */
export function chosenValue(one: SwitchInfo, options: EventOptions): SwitchValue {
  const id = options[one.name]?.option;
  return one.values.find((value) => value.id === id) ?? one.values[0]!;
}

/** This function gives a set with one other value. The numbers of the value are its defaults. */
export function withValue(options: EventOptions, name: SwitchName, option: string): EventOptions {
  return { ...options, [name]: { option } };
}

/** This function gives a set with one other number of the value of a switch. */
export function withParam(options: EventOptions, one: SwitchInfo, param: string, value: number): EventOptions {
  const { id } = chosenValue(one, options);
  return { ...options, [one.name]: { option: id, params: { ...options[one.name]?.params, [param]: value } } };
}

/** This function gives the number of a param in a set. */
export function paramValue(options: EventOptions, one: SwitchInfo, param: string): number {
  const own = options[one.name]?.params?.[param];
  const info = chosenValue(one, options).params?.find((each) => each.name === param);
  return Number(own ?? info?.default);
}

/** This function gives the reason that refuses a value next to the other switches, or `undefined`. */
export function conflictOf(options: EventOptions, name: SwitchName, option: string): string | undefined {
  const preview = previewOptions(withValue(options, name, option));
  return preview.kind === "good" ? undefined : preview.problems.find((problem) => problem.switches.includes(name))?.text;
}

/**
 * This function gives the query of a set: `order=key` or `retention=age_days-30`. A default is not in it. A set that the
 * rules refuse has a query too, because the page shows its problems.
 */
export function queryOf(options: EventOptions): Record<string, string> {
  const query: Record<string, string> = {};
  for (const one of SWITCHES) {
    const value = chosenValue(one, options);
    const params = (value.params ?? []).filter((param) => paramValue(options, one, param.name) !== param.default).map((param) => `${param.name}-${String(paramValue(options, one, param.name))}`);
    if (value !== one.values[0] || params.length > 0) query[one.name] = [value.id, ...params].join("_");
  }
  return query;
}

/** This function reads a set from a query. It leaves out each name, value and number that the switches do not have. */
export function optionsOfQuery(query: URLSearchParams): EventOptions {
  let options: EventOptions = {};
  for (const one of SWITCHES) {
    const [option, ...params] = (query.get(one.name) ?? "").split("_");
    const value = one.values.find((each) => each.id === option);
    if (value === undefined) continue;
    options = withValue(options, one.name, value.id);
    for (const text of params) {
      const [name = "", number = ""] = text.split("-");
      const info = value.params?.find((each) => each.name === name);
      const amount = Number(number);
      if (info !== undefined && number !== "" && Number.isInteger(amount) && amount >= Number(info.min) && amount <= Number(info.max)) options = withParam(options, one, name, amount);
    }
  }
  return options;
}
