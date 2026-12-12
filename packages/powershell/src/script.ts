/**
 * The command line and the environment of each PowerShell run, as pure functions with no process.
 *
 * Each run has the same argument list: `-NoProfile -NonInteractive -EncodedCommand <wrapper>`. The
 * wrapper is a fixed script of this package. Three environment variables give the script of the
 * caller, its parameters and the depth of the JSON to the wrapper. They are not on the command line.
 * Thus a value of the caller does not become code of the command line. Also, the length limit of
 * the command line does not apply to the script.
 *
 * The wrapper:
 * 1. Reads the three variables and removes them. A program that the script starts does not get them.
 * 2. Gives the parameters to the script as the variable `$params`.
 * 3. Parses the script, then starts it with each stream in the pipeline (`*>&1`).
 * 4. Writes one JSON document on the last line of the standard output. The document has the values
 *    of the pipeline and the messages of the warning, verbose, debug and information streams.
 * 5. For an error, writes a document with the error record and exits with code 1.
 *
 * `parse.ts` reads the document.
 */

/** The environment variable that holds the script of the caller */
export const SCRIPT_VARIABLE = "PROCEDURES_POWERSHELL_SCRIPT";

/** The environment variable that holds the parameters of the script, as JSON */
export const PARAMS_VARIABLE = "PROCEDURES_POWERSHELL_PARAMS";

/** The environment variable that holds the depth of the JSON of each value */
export const DEPTH_VARIABLE = "PROCEDURES_POWERSHELL_DEPTH";

/**
 * The maximum length of the script and of the JSON of the parameters, in characters. Windows
 * keeps at most 32767 characters in one environment variable.
 */
export const MAX_VALUE_LENGTH = 32_000;

/** The default depth of the JSON of each value: the levels of objects in a value */
export const DEFAULT_DEPTH = 4;

/** The maximum depth of the JSON of each value. ConvertTo-Json accepts at most 100. */
export const MAX_DEPTH = 98;

/**
 * The wrapper script. It writes the result document as the last line of the standard output. Its
 * variables start with `$__wrap_`, so a script of a caller does not change them by chance.
 */
export const WRAPPER_SCRIPT: string = [
  "$ErrorActionPreference = 'Stop'",
  "$ProgressPreference = 'SilentlyContinue'",
  "try { [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false) } catch { }",
  "$__wrap_values = [System.Collections.Generic.List[object]]::new()",
  "$__wrap_messages = [System.Collections.Generic.List[object]]::new()",
  "$__wrap_phase = 'parse'",
  "try {",
  `  $__wrap_script = [string]$env:${SCRIPT_VARIABLE}`,
  `  $__wrap_params = [string]$env:${PARAMS_VARIABLE}`,
  `  $__wrap_depth = [int]$env:${DEPTH_VARIABLE}`,
  `  Remove-Item -Path Env:${SCRIPT_VARIABLE}, Env:${PARAMS_VARIABLE}, Env:${DEPTH_VARIABLE} -ErrorAction SilentlyContinue`,
  "  $params = if ($__wrap_params -ne '') { ConvertFrom-Json -InputObject $__wrap_params } else { $null }",
  "  $__wrap_block = [scriptblock]::Create($__wrap_script)",
  "  $__wrap_phase = 'run'",
  "  & $__wrap_block *>&1 | ForEach-Object {",
  "    if ($_ -is [System.Management.Automation.WarningRecord]) { $__wrap_messages.Add([ordered]@{ stream = 'warning'; text = [string]$_.Message }) }",
  "    elseif ($_ -is [System.Management.Automation.VerboseRecord]) { $__wrap_messages.Add([ordered]@{ stream = 'verbose'; text = [string]$_.Message }) }",
  "    elseif ($_ -is [System.Management.Automation.DebugRecord]) { $__wrap_messages.Add([ordered]@{ stream = 'debug'; text = [string]$_.Message }) }",
  "    elseif ($_ -is [System.Management.Automation.InformationRecord]) { $__wrap_messages.Add([ordered]@{ stream = 'information'; text = [string]$_.MessageData }) }",
  "    elseif ($_ -is [System.Management.Automation.ErrorRecord]) { $__wrap_messages.Add([ordered]@{ stream = 'error'; text = [string]$_ }) }",
  "    else { $__wrap_values.Add($_) }",
  "  }",
  "  ConvertTo-Json -InputObject ([ordered]@{ ok = $true; values = $__wrap_values.ToArray(); messages = $__wrap_messages.ToArray() }) -Depth ($__wrap_depth + 2) -Compress -WarningAction SilentlyContinue",
  "  exit 0",
  "} catch {",
  "  $__wrap_record = $_",
  "  $__wrap_exception = $__wrap_record.Exception",
  "  while ($__wrap_exception -is [System.Management.Automation.MethodInvocationException] -and $null -ne $__wrap_exception.InnerException) { $__wrap_exception = $__wrap_exception.InnerException }",
  "  $__wrap_error = [ordered]@{ phase = $__wrap_phase; message = [string]$__wrap_exception.Message; type = $__wrap_exception.GetType().FullName; errorId = [string]$__wrap_record.FullyQualifiedErrorId; category = [string]$__wrap_record.CategoryInfo.Category; line = 0; column = 0 }",
  "  if ($__wrap_exception -is [System.Management.Automation.ParseException] -and $__wrap_exception.Errors.Count -gt 0) {",
  "    $__wrap_first = $__wrap_exception.Errors[0]",
  "    $__wrap_error.message = [string]$__wrap_first.Message",
  "    $__wrap_error.errorId = [string]$__wrap_first.ErrorId",
  "    $__wrap_error.line = $__wrap_first.Extent.StartLineNumber",
  "    $__wrap_error.column = $__wrap_first.Extent.StartColumnNumber",
  "  } elseif ($null -ne $__wrap_record.InvocationInfo) {",
  "    $__wrap_error.line = $__wrap_record.InvocationInfo.ScriptLineNumber",
  "    $__wrap_error.column = $__wrap_record.InvocationInfo.OffsetInLine",
  "  }",
  "  ConvertTo-Json -InputObject ([ordered]@{ ok = $false; error = $__wrap_error; messages = $__wrap_messages.ToArray() }) -Depth 4 -Compress -WarningAction SilentlyContinue",
  "  exit 1",
  "}",
].join("\n");

/** This function gives the value of `-EncodedCommand` for a script: the Base64 text of its UTF-16LE bytes. */
export function encodeCommand(script: string): string {
  return Buffer.from(script, "utf16le").toString("base64");
}

/** The value of `-EncodedCommand` for the wrapper */
export const WRAPPER_COMMAND: string = encodeCommand(WRAPPER_SCRIPT);

/** The argument list of each run. It holds no value of the caller. */
export const WRAPPER_ARGS: readonly string[] = ["-NoProfile", "-NonInteractive", "-EncodedCommand", WRAPPER_COMMAND];

/** The input of one run of the wrapper */
export interface ScriptRun {
  /** The PowerShell script */
  readonly script: string;
  /** The parameters of the script. The script reads them as `$params`. */
  readonly params?: Readonly<Record<string, unknown>> | undefined;
  /** The depth of the JSON of each value (default: `DEFAULT_DEPTH`) */
  readonly depth?: number | undefined;
}

/** The error of a run input that the wrapper cannot take */
export class PowershellInputError extends Error {
  /** The code of the error, for a check without `instanceof` */
  readonly code = "POWERSHELL_INPUT" as const;
  override readonly name: string = "PowershellInputError";
}

/** This function gives the JSON text of the parameters of a script. It throws for a value that JSON cannot hold. */
export function paramsJson(params: Readonly<Record<string, unknown>> | undefined): string {
  const text = JSON.stringify(params ?? {});
  if (typeof text !== "string") throw new PowershellInputError("The parameters of the script are not a JSON object");
  return text;
}

/**
 * This function gives the environment variables of one run: the script, the JSON of the
 * parameters and the depth. It throws a `PowershellInputError` for a script or parameters over
 * `MAX_VALUE_LENGTH`, or for a depth out of range.
 */
export function scriptEnv(run: ScriptRun): Record<string, string> {
  const params = paramsJson(run.params);
  const depth = run.depth ?? DEFAULT_DEPTH;
  if (run.script.length > MAX_VALUE_LENGTH) throw new PowershellInputError(`The script has ${run.script.length} characters, and the limit is ${MAX_VALUE_LENGTH}`);
  if (params.length > MAX_VALUE_LENGTH) throw new PowershellInputError(`The JSON of the parameters has ${params.length} characters, and the limit is ${MAX_VALUE_LENGTH}`);
  if (!Number.isInteger(depth) || depth < 1 || depth > MAX_DEPTH) throw new PowershellInputError(`The depth must be an integer from 1 to ${MAX_DEPTH}`);
  return { [SCRIPT_VARIABLE]: run.script, [PARAMS_VARIABLE]: params, [DEPTH_VARIABLE]: String(depth) };
}

/**
 * The script of `powershell.processes`: one row for each process of the CIM class `Win32_Process`.
 * With `$params.pid`, a CIM filter keeps one process. Only Windows has the class.
 */
export const PROCESSES_SCRIPT: string = [
  "if ($null -eq (Get-Command -Name Get-CimInstance -ErrorAction SilentlyContinue)) { throw 'The command Get-CimInstance is not on this host. The class Win32_Process is only on Windows.' }",
  "$rows = if ($null -ne $params -and $null -ne $params.pid) { Get-CimInstance -ClassName Win32_Process -Filter ('ProcessId = {0}' -f [uint32]$params.pid) } else { Get-CimInstance -ClassName Win32_Process }",
  "foreach ($row in $rows) {",
  "  $start = $null",
  "  if ($null -ne $row.CreationDate) { $start = ([DateTimeOffset]$row.CreationDate).ToUnixTimeMilliseconds() }",
  "  [ordered]@{ pid = [int64]$row.ProcessId; ppid = [int64]$row.ParentProcessId; name = [string]$row.Name; path = $row.ExecutablePath; commandLine = $row.CommandLine; startTime = $start; workingSet = [int64]$row.WorkingSetSize }",
  "}",
].join("\n");

/** The script of `powershell.version`: the fields of `$PSVersionTable` */
export const VERSION_SCRIPT: string = [
  "$table = $PSVersionTable",
  "[ordered]@{ version = $table.PSVersion.ToString(); edition = [string]$table.PSEdition; os = [string]$table.OS; platform = [string]$table.Platform }",
].join("\n");
