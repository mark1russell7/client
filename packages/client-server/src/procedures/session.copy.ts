/**
 * Procedures: session.copy.command and session.copy.verdict
 *
 * They tell if a new session of Claude Code is a copy of a session that a host knows. They start no program and read no file: the
 * caller starts the command where the session is, for example with `shell.run`, and gives its output to the verdict.
 */

import { createProcedure, lazySchema, type Effects, type Procedure } from "@procedures/client";
import * as z from "zod";
import { wrapSchema } from "../schema.js";
import { COPY_OUTCOMES, copyCandidates, copyCommand, copyFactsIn, copyVerdict, type CopyCandidate, type CopyOutcome, type SessionRecord } from "../session-copy.js";

const PURE: Effects = { reads: [], writes: [] };

/** The input of `session.copy.command`. */
export interface SessionCopyCommandInput {
  home: string;
  session: string;
  records: SessionRecord[];
  ssh?: boolean | undefined;
}

/** The output of `session.copy.command`. */
export interface SessionCopyCommandOutput {
  candidates: CopyCandidate[];
  command?: string[] | undefined;
}

/** The input of `session.copy.verdict`. */
export interface SessionCopyVerdictInput {
  session: string;
  candidates: CopyCandidate[];
  output: string;
}

/** The output of `session.copy.verdict`. */
export interface SessionCopyVerdictOutput {
  outcome: CopyOutcome;
  candidate?: CopyCandidate | undefined;
}

const session = () => z.string().min(1).max(128).describe("The id of the new session");

const record = () => z.object({
  owner: z.string().min(1).describe("The name of the owner of the session"),
  session: z.string().optional().describe("The session id of the record"),
  previous: z.string().optional().describe("The session id before the last copy"),
  folder: z.string().optional().describe("The folder of the session, absolute or from the home folder with ~"),
});

const candidate = () => z.object({
  owner: z.string().min(1).describe("The name of the owner of the session"),
  before: z.string().min(1).max(128).describe("The session id of the record, before the copy"),
  folder: z.string().min(1).describe("The absolute path of the folder of the session"),
});

/** The candidates of a new session, and the command that reads the facts of its computer. */
export const sessionCopyCommandProcedure: Procedure<SessionCopyCommandInput, SessionCopyCommandOutput, { description: string; effects: Effects; output: string }> = createProcedure()
  .path(["session", "copy", "command"])
  .input(
    lazySchema(() =>
      wrapSchema<SessionCopyCommandInput>(
        z.object({
          home: z.string().min(1).describe("The home folder of the user of the sessions"),
          session: session(),
          records: z.array(record()).max(1000).describe("The records of the sessions that the host knows"),
          ssh: z.boolean().optional().describe("True for a command that ssh sends: the script gets its quotes"),
        }),
      ),
    ),
  )
  .output(
    lazySchema(() =>
      wrapSchema<SessionCopyCommandOutput>(
        z.object({
          candidates: z.array(candidate()).describe("The records that can own the new session"),
          command: z.array(z.string()).optional().describe("The words of the command, absent when no record is a candidate"),
        }),
      ),
    ),
  )
  .meta({
    description: "Give the records that can own a new session of Claude Code, and the command that reads if it is a copy of their session",
    effects: PURE,
    output: "json",
  })
  .handler(async (input: SessionCopyCommandInput): Promise<SessionCopyCommandOutput> => {
    const candidates = copyCandidates(input.records, input);
    return candidates.length === 0 ? { candidates } : { candidates, command: copyCommand({ ...input, candidates }) };
  })
  .build();

/** The outcome of the facts for a new session. */
export const sessionCopyVerdictProcedure: Procedure<SessionCopyVerdictInput, SessionCopyVerdictOutput, { description: string; effects: Effects; output: string }> = createProcedure()
  .path(["session", "copy", "verdict"])
  .input(
    lazySchema(() =>
      wrapSchema<SessionCopyVerdictInput>(
        z.object({
          session: session(),
          candidates: z.array(candidate()).max(1000).describe("The candidates that session.copy.command gave"),
          output: z.string().max(1_000_000).describe("The output of the command that session.copy.command gave"),
        }),
      ),
    ),
  )
  .output(
    lazySchema(() =>
      wrapSchema<SessionCopyVerdictOutput>(
        z.object({
          outcome: z.enum(COPY_OUTCOMES).describe("The outcome: only followed gives the owner to the new session"),
          candidate: candidate().optional().describe("The record that the outcome followed or old-live is about"),
        }),
      ),
    ),
  )
  .meta({
    description: "Tell if a new session of Claude Code is a copy of the session of one record, from the output of the command",
    effects: PURE,
    output: "json",
  })
  .handler(async (input: SessionCopyVerdictInput): Promise<SessionCopyVerdictOutput> => copyVerdict(input.session, input.candidates, copyFactsIn(input.output)))
  .build();
