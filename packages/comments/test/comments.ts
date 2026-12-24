/**
 * The made-up hosts of the tests: a model of workspaces, a store in memory, and two apps with different targets.
 *
 * - The first app has pages. A page has parts, and a part can get a new pointer in a later version of the page.
 * - The second app has rows of tables, with no versions and no parts.
 * - `ana` and `ben` write in `garden`, `cleo` only reads it, and `dov` does not read it. `dov` writes in `orchard`.
 */

import type { WorkspaceModel } from "@procedures/access/workspaces";
import { createRegistry, invokePath, outputValue, type Principal } from "@procedures/client";
import type { CommentEvent, CommentNotice, CommentsHostOptions, TargetFacts } from "../src/comments.js";
import { createCommentsModule } from "../src/module.js";
import type { CommentDoc, ReadMarksDoc, TargetRef } from "../src/records.js";
import type { CommentStore, CommentWrite } from "../src/store.js";

const member = (person: string, role: "owner" | "member" | "reader" = "member") => ({ person, role });

/** The model of the workspaces of the tests. */
export const MODEL: WorkspaceModel = {
  people: ["ana", "ben", "cleo", "dov"].map((id) => ({ id, title: id, identities: [id] })),
  workspaces: [
    { id: "garden", title: "Garden", members: [member("ana", "owner"), member("ben"), member("cleo", "reader")], budget: { share: 50 } },
    { id: "orchard", title: "Orchard", members: [member("ana"), member("dov")], budget: { share: 50 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "orchard" },
};

/** The principal of a person of the model. */
export const as = (id: string): Principal => ({ id, via: "test" });

/** The time of the first write of a host. Each later write is one minute later. */
export const START = Date.parse("2026-12-01T10:00:00.000Z");

/** This function gives a comment for a test of the rules or of a store. */
export const commentDoc = (id: string, fields: Partial<CommentDoc> = {}): CommentDoc => ({
  kind: "comment",
  id,
  target: { kind: "page", id: "beds" },
  by: "ana",
  at: "2026-12-01T10:00:00.000Z",
  text: `The text of ${id}`,
  revision: 1,
  ...fields,
});

const keyOf = ({ kind, id }: TargetRef, ...rest: readonly string[]): string => JSON.stringify([kind, id, ...rest]);

/** A store in memory. It keeps each write that it did in `writes`. */
export interface MemoryStore extends CommentStore {
  readonly docs: Map<string, CommentDoc>;
  readonly markDocs: Map<string, ReadMarksDoc>;
  readonly writes: CommentWrite[];
}

/** This function gives a store in memory with the comments. */
export function memoryStore(...comments: readonly CommentDoc[]): MemoryStore {
  const docs = new Map(comments.map((doc) => [doc.id, doc]));
  const markDocs = new Map<string, ReadMarksDoc>();
  const writes: CommentWrite[] = [];
  return {
    docs,
    markDocs,
    writes,
    comments: (target, thread) => [...docs.values()].filter((doc) => keyOf(doc.target) === keyOf(target) && (thread === undefined || (doc.thread ?? doc.id) === thread)),
    comment: (target, id) => {
      const doc = docs.get(id);
      return doc !== undefined && keyOf(doc.target) === keyOf(target) ? doc : undefined;
    },
    marks: (target, reader) => markDocs.get(keyOf(target, reader)),
    commit: (write) => {
      const { doc, before } = write;
      const stored = doc.kind === "comment" ? docs.get(doc.id) : markDocs.get(keyOf(doc.target, doc.reader));
      if ((stored?.revision ?? null) !== before) return false;
      if (doc.kind === "comment") docs.set(doc.id, doc);
      else markDocs.set(keyOf(doc.target, doc.reader), doc);
      writes.push(write);
      return true;
    },
  };
}

/** The page `beds` of the first app: its version, and the pointer of each part now. `/old` has the new pointer `/new`. */
export const PAGE: TargetFacts = {
  workspace: "garden",
  version: 3,
  locate: (pointer) => (pointer === "/old" ? "/new" : pointer === "/removed" ? undefined : pointer),
};

/** The targets of the first app. */
export const pageApp = ({ kind, id }: TargetRef): TargetFacts | undefined => (kind !== "page" ? undefined : id === "beds" ? PAGE : id === "trees" ? { workspace: "orchard" } : undefined);

/** The targets of the second app. */
export const rowApp = ({ kind, id }: TargetRef): TargetFacts | undefined => (kind === "table.row" && id.startsWith("orders/") ? { workspace: "garden" } : undefined);

/** The document of most tests. */
export const BEDS = { kind: "page", id: "beds" } as const;

/** A host of the tests, with the notices and the events that it got. */
export function testHost(options: Partial<CommentsHostOptions> = {}) {
  const store = memoryStore();
  const notices: CommentNotice[] = [];
  const events: CommentEvent[] = [];
  let minutes = 0;
  let ids = 0;
  const registry = createRegistry(
    createCommentsModule({
      store,
      target: pageApp,
      workspaces: MODEL,
      notify: (notice) => notices.push(notice),
      onEvent: (event) => events.push(event),
      now: () => new Date(START + 60_000 * minutes++),
      random: () => String(++ids).padStart(8, "0"),
      ...options,
    }),
  );
  /** This function calls a procedure as a person. With no person, the call has no principal. */
  const call = async (operation: string, input: unknown, who?: string): Promise<any> =>
    outputValue(await invokePath(["comments", operation], input, { registry, ...(who === undefined ? {} : { principal: as(who) }) }));
  return {
    store,
    notices,
    events,
    call,
    /** This function adds a comment and gives its id. */
    add: async (text: string, who = "ana", more: { readonly thread?: string; readonly pointer?: string } = {}): Promise<string> => {
      const { pointer, thread } = more;
      const answer = await call("add", { target: { ...BEDS, ...(pointer === undefined ? {} : { pointer }) }, text, ...(thread === undefined ? {} : { thread }) }, who);
      if (answer.ok !== true) throw new Error(`the comment was refused: ${JSON.stringify(answer)}`);
      return answer.comment.id;
    },
  };
}
