/**
 * The argument list of one run of the Claude Code CLI, from a typed record of options.
 *
 * The builder is pure: it reads no file and no environment. It gives the arguments after the
 * program, and the variables to add to the environment of the process. The prompt is not an
 * argument: the run gives it on stdin.
 */

/** The output formats of `--output-format`. */
export const CLAUDE_OUTPUT_FORMATS = ["text", "json", "stream-json"] as const;

/** One output format of `--output-format`. */
export type ClaudeOutputFormat = (typeof CLAUDE_OUTPUT_FORMATS)[number];

/** The levels of `--effort`. */
export const CLAUDE_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

/** One level of `--effort`. */
export type ClaudeEffort = (typeof CLAUDE_EFFORTS)[number];

/** The modes of `--permission-mode`. */
export const CLAUDE_PERMISSION_MODES = ["acceptEdits", "auto", "bypassPermissions", "manual", "dontAsk", "plan"] as const;

/** One mode of `--permission-mode`. */
export type ClaudePermissionMode = (typeof CLAUDE_PERMISSION_MODES)[number];

/** The options of one run of the CLI. Each option is one flag, or no flag when it is absent. */
export interface ClaudeArgsOptions {
  /** Print mode (`-p`): one run with no prompt on the terminal (default: true). */
  readonly print?: boolean | undefined;
  /** The output format (default: `stream-json`). */
  readonly outputFormat?: ClaudeOutputFormat | undefined;
  /** The flag `--verbose`. The CLI needs it for `stream-json` in print mode, so that is the default. */
  readonly verbose?: boolean | undefined;
  /** The flag `--include-partial-messages`: the stream gets the parts of each text block. */
  readonly includePartialMessages?: boolean | undefined;
  /** The flag `--include-hook-events`: the stream gets the events of each hook. */
  readonly includeHookEvents?: boolean | undefined;
  /** The id of a new session (`--session-id`). It is a UUID. */
  readonly sessionId?: string | undefined;
  /** The id or the name of a session to continue (`--resume`). */
  readonly resume?: string | undefined;
  /** The flag `--fork-session`: a resume gets a new session id. It needs `resume`. */
  readonly forkSession?: boolean | undefined;
  /** The model (`--model`), an alias or a full name. */
  readonly model?: string | undefined;
  /** The effort level (`--effort`). */
  readonly effort?: ClaudeEffort | undefined;
  /** The display name of the session (`--name`). */
  readonly name?: string | undefined;
  /** The most agent turns (`--max-turns`), an integer of 1 or more. */
  readonly maxTurns?: number | undefined;
  /** The most US dollars that the run can spend (`--max-budget-usd`). */
  readonly maxBudgetUsd?: number | undefined;
  /** The MCP configurations (`--mcp-config`): JSON files or JSON texts. */
  readonly mcpConfig?: readonly string[] | undefined;
  /** The flag `--strict-mcp-config`: only the servers of `mcpConfig`. */
  readonly strictMcpConfig?: boolean | undefined;
  /** A settings file or a JSON text (`--settings`). */
  readonly settings?: string | undefined;
  /** The permission mode (`--permission-mode`). */
  readonly permissionMode?: ClaudePermissionMode | undefined;
  /** The tools that need no permission (`--allowedTools`). */
  readonly allowedTools?: readonly string[] | undefined;
  /** The tools that the run cannot use (`--disallowedTools`). */
  readonly disallowedTools?: readonly string[] | undefined;
  /** More folders that the agent can reach (`--add-dir`). */
  readonly addDirs?: readonly string[] | undefined;
  /** A text to add after the default system prompt (`--append-system-prompt`). */
  readonly appendSystemPrompt?: string | undefined;
  /** The flag `--no-session-persistence`: the CLI does not save the session. */
  readonly noSessionPersistence?: boolean | undefined;
  /** The variables to add to the environment of the process. */
  readonly env?: Readonly<Record<string, string>> | undefined;
}

/** The argument list and the environment of one run. */
export interface ClaudeCommand {
  /** The arguments after the program, with no shell. */
  readonly args: string[];
  /** The variables to add to the environment of the process. */
  readonly env: Record<string, string>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** This function refuses an empty value and a list value that the CLI reads as a flag. */
function value(flag: string, text: string): string {
  if (text.length === 0) throw new Error(`claude: ${flag} needs a value that is not empty`);
  if (text.startsWith("-")) throw new Error(`claude: the value of ${flag} starts with "-", and the CLI reads it as a flag`);
  return text;
}

/** This function gives one flag and its value. A value that starts with "-" goes in the form `--flag=value`. */
function pair(flag: string, text: string): string[] {
  if (text.length === 0) throw new Error(`claude: ${flag} needs a value that is not empty`);
  return text.startsWith("-") ? [`${flag}=${text}`] : [flag, text];
}

function oneOf<T extends string>(flag: string, text: T, allowed: readonly T[]): T {
  if (!allowed.includes(text)) throw new Error(`claude: "${text}" is not a value of ${flag} (${allowed.join(", ")})`);
  return text;
}

/**
 * This function gives the argument list of one run, and the variables of its environment. It
 * throws a clear error for a value that the CLI refuses. A list value cannot start with "-".
 */
export function buildClaudeCommand(options: ClaudeArgsOptions = {}): ClaudeCommand {
  const args: string[] = [];
  const flag = (name: string, on: boolean | undefined): void => {
    if (on === true) args.push(name);
  };
  const single = (name: string, text: string | undefined): void => {
    if (text !== undefined) args.push(...pair(name, text));
  };
  const list = (name: string, texts: readonly string[] | undefined): void => {
    if (texts === undefined || texts.length === 0) return;
    args.push(name, ...texts.map((text) => value(name, text)));
  };

  const print = options.print ?? true;
  const format = oneOf("--output-format", options.outputFormat ?? "stream-json", CLAUDE_OUTPUT_FORMATS);
  if (print) args.push("-p", "--output-format", format);
  else if (options.outputFormat !== undefined) throw new Error("claude: --output-format works only in print mode");
  flag("--verbose", options.verbose ?? (print && format === "stream-json"));
  flag("--include-partial-messages", options.includePartialMessages);
  flag("--include-hook-events", options.includeHookEvents);

  if (options.sessionId !== undefined && !UUID.test(options.sessionId)) throw new Error(`claude: "${options.sessionId}" is not a session UUID`);
  if (options.sessionId !== undefined && options.resume !== undefined && options.forkSession !== true) {
    throw new Error("claude: --session-id with --resume needs --fork-session");
  }
  if (options.forkSession === true && options.resume === undefined) throw new Error("claude: --fork-session needs --resume");
  single("--session-id", options.sessionId);
  single("--resume", options.resume);
  flag("--fork-session", options.forkSession);

  single("--model", options.model);
  if (options.effort !== undefined) args.push("--effort", oneOf("--effort", options.effort, CLAUDE_EFFORTS));
  single("--name", options.name);
  if (options.maxTurns !== undefined) {
    if (!Number.isSafeInteger(options.maxTurns) || options.maxTurns < 1) throw new Error(`claude: --max-turns needs an integer of 1 or more, not ${options.maxTurns}`);
    args.push("--max-turns", String(options.maxTurns));
  }
  if (options.maxBudgetUsd !== undefined) {
    if (!Number.isFinite(options.maxBudgetUsd) || options.maxBudgetUsd <= 0) throw new Error(`claude: --max-budget-usd needs an amount more than 0, not ${options.maxBudgetUsd}`);
    args.push("--max-budget-usd", String(options.maxBudgetUsd));
  }

  flag("--strict-mcp-config", options.strictMcpConfig);
  list("--mcp-config", options.mcpConfig);
  single("--settings", options.settings);
  if (options.permissionMode !== undefined) args.push("--permission-mode", oneOf("--permission-mode", options.permissionMode, CLAUDE_PERMISSION_MODES));
  list("--allowedTools", options.allowedTools);
  list("--disallowedTools", options.disallowedTools);
  list("--add-dir", options.addDirs);
  single("--append-system-prompt", options.appendSystemPrompt);
  flag("--no-session-persistence", options.noSessionPersistence);

  const env: Record<string, string> = {};
  for (const [name, text] of Object.entries(options.env ?? {})) {
    if (!ENV_NAME.test(name)) throw new Error(`claude: "${name}" is not a name of an environment variable`);
    env[name] = text;
  }
  return { args, env };
}

/** This function gives only the argument list of `buildClaudeCommand`. */
export function buildClaudeArgs(options: ClaudeArgsOptions = {}): string[] {
  return buildClaudeCommand(options).args;
}
