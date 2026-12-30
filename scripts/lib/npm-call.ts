// How the scripts read the end of an npm command: a refusal for the second factor, and an interrupt.
//
// The two look like a usual failure (exit code 1), and each one has a different next step:
//   the second factor   npm gives the code EOTP. The command had no answer, so the state is not known
//   the interrupt       at its prompt, npm reads Ctrl-C as a key. It writes `error canceled` in its log
//                       and ends with exit code 1. No signal comes to the script

/** The end of a command: the fields of `spawnSync()`, and of the error that `execSync()` throws. */
export interface CommandEnd {
  readonly status?: number | null;
  readonly signal?: string | null;
}

/** The exit code of a program that an interrupt stopped. */
export const INTERRUPTED = 130;

/** This function tells if npm refused a command because it wants the second factor. npm gives EOTP, and for some calls E401 with a text. */
export function wantsSecondFactor(text: string): boolean {
  return /\bEOTP\b|one-time pass/i.test(text);
}

/** This function gives the text of a failed command: its two outputs, or its message. */
export function failureText(error: unknown): string {
  const { stdout, stderr, message } = Object(error) as { stdout?: unknown; stderr?: unknown; message?: unknown };
  return [stderr, stdout].filter(Boolean).map(String).join("\n") || String(message ?? error);
}

/** This function tells if an interrupt stopped a command: a signal, the exit code of a signal, or Ctrl-C at the prompt of npm. */
export function wasInterrupted({ status, signal }: CommandEnd, npmLog = ""): boolean {
  return signal === "SIGINT" || signal === "SIGTERM" || status === INTERRUPTED || status === 143 || /^\d+ error canceled$/m.test(npmLog);
}
