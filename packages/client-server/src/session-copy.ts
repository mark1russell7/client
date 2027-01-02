/**
 * `@procedures/peer/session-copy`: tell if a new session of Claude Code is a copy of a session that a host knows.
 *
 * A host can keep a record for each session that calls it: an owner, the id of the session and its folder. When a person copies a
 * session, the copy gets a new id, and the record names the old one. These functions find the owner of the copy:
 *
 * 1. `copyCandidates` gives the records that can own the new session.
 * 2. `copyCommand` gives the command that reads the facts of the computer of the session. A caller starts it there: this module starts
 *    no program.
 * 3. `copyFactsIn` parses the output of the command.
 * 4. `copyVerdict` gives the outcome. It is `followed` only when all of these hold:
 *    - A live session has the new id, and its folder is the folder of the record.
 *    - The transcript of the new id is a copy of the transcript of the old id (`isCopiedTranscript`).
 *    - No live session has the old id. Two live copies are a decision of a person.
 *    - Only one owner agrees. Two records of one owner are not a conflict.
 *
 * The id before (`previous`) of a record does not get the record back, so two sessions cannot take an owner in turn. The command reads
 * only ids, counts and folders: no text of a transcript is in its output.
 */

import { withoutEndSlash } from "@mark1russell7/files/url-path";
import * as z from "zod";

/** The start of each answer line of the script. A profile of a login can print other lines. */
const ANSWER = "session-copy";
/** The number of the first messages of a transcript that the script compares. */
const COMPARED = 40;
/** The number of shared messages that shows a copy. A shorter transcript needs each of its messages. */
const SHARED_MIN = 5;
/** The form of a session id. A value of this form needs no quote in a shell. */
const SESSION = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
/** The form of a folder: from the home folder, or absolute. A value of this form needs no quote in a shell. */
const FOLDER = /^(~|\/)[A-Za-z0-9._/-]{0,200}$/;
/** The form of a user name of Linux. */
const USER = /^[a-z_][a-z0-9_-]{0,31}$/;

/**
 * The script that `copyCommand` starts. `$1` is the folder of Claude Code and `$2` the new id. Each next pair is the key of a project
 * folder and an old id. The text has no single quote, because a command over ssh puts it between two of them.
 */
export const COPY_SCRIPT: string = [
  "set -u",
  `claude="$1"; new="$2"; shift 2`,
  `for file in "$claude"/sessions/[0-9]*.json; do`,
  `  [ -f "$file" ] || continue`,
  `  pid=\${file##*/}; pid=\${pid%.json}`,
  `  [ -d "/proc/$pid" ] || continue`,
  `  echo "${ANSWER} live $(grep -oE "\\"(sessionId|cwd)\\":\\"[^\\"]*\\"" "$file" | tr "\\n" ",")"`,
  "done",
  "while [ $# -ge 2 ]; do",
  `  to="$claude/projects/$1/$new.jsonl"; from="$claude/projects/$1/$2.jsonl"; fork=0; total=0; shared=0`,
  `  if [ -f "$to" ]; then`,
  `    fork=$(head -n ${COMPARED} "$to" | grep -cF "\\"forkedFrom\\":{\\"sessionId\\":\\"$2\\"")`,
  `    ids=$(grep -m ${COMPARED} -oE "\\"uuid\\":\\"[0-9a-f-]{36}\\"" "$to" | head -n ${COMPARED})`,
  `    if [ -n "$ids" ]; then`,
  `      total=$(echo "$ids" | wc -l)`,
  `      if [ -f "$from" ]; then shared=$(grep -cF "$ids" "$from"); fi`,
  "    fi",
  "  fi",
  // The last word is the project folder: two records can have one old id in two folders
  `  echo "${ANSWER} copy $2 $fork $total $shared $1"`,
  "  shift 2",
  "done",
].join("\n");

/** The record of a session that a host knows. */
export interface SessionRecord {
  /** The name of the owner of the session, in the words of the host. */
  readonly owner: string;
  /** The session id of the record. */
  readonly session?: string | undefined;
  /** The session id before the last copy. */
  readonly previous?: string | undefined;
  /** The folder of the session: absolute, or from the home folder with `~`. */
  readonly folder?: string | undefined;
}

/** A record that can own a new session. */
export interface CopyCandidate {
  readonly owner: string;
  /** The session id of the record: the id before the copy. */
  readonly before: string;
  /** The absolute path of the folder of the session. */
  readonly folder: string;
}

/** The marks of a copy in the transcript of the new id. */
export interface CopyMarks {
  /** The compared lines that name the old id as the source of a fork. */
  readonly fork: number;
  /** The compared messages. */
  readonly total: number;
  /** The lines of the old transcript that have the id of a compared message. */
  readonly shared: number;
}

/** The facts of one read of a computer. */
export interface CopyFacts {
  /** The live sessions with their folders. */
  readonly live: readonly { readonly session: string; readonly folder: string }[];
  /** The marks by old session id. For an id in two folders, it has the marks of the last folder. */
  readonly marks: ReadonlyMap<string, CopyMarks>;
  /** The marks by project folder and old session id, with a slash between them. `copyVerdict` uses these marks first. */
  readonly marksByFolder?: ReadonlyMap<string, CopyMarks> | undefined;
}

/** The outcomes of a look at a new session. */
export const COPY_OUTCOMES = ["not-live", "other-folder", "no-copy", "two-owners", "old-live", "followed"] as const;

/** The outcome of a look at a new session. Only `followed` gives the owner to the new session. */
export type CopyOutcome = (typeof COPY_OUTCOMES)[number];

/** The outcome, and the record that it is about. */
export interface CopyVerdict {
  readonly outcome: CopyOutcome;
  readonly candidate?: CopyCandidate | undefined;
}

/** The command that reads the facts of a computer. */
export interface CopyCommandOptions {
  /** The home folder of the user of the sessions. */
  readonly home: string;
  /** The id of the new session. */
  readonly session: string;
  readonly candidates: readonly CopyCandidate[];
  /** True for a command that ssh sends: ssh joins the words, so the script gets its quotes. The default is false. */
  readonly ssh?: boolean | undefined;
}

/** This function tells if a value has the form of a session id. The word `unknown` is not an id. */
export function isSessionId(value: unknown): value is string {
  return typeof value === "string" && value !== "unknown" && SESSION.test(value);
}

/** This function gives the start of a session id for a line that a person reads. */
export function shortSessionId(session: string): string {
  return session.slice(0, 8);
}

/** This function gives the name of a folder in the projects folder of Claude Code. Two folders can have one name. */
export function projectKeyOf(folder: string): string {
  return folder.replace(/[^A-Za-z0-9]/g, "-");
}

/** This function gives the home folder of a user on Linux. `runAs` is the user that a login changes to, and it goes first. */
export function homeFolderOf(login: { readonly user: string; readonly runAs?: string | undefined }): string {
  const user = login.runAs ?? login.user;
  if (!USER.test(user)) throw new Error("The user name has a form that a home folder cannot have");
  return user === "root" ? "/root" : `/home/${user}`;
}

/** This function gives the absolute path of the folder of a session, or undefined for a text of another form. */
export function folderOnHost(home: string, folder: unknown): string | undefined {
  if (typeof folder !== "string" || !FOLDER.test(folder) || folder.split("/").includes("..")) return undefined;
  if (folder.startsWith("~") && folder !== "~" && !folder.startsWith("~/")) return undefined;
  return withoutEndSlash(folder.replace(/^~/, () => home));
}

/**
 * This function gives the records that can own a new session. A record with no id, with no folder, or with the new id is no candidate.
 * A record whose id before is the new session is no candidate either.
 */
export function copyCandidates(records: readonly SessionRecord[], options: { readonly home: string; readonly session: string }): CopyCandidate[] {
  return records.flatMap(({ owner, session: before, previous, folder: written }): CopyCandidate[] => {
    const folder = folderOnHost(options.home, written);
    if (!isSessionId(before) || before === options.session || previous === options.session || folder === undefined) return [];
    return [{ owner, before, folder }];
  });
}

/**
 * This function gives the words of the command that reads the facts of a computer. It throws for a word that needs a quote, so a shell
 * at the other end of ssh gets only plain words and the script.
 */
export function copyCommand(options: CopyCommandOptions): string[] {
  const home = options.home.startsWith("/") ? folderOnHost("/", options.home) : undefined;
  if (home === undefined) throw new Error("The home folder is not an absolute folder of a plain form");
  if (!isSessionId(options.session)) throw new Error("The id of the new session has not the form of a session id");
  const pairs = options.candidates.flatMap((one) => {
    if (!isSessionId(one.before)) throw new Error("The id of a candidate has not the form of a session id");
    return [projectKeyOf(one.folder), one.before];
  });
  const script = options.ssh === true ? `'${COPY_SCRIPT}'` : COPY_SCRIPT;
  return ["sh", "-c", script, ANSWER, `${home === "/" ? "" : home}/.claude`, options.session, ...pairs];
}

/** The JSON part of a live line. */
/** The fields of a live session. It is a function, so the import of this module builds no schema. */
const liveSchema = () => z.object({ sessionId: z.unknown(), cwd: z.unknown() }).partial();

/**
 * This function parses the output of the command. A live line that does not parse fails the read, because an unknown session can be the
 * old one. The error has no text of the output. Other lines are skipped.
 */
export function copyFactsIn(output: string): CopyFacts {
  const live: { session: string; folder: string }[] = [];
  const marks = new Map<string, CopyMarks>();
  const marksByFolder = new Map<string, CopyMarks>();
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith(`${ANSWER} live `)) {
      const { sessionId, cwd } = liveOf(line.slice(`${ANSWER} live `.length));
      if (isSessionId(sessionId)) live.push({ session: sessionId, folder: typeof cwd === "string" ? withoutEndSlash(cwd) : "" });
      continue;
    }
    const [marker, kind, before, ...rest] = line.split(" ");
    const counts = rest.slice(0, 3);
    const key = rest[3];
    if (marker !== ANSWER || kind !== "copy" || before === undefined || counts.length !== 3 || rest.length > 4 || !counts.every((one) => /^\d+$/.test(one))) continue;
    const [fork, total, shared] = counts.map(Number) as [number, number, number];
    marks.set(before, { fork, total, shared });
    if (key !== undefined) marksByFolder.set(`${key}/${before}`, { fork, total, shared });
  }
  return { live, marks, marksByFolder };
}

function liveOf(text: string): z.infer<ReturnType<typeof liveSchema>> {
  try {
    return liveSchema().parse(JSON.parse(`{${text.replace(/,$/, "")}}`));
  } catch {
    throw new Error("A line of a live session does not parse, so the live sessions are not known");
  }
}

/**
 * This function tells if a transcript is a copy. A fork names its source, or it keeps the ids of the first messages. Two sessions with
 * no common start share no id.
 */
export function isCopiedTranscript(marks: CopyMarks | undefined): boolean {
  if (marks === undefined) return false;
  return marks.fork > 0 || (marks.total > 0 && marks.shared >= Math.min(SHARED_MIN, marks.total));
}

/** This function gives the verdict of the facts for a new session. The start of this file tells the rule. */
export function copyVerdict(session: string, candidates: readonly CopyCandidate[], facts: CopyFacts): CopyVerdict {
  const own = facts.live.filter((one) => one.session === session);
  if (own.length === 0) return { outcome: "not-live" };
  const here = candidates.filter((one) => own.some(({ folder }) => folder === one.folder));
  if (here.length === 0) return { outcome: "other-folder" };
  const marksOf = (one: CopyCandidate): CopyMarks | undefined => facts.marksByFolder?.get(`${projectKeyOf(one.folder)}/${one.before}`) ?? facts.marks.get(one.before);
  const copies = here.filter((one) => isCopiedTranscript(marksOf(one)));
  const [first] = copies;
  if (first === undefined) return { outcome: "no-copy" };
  if (new Set(copies.map((one) => one.owner)).size > 1) return { outcome: "two-owners" };
  const alive = copies.find((one) => facts.live.some(({ session: id }) => id === one.before));
  return alive === undefined ? { outcome: "followed", candidate: first } : { outcome: "old-live", candidate: alive };
}
