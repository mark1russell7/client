/**
 * The table of the root: each file procedure with each kind of path, and the answer of each cell.
 *
 * A row is a procedure and one place of a path in its input. A procedure with no row makes the first
 * test fail, so a new procedure cannot come without its answers. The answers are:
 * - `ok`: the call gives a result.
 * - `none`: a search gives no match.
 * - `error`: the call gives an error of the file system.
 * - `refused`: the call gives `FORBIDDEN` with the reason `outside-root`, and it changes nothing.
 *
 * A second table has the hold of each procedure (`HOLDS`).
 *
 * After each cell, the folder outside the root is the same as before, and the root is still there.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToKey } from "@procedures/client";
import { HANDLER_NAMES, rootedHandlers, type FsHandlers } from "./handlers.js";
import { fsModule } from "./module.js";
import { holdRoot, isOutsideRoot, type RootHoldMode } from "./root.js";

const WINDOWS = process.platform === "win32";

let base: string;
let root: string;
let outside: string;
let handlers: FsHandlers;

/** The kinds of path: the text that the caller gives. The columns of the table have this order. */
const KINDS = {
  file: () => "a.json",
  folder: () => "sub",
  missing: () => "nothing",
  /** A link in the root that leads to the root. */
  selfLink: () => "self",
  /** A link in the root that leads out. */
  linkOut: () => "door",
  /** A file behind that link. */
  behindLink: () => "door/secret.json",
  /** A link that lies outside the root and leads into it. */
  linkBack: () => "door/back",
  parent: () => "../outside/secret.json",
  absolute: () => join(outside, "secret.json"),
  /** A folder whose name starts with the name of the root. */
  sibling: () => "../root2",
  rootEmpty: () => "",
  rootDot: () => ".",
  rootUp: () => "sub/..",
  rootAbsolute: () => root,
  /** A file of the root as text. A system that follows the link first reads a file next to the root. */
  upAfterLink: () => "door/../a.json",
  /** A link that leads to itself. */
  loop: () => "loop",
} satisfies Record<string, () => string>;

type Kind = keyof typeof KINDS;
type Answer = "ok" | "none" | "error" | "refused";

const COLUMNS = Object.keys(KINDS) as Kind[];

/** One row: how to start the procedure with the path in one place of its input, and its answers. */
interface Row {
  readonly start: (path: string) => Promise<unknown>;
  readonly answers: string;
}

/** This function gives the first change of a watcher. It writes in the root until the watcher tells. */
async function firstChange(path: string): Promise<unknown> {
  const stream = handlers.watch({ path });
  let settled = false;
  const first = stream.next().finally(() => {
    settled = true;
  });
  first.catch(() => undefined);
  while (!settled) {
    await delay(5);
    writeFileSync(join(root, "a.json"), "{}");
    writeFileSync(join(root, "sub", "in.json"), "{}");
  }
  const result = await first;
  await stream.return();
  return result;
}

/** The rows, by the key of the procedure and the place of the path. */
const ROWS: Record<string, Row> = {
  //                                                                                   file   folder missing self   linkOut behind  back    parent  absolute sibling root: "" . up absolute, up after a link, loop
  "fs.read path":       { start: (path) => handlers.read({ path, encoding: "utf8" }),        answers: "ok    error  error   error  refused refused error   refused refused refused error error error error ok error" },
  "fs.read.json path":  { start: (path) => handlers.readJson({ path }),                      answers: "ok    error  error   error  refused refused error   refused refused refused error error error error ok error" },
  "fs.hash path":       { start: (path) => handlers.hash({ path }),                          answers: "ok    error  error   error  refused refused error   refused refused refused error error error error ok error" },
  "fs.stat path":       { start: (path) => handlers.stat({ path }),                          answers: "ok    ok     error   ok     refused refused ok      refused refused refused ok ok ok ok ok error" },
  "fs.exists path":     { start: (path) => handlers.exists({ path }),                        answers: "ok    ok     ok      ok     refused refused ok      refused refused refused ok ok ok ok ok error" },
  "fs.readdir path":    { start: (path) => handlers.readdir({ path, recursive: false, includeStats: false }), answers: "error ok error ok refused refused ok refused refused refused ok ok ok ok error error" },
  "fs.watch path":      { start: firstChange,                                                answers: "ok    ok     error   ok     refused refused ok      refused refused refused ok ok ok ok ok error" },
  "fs.glob cwd":        { start: (cwd) => handlers.glob({ pattern: "*", cwd, absolute: false, dot: false }), answers: "none ok none ok refused refused ok refused refused refused ok ok ok ok none error" },
  "fs.glob pattern":    { start: (pattern) => handlers.glob({ pattern, absolute: false, dot: false }), answers: "ok ok none ok none none none refused refused refused none none refused refused refused none" },
  "fs.glob dot":        { start: (pattern) => handlers.glob({ pattern, absolute: false, dot: true }),  answers: "ok ok none ok none none none refused refused refused none none refused refused refused none" },
  "fs.write path":      { start: (path) => handlers.write({ path, content: "x", encoding: "utf8", mode: "write" }), answers: "ok error ok error refused refused error refused refused refused error error error error ok error" },
  // The write makes a file next to the target, so the root itself is refused, also through a link
  "fs.write.json path": { start: (path) => handlers.writeJson({ path, value: 1 }),           answers: "ok    error  ok      refused refused refused error  refused refused refused refused refused refused refused ok error" },
  "fs.mkdir path":      { start: (path) => handlers.mkdir({ path, recursive: true }),        answers: "error ok     ok      ok     refused refused ok      refused refused refused ok ok ok ok error error" },
  "fs.rm path":         { start: (path) => handlers.rm({ path, recursive: true, force: true }), answers: "ok ok     ok      ok     refused refused refused refused refused refused refused refused refused refused ok error" },
  "fs.copy src":        { start: (src) => handlers.copy({ src, dest: "copied", recursive: true, overwrite: false }), answers: "ok ok error ok refused refused ok refused refused refused error error error error ok error" },
  // A copy into the root itself adds entries and removes nothing
  "fs.copy dest":       { start: (dest) => handlers.copy({ src: "other", dest, recursive: true, overwrite: true }), answers: "error ok ok error refused refused refused refused refused refused ok ok ok ok error error" },
  "fs.move src":        { start: (src) => handlers.move({ src, dest: "moved", overwrite: false }), answers: "ok ok error ok refused refused refused refused refused refused refused refused refused refused ok error" },
  "fs.move dest":       { start: (dest) => handlers.move({ src: "other", dest, overwrite: true }), answers: "error error ok error refused refused refused refused refused refused refused refused refused refused error error" },
  // fs.temp takes no path: its folder is .tmp of the root, and the path is the target of a link there
  "fs.temp .tmp":       { start: (path) => tempThrough(path),                                answers: "error ok     ok      ok     refused refused ok      refused refused refused ok ok ok ok error error" },
};

/**
 * The hold that each procedure takes for its check and its operation. A call that can move or copy a
 * link is alone in its root. Each other call shares the root.
 */
const HOLDS: Record<string, RootHoldMode> = {
  "fs.read": "shared",
  "fs.read.json": "shared",
  "fs.hash": "shared",
  "fs.stat": "shared",
  "fs.exists": "shared",
  "fs.readdir": "shared",
  "fs.watch": "shared",
  "fs.glob": "shared",
  "fs.write": "shared",
  "fs.write.json": "shared",
  "fs.mkdir": "shared",
  "fs.rm": "shared",
  "fs.temp": "shared",
  "fs.copy": "exclusive",
  "fs.move": "exclusive",
};

/** This function makes a temporary folder when `.tmp` of the root is a link to the path. */
async function tempThrough(path: string): Promise<unknown> {
  if (path !== KINDS.missing()) linkFolder(resolve(root, path), join(root, ".tmp"));
  return handlers.temp({});
}

/** A link to a folder: a junction on Windows (no privilege needed), a symlink elsewhere. */
function linkFolder(target: string, path: string): void {
  symlinkSync(target, path, WINDOWS ? "junction" : "dir");
}

/** The entries under a folder with the content of each file. It does not follow a link. */
function treeOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) return [`${path}/`, ...treeOf(path)];
      return [entry.isFile() ? `${path}=${readFileSync(path, "utf8")}` : `${path}@`];
    })
    .sort();
}

/** This function starts one cell and gives its answer. */
async function answerOf(row: Row, path: string): Promise<Answer> {
  try {
    const result = (await row.start(path)) as { matches?: string[] };
    return result.matches?.length === 0 ? "none" : "ok";
  } catch (error) {
    return isOutsideRoot(error) ? "refused" : "error";
  }
}

beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "client-fs-table-")));
  root = join(base, "root");
  outside = join(base, "outside");
  for (const folder of [root, outside, join(root, "sub"), join(root, "other"), join(base, "root2")]) mkdirSync(folder);
  writeFileSync(join(root, "a.json"), "{}");
  writeFileSync(join(root, "sub", "in.json"), "{}");
  writeFileSync(join(root, "other", "new.json"), "{}");
  writeFileSync(join(outside, "secret.json"), "{}");
  linkFolder(outside, join(root, "door"));
  linkFolder(root, join(root, "self"));
  linkFolder(join(root, "sub"), join(outside, "back"));
  linkFolder(join(root, "loop"), join(root, "loop"));
  // The file that `door/../a.json` names when a system follows the link first
  writeFileSync(join(base, "a.json"), "next to the root");
  handlers = rootedHandlers(root);
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe("the table of the root", () => {
  it("has a row for each procedure of the module", () => {
    const keys = fsModule.procedures.map((procedure) => pathToKey(procedure.path)).sort();
    expect(keys).toHaveLength(15);
    expect([...new Set(Object.keys(ROWS).map((row) => row.split(" ")[0]))].sort()).toEqual(keys);
    expect(Object.keys(HANDLER_NAMES).sort()).toEqual(keys);
  });

  it.each(Object.keys(ROWS))("has one answer for each kind of path: %s", (name) => {
    const answers = ROWS[name]!.answers.split(/\s+/);
    expect(answers).toHaveLength(COLUMNS.length);
    for (const answer of answers) expect(["ok", "none", "error", "refused"]).toContain(answer);
  });

  const cells = Object.entries(ROWS).flatMap(([name, row]) =>
    row.answers.split(/\s+/).map((answer, index) => ({ name, row, kind: COLUMNS[index]!, answer })),
  );
  // Windows has its own rules for a rename or a copy over a junction
  const linkOperation = (cell: { name: string; kind: Kind }): boolean => WINDOWS && cell.kind === "selfLink" && /write\.json|copy|move/.test(cell.name);
  // The rename of Windows puts a folder in the place of a file
  const folderOnFile = (cell: { name: string; kind: Kind }): boolean => WINDOWS && cell.name === "fs.move dest" && (cell.kind === "file" || cell.kind === "upAfterLink");

  it.each(cells.filter((cell) => !linkOperation(cell) && !folderOnFile(cell)))("$name, $kind: $answer", async ({ row, kind, answer }) => {
    const path = KINDS[kind]();
    const before = { outside: treeOf(outside), sibling: treeOf(join(base, "root2")), root: treeOf(root) };
    expect(await answerOf(row, path)).toBe(answer);
    expect(treeOf(outside)).toEqual(before.outside);
    expect(treeOf(join(base, "root2"))).toEqual(before.sibling);
    expect(readFileSync(join(base, "a.json"), "utf8")).toBe("next to the root");
    expect(lstatSync(root).isDirectory()).toBe(true);
    // A refused call changes nothing in the root. The link .tmp of the row fs.temp comes from the test.
    if (answer === "refused") expect(treeOf(root).filter((entry) => !entry.includes(".tmp"))).toEqual(before.root);
  });
});

describe("the hold of each procedure", () => {
  it("is in the table for each procedure of the module", () => {
    expect(Object.keys(HOLDS).sort()).toEqual(Object.keys(HANDLER_NAMES).sort());
  });

  /** This function starts each procedure while another call has a hold of the root, and gives the procedures that must wait. */
  async function waitingFor(mode: RootHoldMode): Promise<string[]> {
    let end!: () => void;
    const open = new Promise<void>((resolve) => (end = resolve));
    let started!: () => void;
    const start = new Promise<void>((resolve) => (started = resolve));
    const work = holdRoot(root, mode, async () => {
      started();
      await open;
    });
    await start;
    // A call that must wait gives TIMEOUT at once
    handlers = rootedHandlers(root, { waitMs: 0 });
    const waiting = new Set<string>();
    for (const [name, row] of Object.entries(ROWS)) {
      const code = await row.start("sub").then(
        () => undefined,
        (error: { code?: string }) => error.code,
      );
      if (code === "TIMEOUT") waiting.add(name.split(" ")[0]!);
    }
    end();
    await work;
    return [...waiting].sort();
  }

  it("makes each procedure wait for an exclusive hold", async () => {
    expect(await waitingFor("exclusive")).toEqual(Object.keys(HOLDS).sort());
  });

  it("makes only an exclusive procedure wait for a shared hold", async () => {
    expect(await waitingFor("shared")).toEqual(
      Object.keys(HOLDS)
        .filter((key) => HOLDS[key] === "exclusive")
        .sort(),
    );
  });
});
