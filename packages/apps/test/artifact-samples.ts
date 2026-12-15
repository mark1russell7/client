/**
 * The made-up samples of the format `artifact.json`. No sample is a real folder of a site.
 *
 * Each sample gives the gaps that the reader names: the code and the JSON Pointer of each one, in order.
 */

/** One sample: the folder, the value of its `artifact.json` and the gaps that the reader names. */
export interface ArtifactSample {
  readonly name: string;
  readonly folder: string;
  readonly artifact: unknown;
  readonly gaps: readonly string[];
}

const RULES = [{ path: "", read: "view", write: "admin" }];

export const SAMPLES: readonly ArtifactSample[] = [
  {
    name: "a tracker with two collections and one rule",
    folder: "garden-plan",
    artifact: { title: "Garden plan", kind: "tracker", icon: "leaf", owner: "gardener", collections: ["beds", "seeds"], capabilities: { db: { rules: RULES }, user: {} } },
    gaps: ["missing /version", "missing /collections", "no-place /capabilities/user", "no-place /kind", "no-place /icon"],
  },
  {
    name: "a study with no collection and no rule",
    folder: "tea-study",
    artifact: { title: "Which tea keeps its taste", kind: "study", owner: "taster", date: "2030-02-03", topic: "Tea in a tin", collections: [], capabilities: {} },
    gaps: ["missing /version", "missing /collections", "missing /capabilities/db/rules", "no-place /kind", "no-place /date", "no-place /topic"],
  },
  {
    name: "a folder with tables and no page",
    folder: "tables-club",
    artifact: { title: "Club tables", kind: "tables", owner: "club", version: "1.2.0", workspaceId: "club", collections: ["members"], capabilities: { db: { rules: RULES } } },
    gaps: ["missing /collections", "no-place /kind", "no-place /workspaceId"],
  },
  {
    name: "a page with comments, and a rule for one collection",
    folder: "guestbook",
    artifact: {
      title: "Guestbook",
      kind: "page",
      owner: "host",
      version: "0.3.1",
      collections: ["notes", "settings"],
      capabilities: { comments: {}, db: { rules: [...RULES, { path: "settings", read: "admin", write: "owner" }] } },
    },
    gaps: ["missing /collections", "no-place /kind"],
  },
  {
    name: "an empty file",
    folder: "blank",
    artifact: {},
    gaps: ["missing /title", "missing /owner", "missing /version", "missing /collections", "missing /capabilities/db/rules", "missing /kind"],
  },
  {
    name: "a file that is not an object",
    folder: "broken",
    artifact: ["a", "list"],
    gaps: ["bad-value "],
  },
  {
    name: "a file where each value has a bad form",
    folder: "Bad Folder",
    artifact: {
      title: " ",
      kind: "poster",
      owner: 7,
      version: "one",
      collections: ["Beds", "seeds", "seeds", 3],
      capabilities: { db: { rules: [{ path: "", read: "everyone", write: "admin" }], mode: "fast" } },
    },
    gaps: [
      "bad-value ",
      "bad-value /title",
      "bad-value /owner",
      "bad-value /version",
      "bad-value /collections/0",
      "bad-value /collections/2",
      "bad-value /collections/3",
      "missing /collections",
      "no-place /capabilities/db/mode",
      "bad-value /capabilities/db/rules/0/read",
      "bad-value /kind",
    ],
  },
];
