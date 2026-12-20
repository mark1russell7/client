/**
 * The procedures of `@procedures/systemctl`.
 *
 * | Procedure | Command |
 * | --- | --- |
 * | `systemctl.show` | `show [--property=…] -- <unit>` |
 * | `systemctl.isActive` | `is-active -- <unit>` |
 * | `systemctl.isEnabled` | `is-enabled -- <unit>` |
 * | `systemctl.start`, `stop`, `restart` | `<verb> -- <units>` |
 * | `systemctl.enable`, `disable` | `<verb> [--now] -- <units>` |
 * | `systemctl.daemonReload` | `daemon-reload` |
 * | `systemctl.setProperty` | `set-property [--runtime] -- <unit> <name>=<value>` |
 *
 * Each run is a nested `shell.run` call with argv, the runner of `defineCliTool()`. So each run
 * has a span of kind CLIENT, for example `systemctl restart`, and a point of the histogram
 * `procedure.cli.duration`. A failure has a log record in the trace. No span, point or record has
 * a unit name, a value or the output.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { CliToolError, defineCliTool, requireProgram, type FindProgramOptions, type ProgramSpec } from "@procedures/shell/cli";
import * as z from "zod";
import { parseShow, parseStateWord } from "./parse.js";
import { PropertySchema, UnitSchema } from "./units.js";

/** The `systemctl` of systemd */
export const SYSTEMCTL: ProgramSpec = {
  name: "systemctl",
  env: ["SYSTEMCTL_EXE"],
  installed: (platform) => (platform === "linux" ? ["/usr/bin/systemctl", "/bin/systemctl"] : []),
  install: "systemd, which only Linux has",
};

/** The settings of the host. The procedure input cannot change them. */
export interface SystemctlProceduresOptions extends FindProgramOptions {
  /** The program. Without it, the search finds `systemctl` at each call. */
  readonly executable?: string | undefined;
}

/** The fields of each input */
const COMMON = {
  user: z.boolean().default(false).describe("True for the units of the user (--user), false for the units of the system (default)"),
  timeout: z.number().int().positive().default(60_000).describe("The time limit, in milliseconds (default: 60000)"),
  executable: z.never({ error: "systemctl takes its program from the host: give executable to createSystemctlModule()" }).optional(),
};
const units = z.array(UnitSchema).min(1).max(100).describe("The unit names, for example nginx.service");

const ShowInputSchema = z.object({
  unit: UnitSchema.describe("The unit name"),
  properties: z.array(PropertySchema).min(1).max(100).optional().describe("The properties of the answer. Without them, the answer has all the properties."),
  ...COMMON,
});
const StateInputSchema = z.object({ unit: UnitSchema.describe("The unit name"), ...COMMON });
const UnitsInputSchema = z.object({ units, ...COMMON });
const EnableInputSchema = z.object({ units, now: z.boolean().default(false).describe("True to also start or stop the units (--now)"), ...COMMON });
const ReloadInputSchema = z.object(COMMON);
const SetPropertyInputSchema = z.object({
  unit: UnitSchema.describe("The unit name"),
  properties: z
    .record(PropertySchema, z.string().max(4_096).regex(/^[^\n\0]*$/, "a value is one line"))
    .refine((value) => Object.keys(value).length > 0, "give one property or more")
    .describe("The values of the properties, for example { MemoryMax: '2G' }. An empty value resets a property."),
  runtime: z.boolean().default(false).describe("True for a change that ends at the next boot (--runtime)"),
  ...COMMON,
});

/** The output of `systemctl.show` */
export interface ShowOutput {
  /** False when systemd does not find the unit. It is known only when the answer has `LoadState`. */
  found: boolean;
  /** The properties, by name */
  properties: Record<string, string>;
}
const ShowOutputSchema = z.object({ found: z.boolean(), properties: z.record(z.string(), z.string()) });

/** The output of `systemctl.isActive` */
export interface IsActiveOutput {
  /** True for the state `active` or `reloading` */
  active: boolean;
  /** The state word, for example `active`, `inactive` or `failed` */
  state: string;
}
const IsActiveOutputSchema = z.object({ active: z.boolean(), state: z.string() });

/** The output of `systemctl.isEnabled` */
export interface IsEnabledOutput {
  /** True when `systemctl` ends with code 0 */
  enabled: boolean;
  /** The state word, for example `enabled`, `static`, `disabled`, `masked` or `not-found` */
  state: string;
}
const IsEnabledOutputSchema = z.object({ enabled: z.boolean(), state: z.string() });

/** The output of a command that changes units */
export interface ChangeOutput {
  /** The messages of `systemctl`, for example the links that `enable` made */
  message: string;
}
const ChangeOutputSchema = z.object({ message: z.string() });

/** The arguments before the verb of each run */
function scopeArgs(user: boolean): string[] {
  return user ? ["--user", "--no-pager", "--no-ask-password"] : ["--no-pager", "--no-ask-password"];
}

/** The fixed environment of each run: no colors, and messages in English */
const ENV: Record<string, string> = { LC_ALL: "C", SYSTEMD_COLORS: "0" };

/** The exit codes of each question that are an answer: `is-active` 3 and 4, `is-enabled` 1 and 4 */
const ANSWER_CODES: Readonly<Record<string, readonly number[]>> = { "is-active": [3, 4], "is-enabled": [1, 4] };

/** The verbs of the runs: the name of each span and the attribute of each metric point */
const VERBS = ["show", "is-active", "is-enabled", "start", "stop", "restart", "enable", "disable", "daemon-reload", "set-property"] as const;
type Verb = (typeof VERBS)[number];

/** This function tells if an argument is a verb. */
const isVerb = (arg: string): arg is Verb => (VERBS as readonly string[]).includes(arg);

/** This function gives the verb of an argument list: its first verb, so a unit with the name of a verb does not count. */
function verbOf(args: readonly string[]): Verb | undefined {
  return args.find(isVerb);
}

const FS_ROOT = { refuse: "systemctl changes the services of the whole host, and a root of the files cannot confine it" };
const COMMON_META = { output: "json", calls: ["shell.run"], fsRoot: FS_ROOT } as const;

/** This function gives the procedures of this package with the settings of the host. */
export function createSystemctlProcedures(options: SystemctlProceduresOptions = {}): AnyProcedure[] {
  const tool = defineCliTool({
    name: "systemctl",
    resolve: () => requireProgram(SYSTEMCTL, options),
    operation: verbOf,
    answerExitCode: (exitCode, args) => ANSWER_CODES[verbOf(args) ?? ""]?.includes(exitCode) === true,
  });

  const argsOf = (user: boolean, verb: Verb, flags: readonly string[] = [], operands?: readonly string[]): string[] => [
    ...scopeArgs(user),
    verb,
    ...flags,
    ...(operands === undefined ? [] : ["--", ...operands]),
  ];

  /** This function runs a command that must end with code 0. */
  const change = async (args: string[], timeout: number, ctx: ProcedureContext): Promise<ChangeOutput> => {
    const result = await tool.call(args, { timeout, env: ENV }, ctx);
    if (result.exitCode !== 0) throw new CliToolError(`systemctl ${verbOf(args)} failed (exit ${result.exitCode}): ${result.stderr.trim()}`, result.exitCode, result.stderr);
    // systemctl writes the links of enable and disable to the standard error
    return { message: [result.stdout, result.stderr].map((text) => text.trim()).filter((text) => text !== "").join("\n") };
  };

  /** This function asks for a state word. A run with no word is a failure, for example with no bus. */
  const question = async (verb: "is-active" | "is-enabled", user: boolean, unit: string, timeout: number, ctx: ProcedureContext) => {
    const result = await tool.call(argsOf(user, verb, [], [unit]), { timeout, env: ENV }, ctx);
    const state = parseStateWord(result.stdout);
    if (state === undefined) throw new CliToolError(`systemctl ${verb} failed (exit ${result.exitCode}): ${result.stderr.trim()}`, result.exitCode, result.stderr);
    return { exitCode: result.exitCode, state };
  };

  const show = createProcedure()
    .path(["systemctl", "show"])
    .input(ShowInputSchema)
    .output(ShowOutputSchema)
    .meta({ ...COMMON_META, args: ["unit"], description: "Give the properties of a systemd unit as data, and found false for a unit that does not exist", effects: { reads: ["process"], writes: [], idempotent: true } })
    .handler(async (input: z.infer<typeof ShowInputSchema>, ctx: ProcedureContext): Promise<ShowOutput> => {
      const flags = input.properties === undefined ? [] : [`--property=${input.properties.join(",")}`];
      const result = await tool.call(argsOf(input.user, "show", flags, [input.unit]), { timeout: input.timeout, env: ENV }, ctx);
      if (result.exitCode !== 0) throw new CliToolError(`systemctl show failed (exit ${result.exitCode}): ${result.stderr.trim()}`, result.exitCode, result.stderr);
      const properties = parseShow(result.stdout);
      return { found: properties["LoadState"] !== "not-found", properties };
    })
    .build();

  const isActive = createProcedure()
    .path(["systemctl", "isActive"])
    .input(StateInputSchema)
    .output(IsActiveOutputSchema)
    .meta({ ...COMMON_META, args: ["unit"], description: "Tell if a systemd unit is active, and give its state word", effects: { reads: ["process"], writes: [], idempotent: true } })
    .handler(async (input: z.infer<typeof StateInputSchema>, ctx: ProcedureContext): Promise<IsActiveOutput> => {
      const { exitCode, state } = await question("is-active", input.user, input.unit, input.timeout, ctx);
      return { active: exitCode === 0, state };
    })
    .build();

  const isEnabled = createProcedure()
    .path(["systemctl", "isEnabled"])
    .input(StateInputSchema)
    .output(IsEnabledOutputSchema)
    .meta({ ...COMMON_META, args: ["unit"], description: "Tell if a systemd unit starts at boot or login, and give its state word", effects: { reads: ["process"], writes: [], idempotent: true } })
    .handler(async (input: z.infer<typeof StateInputSchema>, ctx: ProcedureContext): Promise<IsEnabledOutput> => {
      const { exitCode, state } = await question("is-enabled", input.user, input.unit, input.timeout, ctx);
      return { enabled: exitCode === 0, state };
    })
    .build();

  /** This function makes `start`, `stop` or `restart`. */
  const lifecycle = (verb: "start" | "stop" | "restart", description: string, idempotent: boolean): AnyProcedure =>
    createProcedure()
      .path(["systemctl", verb])
      .input(UnitsInputSchema)
      .output(ChangeOutputSchema)
      .meta({ ...COMMON_META, args: ["units"], description, effects: { reads: ["process"], writes: ["process"], idempotent } })
      .handler(async (input: z.infer<typeof UnitsInputSchema>, ctx: ProcedureContext): Promise<ChangeOutput> => change(argsOf(input.user, verb, [], input.units), input.timeout, ctx))
      .build();

  /** This function makes `enable` or `disable`. */
  const enablement = (verb: "enable" | "disable", description: string): AnyProcedure =>
    createProcedure()
      .path(["systemctl", verb])
      .input(EnableInputSchema)
      .output(ChangeOutputSchema)
      .meta({ ...COMMON_META, args: ["units"], description, effects: { reads: ["fs", "process"], writes: ["fs", "process"], idempotent: true } })
      .handler(async (input: z.infer<typeof EnableInputSchema>, ctx: ProcedureContext): Promise<ChangeOutput> =>
        change(argsOf(input.user, verb, input.now ? ["--now"] : [], input.units), input.timeout, ctx)
      )
      .build();

  const daemonReload = createProcedure()
    .path(["systemctl", "daemonReload"])
    .input(ReloadInputSchema)
    .output(ChangeOutputSchema)
    .meta({ ...COMMON_META, args: [], description: "Make systemd read the unit files again", effects: { reads: ["fs"], writes: ["process"], idempotent: true } })
    .handler(async (input: z.infer<typeof ReloadInputSchema>, ctx: ProcedureContext): Promise<ChangeOutput> => change(argsOf(input.user, "daemon-reload"), input.timeout, ctx))
    .build();

  const setProperty = createProcedure()
    .path(["systemctl", "setProperty"])
    .input(SetPropertyInputSchema)
    .output(ChangeOutputSchema)
    .meta({ ...COMMON_META, args: ["unit"], description: "Set properties of a running unit, for example a memory limit, with or without a runtime scope", effects: { reads: ["process"], writes: ["fs", "process"], idempotent: true } })
    .handler(async (input: z.infer<typeof SetPropertyInputSchema>, ctx: ProcedureContext): Promise<ChangeOutput> => {
      const assignments = Object.entries(input.properties).map(([name, value]) => `${name}=${value}`);
      return change(argsOf(input.user, "set-property", input.runtime ? ["--runtime"] : [], [input.unit, ...assignments]), input.timeout, ctx);
    })
    .build();

  return [
    show,
    isActive,
    isEnabled,
    lifecycle("start", "Start systemd units", true),
    lifecycle("stop", "Stop systemd units", true),
    lifecycle("restart", "Restart systemd units, and start the units that do not run", false),
    enablement("enable", "Enable systemd units, so they start at boot or login"),
    enablement("disable", "Disable systemd units"),
    daemonReload,
    setProperty,
  ];
}

/** The procedures of this package with the default program */
export const systemctlProcedures: AnyProcedure[] = createSystemctlProcedures();
