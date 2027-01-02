/**
 * The unit tests of the reads of git files, on files in memory. Each test builds the bytes of git by hand: loose objects,
 * a pack with its index, refs, an index file and worktree folders. Thus each refusal of a read has a test, and no test
 * starts git.
 */

import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { configFlag, configValue, gitDirFromLink } from "./repo-format.js";
import {
  applyDelta,
  cleanFromFiles,
  type GitFileAccess,
  type GitFileStat,
  GitRepoFiles,
  nodeGitFileAccess,
  parseIndex,
  REMOTE_WALK_MAX,
  REPO_FILES_ATTRIBUTES,
  worktreesFromFiles,
} from "./repo-files.js";

interface FakeNode {
  readonly kind: "dir" | "file" | "link";
  readonly data: Buffer;
  readonly mtimeNs: bigint;
  readonly ctimeNs: bigint;
}

/** Files in memory. Each path goes through `join`, as in the reads. */
class FakeFiles implements GitFileAccess {
  readonly nodes = new Map<string, FakeNode>();
  /** The folders that exist, but that the reader cannot list. */
  readonly unlistable = new Set<string>();
  /** The files that exist, but that the reader cannot open. */
  readonly unreadable = new Set<string>();
  /** The files that the owner can execute. Without a value, the access does not tell the execute bit. */
  executables: Set<string> | undefined;
  /** The count of the calls of `readAt`. */
  reads = 0;

  file(path: string, data: string | Buffer, times: { mtimeNs?: bigint; ctimeNs?: bigint } = {}): this {
    const key = join(path);
    this.dir(dirname(key));
    this.nodes.set(key, { kind: "file", data: Buffer.from(data), mtimeNs: times.mtimeNs ?? 1n, ctimeNs: times.ctimeNs ?? 1n });
    return this;
  }

  link(path: string): this {
    const key = join(path);
    this.dir(dirname(key));
    this.nodes.set(key, { kind: "link", data: Buffer.alloc(0), mtimeNs: 1n, ctimeNs: 1n });
    return this;
  }

  dir(path: string): this {
    let key = join(path);
    while (!this.nodes.has(key)) {
      this.nodes.set(key, { kind: "dir", data: Buffer.alloc(0), mtimeNs: 1n, ctimeNs: 1n });
      const up = dirname(key);
      if (up === key) break;
      key = up;
    }
    return this;
  }

  entries(path: string): { name: string; kind: "dir" | "file" | "link" }[] | null {
    const key = join(path);
    const node = this.nodes.get(key);
    if (node === undefined || node.kind !== "dir" || this.unlistable.has(key)) return null;
    return [...this.nodes].filter(([child]) => child !== key && dirname(child) === key).map(([child, value]) => ({ name: basename(child), kind: value.kind }));
  }

  readText(path: string): string | null {
    const node = this.nodes.get(join(path));
    return node?.kind === "file" && !this.unreadable.has(join(path)) ? node.data.toString("utf8") : null;
  }

  readAt(path: string, position: number, length: number): Uint8Array | null {
    this.reads += 1;
    const node = this.nodes.get(join(path));
    return node?.kind === "file" ? node.data.subarray(position, position + length) : null;
  }

  fileStat(path: string): GitFileStat | null {
    const node = this.nodes.get(join(path));
    return node === undefined ? null : { kind: node.kind, size: node.data.length, mtimeNs: node.mtimeNs, ctimeNs: node.ctimeNs, executable: this.executables?.has(join(path)) };
  }
}

const ROOT = join("/", "w");
const COMMON = join(ROOT, "repo", ".git");
const OBJECTS = join(COMMON, "objects");

/** An object id of 40 hex digits from one byte, for example `id("ab")`. */
const id = (byte: string): string => byte.repeat(20);
/** An object id of 40 hex digits from a number. */
const idOf = (n: number): string => (n + 1).toString(16).padStart(40, "0");

/** The bytes that a loose object holds: the header and the body, deflated. */
const looseBytes = (type: string, body: Buffer | string): Buffer => {
  const content = Buffer.from(body);
  return deflateSync(Buffer.concat([Buffer.from(`${type} ${content.length}\0`, "latin1"), content]));
};

const loose = (files: FakeFiles, objectId: string, type: string, body: Buffer | string, dir = OBJECTS): void => {
  files.file(join(dir, objectId.slice(0, 2), objectId.slice(2)), looseBytes(type, body));
};

const commitBody = (tree: string, parents: readonly string[]): string => `tree ${tree}\n${parents.map((parent) => `parent ${parent}\n`).join("")}author T <t@example.com> 0 +0000\n\nmessage\n`;

/** Bytes that zlib cannot shrink: a chain of SHA-256 digests. */
const noise = (length: number, seed: string): Buffer => {
  const parts: Buffer[] = [];
  let digest = createHash("sha256").update(seed).digest();
  while (parts.length * 32 < length) {
    parts.push(digest);
    digest = createHash("sha256").update(digest).digest();
  }
  return Buffer.concat(parts).subarray(0, length);
};

/** The size of a delta header: 7 bits in each byte, the low bits first. */
const deltaSize = (value: number): number[] => {
  const out: number[] = [];
  let rest = value;
  do {
    let byte = rest & 0x7f;
    rest = Math.floor(rest / 128);
    if (rest > 0) byte |= 0x80;
    out.push(byte);
  } while (rest > 0);
  return out;
};

/** The header of an object in a pack: the type and the size. */
const packHeader = (type: number, size: number): Buffer => {
  const out: number[] = [];
  let byte = (type << 4) | (size & 15);
  let rest = Math.floor(size / 16);
  while (rest > 0) {
    out.push(byte | 0x80);
    byte = rest & 0x7f;
    rest = Math.floor(rest / 128);
  }
  out.push(byte);
  return Buffer.from(out);
};

/** The distance back to the base of an ofs-delta, in the encoding of git. */
const ofsBack = (back: number): Buffer => {
  const out = [back & 0x7f];
  let rest = Math.floor(back / 128);
  while (rest > 0) {
    rest -= 1;
    out.unshift(0x80 | (rest & 0x7f));
    rest = Math.floor(rest / 128);
  }
  return Buffer.from(out);
};

/** The index of a pack, version 2. An entry with `large` puts its offset in the table of 8-byte offsets. */
const packIndex = (entries: readonly { id: string; offset: number; large?: boolean }[]): Buffer => {
  const sorted = [...entries].sort((a, b) => (a.id < b.id ? -1 : 1));
  const fanout = Buffer.alloc(1024);
  for (let byte = 0; byte < 256; byte++) fanout.writeUInt32BE(sorted.filter((entry) => Number.parseInt(entry.id.slice(0, 2), 16) <= byte).length, byte * 4);
  const small = Buffer.alloc(4 * sorted.length);
  const large: Buffer[] = [];
  sorted.forEach((entry, index) => {
    if (entry.large === true) {
      small.writeUInt32BE((0x8000_0000 | large.length) >>> 0, index * 4);
      const value = Buffer.alloc(8);
      value.writeBigUInt64BE(BigInt(entry.offset));
      large.push(value);
    } else small.writeUInt32BE(entry.offset, index * 4);
  });
  return Buffer.concat([
    Buffer.from([0xff, 0x74, 0x4f, 0x63, 0, 0, 0, 2]),
    fanout,
    ...sorted.map((entry) => Buffer.from(entry.id, "hex")),
    Buffer.alloc(4 * sorted.length),
    small,
    ...large,
  ]);
};

/** A pack in memory: each object is added at the end, and gives its offset. */
class PackBuilder {
  #parts: Buffer[] = [Buffer.from("PACK\0\0\0\x02\0\0\0\0", "latin1")];
  #length = 12;

  add(...parts: Buffer[]): number {
    const offset = this.#length;
    for (const part of parts) {
      this.#parts.push(part);
      this.#length += part.length;
    }
    return offset;
  }

  bytes(): Buffer {
    return Buffer.concat(this.#parts);
  }
}

describe("GitRepoFiles: loose objects", () => {
  it("reads a loose object, and refuses a wrong size, an unknown type, bad zlib data, a folder and a bad id", () => {
    const files = new FakeFiles();
    loose(files, id("11"), "blob", "abc");
    files.file(join(OBJECTS, "22", id("22").slice(2)), deflateSync(Buffer.from("blob 9\0abc", "latin1")));
    loose(files, id("33"), "weird", "abc");
    files.file(join(OBJECTS, "44", id("44").slice(2)), Buffer.from("not zlib"));
    files.dir(join(OBJECTS, "55", id("55").slice(2)));
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.object(id("11"))).toEqual({ type: "blob", body: Buffer.from("abc") });
    expect(repo.object(id("22"))).toBeNull();
    expect(repo.object(id("33"))).toBeNull();
    expect(repo.object(id("44"))).toBeNull();
    expect(repo.object(id("55"))).toBeNull();
    expect(repo.object("xyz")).toBeNull();
    expect(repo.object(id("11"), 65)).toBeNull();
    expect(repo.object(id("66"))).toBeNull();
  });

  it("reads the objects of the alternates, absolute and relative, and skips comments and empty lines", () => {
    const files = new FakeFiles();
    const absoluteDir = join(ROOT, "shared", "objects");
    const relativeDir = join(ROOT, "other", "objects");
    files.file(join(OBJECTS, "info", "alternates"), `# a comment\r\n\r\n${absoluteDir}\n../../../other/objects\n`);
    loose(files, id("aa"), "tag", "a tag", absoluteDir);
    loose(files, id("bb"), "tree", "", relativeDir);
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.object(id("aa"))?.type).toBe("tag");
    expect(repo.object(id("bb"))?.type).toBe("tree");
  });

  it("gives no object with more bytes than the limit, from a small file that grows", () => {
    const files = new FakeFiles();
    const size = 128 * 1024 * 1024 + 1;
    // 128 MB of zeros make a file of some hundred KB
    loose(files, id("12"), "blob", Buffer.alloc(size));
    expect(new GitRepoFiles(COMMON, files).object(id("12"))).toBeNull();
  });

  it("gives no object that is not loose when a pack folder is not readable", () => {
    const files = new FakeFiles();
    files.dir(join(OBJECTS, "pack"));
    files.unlistable.add(join(OBJECTS, "pack"));
    expect(new GitRepoFiles(COMMON, files).object(id("77"))).toBeNull();
  });
});

describe("GitRepoFiles: packs", () => {
  const base = noise(300, "base");
  const filler = noise(200, "filler");
  const looseBase = Buffer.from("the loose base");

  /** A pack with each kind of entry, and the ids that find them. */
  const build = (): { files: FakeFiles; pack: Buffer; index: Buffer; entries: { id: string; offset: number; large?: boolean }[] } => {
    const pack = new PackBuilder();
    const blob = pack.add(packHeader(3, base.length), deflateSync(base));
    pack.add(packHeader(3, filler.length), deflateSync(filler));
    const ofsDelta = Buffer.from([...deltaSize(300), ...deltaSize(305), 0x90, 0x2c, 0xb1, 0x2c, 0x00, 0x01, 5, ...Buffer.from("extra")]);
    const ofsAt = pack.add(packHeader(6, ofsDelta.length));
    pack.add(ofsBack(ofsAt - blob), deflateSync(ofsDelta));
    const refDelta = Buffer.from([...deltaSize(looseBase.length), ...deltaSize(looseBase.length + 1), 0x90, looseBase.length, 1, 0x21]);
    const refAt = pack.add(packHeader(7, refDelta.length), Buffer.from(id("e1"), "hex"), deflateSync(refDelta));
    const missingAt = pack.add(packHeader(7, refDelta.length), Buffer.from(id("e2"), "hex"), deflateSync(refDelta));
    const badDelta = Buffer.from([...deltaSize(299), ...deltaSize(1), 1, 0x41]);
    const badAt = pack.add(packHeader(6, badDelta.length), ofsBack(pack.bytes().length - blob), deflateSync(badDelta));
    const unknownAt = pack.add(packHeader(5, 0), Buffer.from([0]));
    const zlibAt = pack.add(packHeader(3, 4), Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]));
    const sizeAt = pack.add(packHeader(3, 10), deflateSync(Buffer.from("abc")));
    const endAt = pack.add(Buffer.from([0x30]));
    const entries = [
      { id: id("00"), offset: blob },
      { id: id("10"), offset: blob },
      { id: `10${"ff".repeat(19)}`, offset: blob },
      { id: id("30"), offset: ofsAt },
      { id: id("40"), offset: refAt },
      { id: id("50"), offset: missingAt },
      { id: id("60"), offset: badAt },
      { id: id("70"), offset: unknownAt },
      { id: id("80"), offset: zlibAt },
      { id: id("90"), offset: sizeAt },
      { id: id("a0"), offset: blob, large: true },
      { id: id("b0"), offset: endAt },
    ];
    const bytes = pack.bytes();
    const index = packIndex(entries);
    const files = new FakeFiles();
    files.file(join(OBJECTS, "pack", "pack-1.idx"), index);
    files.file(join(OBJECTS, "pack", "pack-1.pack"), bytes);
    files.file(join(OBJECTS, "pack", "pack-1.keep"), "");
    files.dir(join(OBJECTS, "pack", "folder.idx"));
    loose(files, id("e1"), "blob", looseBase);
    return { files, pack: bytes, index, entries };
  };

  it("reads full objects, deltas on an offset and on an id, and an offset of 8 bytes", () => {
    const repo = new GitRepoFiles(COMMON, build().files);
    expect(repo.object(id("00"))?.body).toEqual(base);
    expect(repo.object(id("10"))?.body).toEqual(base);
    expect(repo.object(`10${"ff".repeat(19)}`)?.body).toEqual(base);
    expect(repo.object(id("a0"))?.body).toEqual(base);
    expect(repo.object(id("30"))).toEqual({ type: "blob", body: Buffer.concat([base, Buffer.from("extra")]) });
    expect(repo.object(id("40"))).toEqual({ type: "blob", body: Buffer.concat([looseBase, Buffer.from("!")]) });
  });

  it("refuses a missing base, a bad delta, an unknown type, bad zlib data, a wrong size, a short read and a deep chain", () => {
    const repo = new GitRepoFiles(COMMON, build().files);
    for (const name of ["50", "60", "70", "80", "90", "b0"]) expect([name, repo.object(id(name))]).toEqual([name, null]);
    expect(repo.object(`10${"80".repeat(19)}`)).toBeNull();
    expect(repo.object(id("c0"))).toBeNull();
    expect(repo.object(id("30"), 64)).toBeNull();
  });

  it("refuses a size over the limit before it takes the memory, and a base that is the object itself", () => {
    const pack = new PackBuilder();
    const huge = pack.add(packHeader(3, 2 ** 40), deflateSync(base));
    const self = pack.add(packHeader(6, 4), Buffer.from([0]), deflateSync(Buffer.from("abcd")));
    const files = new FakeFiles();
    files.file(join(OBJECTS, "pack", "pack-1.idx"), packIndex([{ id: id("01"), offset: huge }, { id: id("02"), offset: self }]));
    files.file(join(OBJECTS, "pack", "pack-1.pack"), pack.bytes());
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.object(id("01"))).toBeNull();
    files.reads = 0;
    expect(repo.object(id("02"))).toBeNull();
    expect(files.reads).toBeLessThan(10);
  });

  it("reads the same bytes in blocks: an object over the edge of a block, and one larger than a block", () => {
    const pack = new PackBuilder();
    const small = noise(60_000, "first");
    const middle = noise(20_000, "over the edge");
    const large = noise(200_000, "large");
    const entries = [
      { id: id("01"), offset: pack.add(packHeader(3, small.length), deflateSync(small)) },
      { id: id("02"), offset: pack.add(packHeader(3, middle.length), deflateSync(middle)) },
      { id: id("03"), offset: pack.add(packHeader(3, large.length), deflateSync(large)) },
    ];
    const files = new FakeFiles();
    files.file(join(OBJECTS, "pack", "pack-1.idx"), packIndex(entries));
    files.file(join(OBJECTS, "pack", "pack-1.pack"), pack.bytes());
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.object(id("01"))?.body.equals(small)).toBe(true);
    expect(repo.object(id("02"))?.body.equals(middle)).toBe(true);
    expect(repo.object(id("03"))?.body.equals(large)).toBe(true);
  });

  it("gives no object when the index or the pack is not readable", () => {
    const { pack, index } = build();
    const count = 12;
    const names = 1032;
    const offsets = names + count * 20 + count * 4;
    const cuts = {
      short: index.subarray(0, 1031),
      magic: Buffer.concat([Buffer.from([0, 0, 0, 0]), index.subarray(4)]),
      version: Buffer.concat([index.subarray(0, 7), Buffer.from([1]), index.subarray(8)]),
      names: index.subarray(0, names + 10),
      offsets: index.subarray(0, offsets),
      large: index.subarray(0, offsets + count * 4),
    };
    for (const [name, bytes] of Object.entries(cuts)) {
      const files = new FakeFiles();
      files.file(join(OBJECTS, "pack", "pack-1.idx"), bytes);
      files.file(join(OBJECTS, "pack", "pack-1.pack"), pack);
      const objectId = name === "large" ? id("a0") : id("10");
      expect([name, new GitRepoFiles(COMMON, files).object(objectId)]).toEqual([name, null]);
    }
    const noPack = new FakeFiles();
    noPack.file(join(OBJECTS, "pack", "pack-1.idx"), index);
    expect(new GitRepoFiles(COMMON, noPack).object(id("10"))).toBeNull();
  });
});

describe("GitRepoFiles: refs and history", () => {
  const tree = id("ee");

  it("reads loose, symbolic and packed refs", () => {
    const files = new FakeFiles();
    files.file(join(COMMON, "refs", "heads", "main"), `${id("01")}\n`);
    files.file(join(COMMON, "refs", "heads", "alias"), "ref: refs/heads/main\n");
    files.file(join(COMMON, "refs", "heads", "empty"), "\n");
    files.file(join(COMMON, "packed-refs"), `# pack-refs with: peeled\r\n${id("02")} refs/heads/packed\n^${id("03")}\n${id("04")} refs/heads/empty\nbroken\n`);
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.ref("refs/heads/main")).toBe(id("01"));
    expect(repo.ref("refs/heads/alias")).toBe(id("01"));
    expect(repo.ref("refs/heads/packed")).toBe(id("02"));
    expect(repo.ref("refs/heads/empty")).toBe(id("04"));
    expect(repo.ref("refs/heads/none")).toBeNull();
    expect(repo.packedRefs().size).toBe(2);
  });

  it("follows no name out of the refs, no loop, and gives no text that is not a hash", () => {
    const files = new FakeFiles();
    files.file(join(COMMON, "refs", "heads", "out"), "ref: ../../secret\n");
    files.file(join(ROOT, "secret"), `${id("09")}\n`);
    files.file(join(COMMON, "refs", "heads", "up"), "ref: refs/../../../secret\n");
    files.file(join(COMMON, "refs", "heads", "loop"), "ref: refs/heads/loop\n");
    files.file(join(COMMON, "refs", "heads", "text"), "no hash\n");
    files.file(join(COMMON, "refs", "heads", "short"), "abc123\n");
    const repo = new GitRepoFiles(COMMON, files);
    for (const name of ["out", "up", "loop", "text", "short"]) expect([name, repo.ref(`refs/heads/${name}`)]).toEqual([name, null]);
    expect(repo.ref("../../secret")).toBeNull();
  });

  it("tells a ref that does not exist from a ref that it cannot read", () => {
    const files = new FakeFiles();
    const heads = join(COMMON, "refs", "heads");
    files.file(join(heads, "closed"), `${id("01")}\n`);
    files.unreadable.add(join(heads, "closed"));
    files.dir(join(heads, "folder"));
    files.file(join(heads, "hidden", "x"), `${id("01")}\n`);
    files.unreadable.add(join(heads, "hidden", "x"));
    files.unlistable.add(join(heads, "hidden"));
    files.file(join(COMMON, "packed-refs"), `${id("02")} refs/heads/closed\n${id("03")} refs/heads/folder\n`);
    const repo = new GitRepoFiles(COMMON, files);
    // The packed line of an unreadable loose ref can be old
    expect([repo.ref("refs/heads/closed"), repo.refIsAbsent("refs/heads/closed")]).toEqual([null, false]);
    // git leaves the empty folder of a deleted ref
    expect(repo.ref("refs/heads/folder")).toBe(id("03"));
    expect(repo.refIsAbsent("refs/heads/none")).toBe(true);
    expect(repo.refIsAbsent("refs/heads/hidden/x")).toBe(false);
    files.unreadable.add(join(COMMON, "packed-refs"));
    expect(new GitRepoFiles(COMMON, files).refIsAbsent("refs/heads/none")).toBe(false);
  });

  it("reads packed-refs again after a change of the file", () => {
    const files = new FakeFiles();
    files.file(join(COMMON, "packed-refs"), `${id("02")} refs/heads/main\n`);
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.ref("refs/heads/main")).toBe(id("02"));
    files.file(join(COMMON, "packed-refs"), `${id("03")} refs/heads/main\n`, { mtimeNs: 2n });
    expect(repo.ref("refs/heads/main")).toBe(id("03"));
  });

  it("gives no ref and no count for a repository with refs in another format", () => {
    const files = new FakeFiles();
    files.file(join(COMMON, "config"), "[core]\n\tbare = false\n[extensions]\n\trefStorage = reftable\n");
    files.file(join(COMMON, "HEAD"), "ref: refs/heads/.invalid\n");
    loose(files, id("c1"), "commit", commitBody(tree, []));
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.refsInFiles).toBe(false);
    expect(repo.ref("HEAD")).toBeNull();
    expect(repo.unpushed(id("c1"))).toBeNull();
    expect(worktreesFromFiles(join(ROOT, "repo"), repo, files)).toBeNull();
  });

  it("gives the commit of a commit object only, with its tree", () => {
    const files = new FakeFiles();
    loose(files, id("01"), "blob", "not a commit");
    loose(files, id("02"), "commit", "author T\n\nno tree\n");
    loose(files, id("03"), "commit", `tree ${tree}\nparent ${id("01")}`);
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.commit(id("01"))).toBeNull();
    expect(repo.commit(id("02"))).toBeNull();
    expect(repo.commit(id("03"))).toEqual({ tree, parents: [id("01")] });
  });

  /** Three commits in a line, `c1` to `c3`. The remote refs name `c2`, loose and packed. */
  const history = (): FakeFiles => {
    const files = new FakeFiles();
    loose(files, id("c1"), "commit", commitBody(tree, []));
    loose(files, id("c2"), "commit", commitBody(tree, [id("c1")]));
    loose(files, id("c3"), "commit", commitBody(tree, [id("c2")]));
    files.file(join(COMMON, "refs", "remotes", "origin", "main"), `${id("c2")}\n`);
    files.file(join(COMMON, "refs", "remotes", "origin", "HEAD"), "ref: refs/remotes/origin/main\n");
    files.link(join(COMMON, "refs", "remotes", "origin", "link"));
    files.file(join(COMMON, "packed-refs"), `${id("c1")} refs/remotes/up/old\n${id("c3")} refs/heads/main\n`);
    return files;
  };

  it("walks the remote history once, and counts the commits on no remote", () => {
    const repo = new GitRepoFiles(COMMON, history());
    expect([...repo.remoteTips()].sort()).toEqual([id("c1"), id("c2")]);
    expect(repo.unpushed(id("c3"))).toBe(1);
    expect(repo.unpushed(id("c2"))).toBe(0);
    expect(repo.remoteHistory().complete).toBe(true);
  });

  it("is not sure when a commit is not readable, in the remote history or in the local one", () => {
    const remote = history();
    remote.file(join(COMMON, "refs", "remotes", "origin", "gone"), `${id("d1")}\n`);
    expect(new GitRepoFiles(COMMON, remote).unpushed(id("c3"))).toBeNull();
    const local = history();
    loose(local, id("c4"), "commit", commitBody(tree, [id("d2")]));
    expect(new GitRepoFiles(COMMON, local).unpushed(id("c4"))).toBeNull();
  });

  it("is not sure when a remote ref or a folder of remote refs is not readable", () => {
    const cases: Record<string, (files: FakeFiles) => void> = {
      ref: (files) => files.unreadable.add(join(COMMON, "refs", "remotes", "origin", "main")),
      folder: (files) => files.unlistable.add(join(COMMON, "refs", "remotes", "origin")),
      packed: (files) => files.unreadable.add(join(COMMON, "packed-refs")),
    };
    for (const [name, change] of Object.entries(cases)) {
      const files = history();
      change(files);
      expect([name, new GitRepoFiles(COMMON, files).unpushed(id("c3"))]).toEqual([name, null]);
    }
  });

  it("opens the pack files only some times for a walk of many commits", () => {
    const files = new FakeFiles();
    const pack = new PackBuilder();
    const length = 2000;
    const entries = Array.from({ length }, (_, n) => {
      const body = Buffer.from(commitBody(tree, n === 0 ? [] : [idOf(n - 1)]));
      return { id: idOf(n), offset: pack.add(packHeader(1, body.length), deflateSync(body)) };
    });
    files.file(join(OBJECTS, "pack", "pack-1.idx"), packIndex(entries));
    files.file(join(OBJECTS, "pack", "pack-1.pack"), pack.bytes());
    files.file(join(COMMON, "refs", "remotes", "origin", "main"), idOf(length - 1));
    const repo = new GitRepoFiles(COMMON, files);
    expect(repo.remoteHistory().set.size).toBe(length);
    // One read for each part of each object is more than 20000 reads
    expect(files.reads).toBeLessThan(100);
  });

  it("is not sure when replace refs or grafts change the parents", () => {
    const cases: Record<string, (files: FakeFiles) => void> = {
      closed: (files) => files.dir(join(COMMON, "refs", "replace")).unlistable.add(join(COMMON, "refs", "replace")),
      loose: (files) => files.file(join(COMMON, "refs", "replace", id("c1")), id("c2")),
      packed: (files) => files.file(join(COMMON, "packed-refs"), `${id("c1")} refs/replace/${id("c2")}\n`),
      grafts: (files) => files.file(join(COMMON, "info", "grafts"), `${id("c1")}\n`),
    };
    for (const [name, change] of Object.entries(cases)) {
      const files = history();
      change(files);
      const repo = new GitRepoFiles(COMMON, files);
      expect([name, repo.unpushed(id("c3")), repo.remoteHistory().complete]).toEqual([name, null, false]);
    }
  });

  it("stops each walk at the limit of commits", () => {
    const files = new FakeFiles();
    const length = REMOTE_WALK_MAX + 2;
    for (let n = 0; n < length; n++) loose(files, idOf(n), "commit", commitBody(tree, n === 0 ? [] : [idOf(n - 1)]));
    const local = new GitRepoFiles(COMMON, files);
    expect(local.unpushed(idOf(length - 1))).toBeNull();
    files.file(join(COMMON, "refs", "remotes", "origin", "main"), idOf(length - 1));
    const remote = new GitRepoFiles(COMMON, files);
    expect(remote.remoteHistory()).toMatchObject({ complete: false });
    expect(remote.remoteHistory().set.size).toBe(REMOTE_WALK_MAX);
    expect(remote.unpushed(idOf(length - 1))).toBe(0);
    expect(remote.unpushed(id("f0"))).toBeNull();
  });
});

describe("applyDelta", () => {
  it("copies 64 KiB for a copy of length 0, and reads each byte of an offset and a length", () => {
    const base = noise(0x10000 + 0x0102, "big");
    const whole = Buffer.from([...deltaSize(base.length), ...deltaSize(0x10000), 0x80]);
    expect(applyDelta(base, whole)).toEqual(base.subarray(0, 0x10000));
    const all = Buffer.from([...deltaSize(base.length), ...deltaSize(2), 0xff, 0x01, 0x01, 0x00, 0x00, 0x02, 0x00, 0x00]);
    expect(applyDelta(base, all)).toEqual(base.subarray(0x0101, 0x0103));
  });

  it("refuses a result over the limit before it takes the memory", () => {
    const base = Buffer.from("abc");
    for (const size of [2 ** 30, 2 ** 52]) expect(applyDelta(base, Buffer.from([3, ...deltaSize(size), 1, 0x41]))).toBeNull();
  });

  it("refuses a copy out of the base, an insert past the end, and a short result", () => {
    const base = Buffer.from("abc");
    expect(applyDelta(base, Buffer.from([3, 2, 0x91, 2, 2]))).toBeNull();
    expect(applyDelta(base, Buffer.from([3, 1, 2, 0x41, 0x42]))).toBeNull();
    expect(applyDelta(base, Buffer.from([3, 5, 1, 0x41]))).toBeNull();
    expect(applyDelta(base, Buffer.from([3, 5, 4, 0x41]))).toBeNull();
  });
});

describe("worktreesFromFiles", () => {
  const MAIN = join(ROOT, "repo");
  const ADMIN = join(COMMON, "worktrees");

  const repoWith = (setup: (files: FakeFiles) => void): { files: FakeFiles; repo: GitRepoFiles } => {
    const files = new FakeFiles();
    files.file(join(COMMON, "refs", "heads", "main"), id("01"));
    files.file(join(COMMON, "HEAD"), "ref: refs/heads/main\n");
    setup(files);
    return { files, repo: new GitRepoFiles(COMMON, files) };
  };

  it("gives the main checkout alone when there is no worktrees folder, also with a detached HEAD", () => {
    const { files, repo } = repoWith((f) => f.file(join(COMMON, "HEAD"), `${id("02")}\n`));
    expect(worktreesFromFiles(MAIN, repo, files)).toEqual([{ path: MAIN, head: id("02"), branch: null, bare: false, locked: false, prunable: false }]);
  });

  it("gives null with no HEAD, an unreadable worktrees folder, a tree with no gitdir, or a tree with no HEAD", () => {
    const cases: Record<string, (files: FakeFiles) => void> = {
      head: (files) => files.file(join(COMMON, "HEAD"), "  \n"),
      folder: (files) => {
        files.dir(ADMIN);
        files.unlistable.add(join(ADMIN));
      },
      gitdir: (files) => files.file(join(ADMIN, "a", "HEAD"), id("03")),
      treeHead: (files) => files.file(join(ADMIN, "a", "gitdir"), join(ROOT, "trees", "a", ".git")),
    };
    for (const [name, setup] of Object.entries(cases)) {
      const { files, repo } = repoWith(setup);
      expect([name, worktreesFromFiles(MAIN, repo, files)]).toEqual([name, null]);
    }
  });

  it("gives a bare repository with no head and no branch, and is not sure when only the folder looks bare", () => {
    const bare = repoWith((files) => files.file(join(COMMON, "config"), "[core]\n\tbare = true ; a comment\n"));
    expect(worktreesFromFiles(COMMON, bare.repo, bare.files)).toEqual([{ path: COMMON, head: null, branch: null, bare: true, locked: false, prunable: false }]);
    const own = repoWith((files) => files.file(join(COMMON, "config"), "[core]\n\tbare = false\n[extensions]\n\tworktreeConfig = true\n").file(join(COMMON, "config.worktree"), "[core]\n\tbare\n"));
    expect(worktreesFromFiles(MAIN, own.repo, own.files)?.[0]).toMatchObject({ head: null, branch: null, bare: true });
    const open = repoWith((files) => files.file(join(COMMON, "config"), "[user]\n\tname = bare\n"));
    expect(worktreesFromFiles(COMMON, open.repo, open.files)).toBeNull();
  });

  it("gives null for a HEAD that is no hash, and for a branch that it cannot read", () => {
    const text = repoWith((files) => files.file(join(COMMON, "HEAD"), "damaged\n"));
    expect(worktreesFromFiles(MAIN, text.repo, text.files)).toBeNull();
    const closed = repoWith((files) => files.unreadable.add(join(COMMON, "refs", "heads", "main")));
    expect(worktreesFromFiles(MAIN, closed.repo, closed.files)).toBeNull();
  });

  it("reads relative and absolute gitdir files, a locked tree and a prunable tree, in the order of the names", () => {
    const { files, repo } = repoWith((f) => {
      f.file(join(ADMIN, "note.txt"), "a file, not a tree");
      f.file(join(ADMIN, "b", "gitdir"), join("..", "..", "..", "..", "trees", "b", ".git"));
      f.file(join(ADMIN, "b", "HEAD"), "ref: refs/heads/main");
      f.file(join(ROOT, "trees", "b", ".git"), "gitdir: x");
      f.file(join(ADMIN, "a", "gitdir"), join(ROOT, "gone", "a", "link"));
      f.file(join(ADMIN, "a", "HEAD"), id("03"));
      f.file(join(ADMIN, "c", "gitdir"), join(ROOT, "gone", "c", ".git"));
      f.file(join(ADMIN, "c", "HEAD"), "ref: refs/heads/new");
      f.file(join(ADMIN, "c", "locked"), "");
    });
    expect(worktreesFromFiles(MAIN, repo, files)).toEqual([
      { path: MAIN, head: id("01"), branch: "main", bare: false, locked: false, prunable: false },
      { path: join(ROOT, "gone", "a"), head: id("03"), branch: null, bare: false, locked: false, prunable: true },
      { path: join(ROOT, "trees", "b"), head: id("01"), branch: "main", bare: false, locked: false, prunable: false },
      { path: join(ROOT, "gone", "c"), head: null, branch: "new", bare: false, locked: true, prunable: false },
    ]);
  });
});

interface EntrySpec {
  readonly path: string;
  readonly mtimeS?: number;
  readonly mtimeNs?: number;
  readonly ctimeS?: number;
  readonly ctimeNs?: number;
  readonly mode?: number;
  readonly size?: number;
  readonly stage?: number;
  readonly skipWorktree?: boolean;
  readonly intentToAdd?: boolean;
  readonly assumeUnchanged?: boolean;
}

/** One extension of the index: its signature, its size and its body. */
const extension = (signature: string, body: Buffer): Buffer => {
  const head = Buffer.alloc(8);
  head.write(signature, 0, "latin1");
  head.writeUInt32BE(body.length, 4);
  return Buffer.concat([head, body]);
};

/** The cache tree extension: the top folder first, with its count of entries and its tree. */
const treeExtension = (tree: string, count = "1", path = ""): Buffer =>
  extension("TREE", Buffer.concat([Buffer.from(`${path}\0${count} 0\n`, "latin1"), Buffer.from(tree, "hex")]));

/** The bytes of an index of git, versions 2 to 4. */
const indexFile = (version: number, entries: readonly EntrySpec[], extensions: readonly Buffer[] = [], hashLength = 20): Buffer => {
  const head = Buffer.alloc(12);
  head.write("DIRC", 0, "latin1");
  head.writeUInt32BE(version, 4);
  head.writeUInt32BE(entries.length, 8);
  const parts: Buffer[] = [head];
  let previous = Buffer.alloc(0);
  for (const entry of entries) {
    const path = Buffer.from(entry.path, "utf8");
    const extended = entry.skipWorktree === true || entry.intentToAdd === true;
    const fixed = Buffer.alloc(40 + hashLength + 2 + (extended ? 2 : 0));
    fixed.writeUInt32BE(entry.ctimeS ?? 1, 0);
    fixed.writeUInt32BE(entry.ctimeNs ?? 0, 4);
    fixed.writeUInt32BE(entry.mtimeS ?? 1, 8);
    fixed.writeUInt32BE(entry.mtimeNs ?? 0, 12);
    fixed.writeUInt32BE(entry.mode ?? 0o100644, 24);
    fixed.writeUInt32BE(entry.size ?? 0, 36);
    fixed.writeUInt16BE(((entry.stage ?? 0) << 12) | (entry.assumeUnchanged === true ? 0x8000 : 0) | (extended ? 0x4000 : 0) | Math.min(path.length, 0xfff), 40 + hashLength);
    if (extended) fixed.writeUInt16BE((entry.skipWorktree === true ? 0x4000 : 0) | (entry.intentToAdd === true ? 0x2000 : 0), 42 + hashLength);
    if (version === 4) {
      let common = 0;
      while (common < previous.length && common < path.length && previous[common] === path[common]) common++;
      const strip = previous.length - common;
      const varint = strip < 128 ? [strip] : [0x80 | ((strip >> 7) - 1), strip & 0x7f];
      parts.push(fixed, Buffer.from(varint), path.subarray(common), Buffer.alloc(1));
    } else {
      const length = Math.ceil((fixed.length + path.length + 1) / 8) * 8;
      const padded = Buffer.alloc(length - fixed.length);
      padded.write(entry.path, 0, "utf8");
      parts.push(fixed, padded);
    }
    previous = path;
  }
  return Buffer.concat([...parts, ...extensions, Buffer.alloc(hashLength)]);
};

describe("parseIndex", () => {
  it("reads versions 2, 3 and 4, the flags, the stage and the cache tree", () => {
    const tree = id("7e");
    const v2 = parseIndex(indexFile(2, [{ path: "a.txt", size: 3, stage: 2 }], [treeExtension(tree)]));
    expect(v2).toMatchObject({ rootTree: tree, unsure: false, entries: [{ path: "a.txt", size: 3, stage: 2, skipWorktree: false, intentToAdd: false }] });
    const v3 = parseIndex(indexFile(3, [{ path: "s", skipWorktree: true }, { path: "t", intentToAdd: true }]));
    expect(v3?.entries.map((entry) => [entry.path, entry.skipWorktree, entry.intentToAdd])).toEqual([["s", true, false], ["t", false, true]]);
    const long = `${"d".repeat(199)}/x`;
    const v4 = parseIndex(indexFile(4, [{ path: "dir/a" }, { path: "dir/b" }, { path: long }, { path: "e" }]));
    expect(v4?.entries.map((entry) => entry.path)).toEqual(["dir/a", "dir/b", long, "e"]);
    // The two letters have the same first byte, so git keeps one half of a letter
    const accents = ["é", "é/à", "è", "🙂a", "🙃a"];
    expect(parseIndex(indexFile(4, accents.map((path) => ({ path }))))?.entries.map((entry) => entry.path)).toEqual(accents);
    const tree256 = "7e".repeat(32);
    const sha256 = parseIndex(indexFile(2, [{ path: "a" }], [treeExtension(tree256)], 32), 32);
    expect(sha256?.rootTree).toBe(tree256);
  });

  it("marks an unknown extension unsure, and gives no root tree for a bad cache tree", () => {
    expect(parseIndex(indexFile(2, [], [extension("link", Buffer.alloc(4))]))?.unsure).toBe(true);
    expect(parseIndex(indexFile(2, [], [treeExtension(id("7e"), "-1")]))?.rootTree).toBeNull();
    expect(parseIndex(indexFile(2, [], [treeExtension(id("7e"), "1", "sub")]))?.rootTree).toBeNull();
  });

  it("refuses an unknown version, a short entry, flags of version 3 in version 2, a path with no end and a bad prefix", () => {
    const at = (version: number): Buffer => {
      const data = indexFile(2, [{ path: "a" }]);
      data.writeUInt32BE(version, 4);
      return data;
    };
    expect(parseIndex(at(1))).toBeNull();
    expect(parseIndex(at(5))).toBeNull();
    const short = indexFile(2, []);
    short.writeUInt32BE(1, 8);
    expect(parseIndex(short)).toBeNull();
    const v3 = indexFile(3, [{ path: "s", skipWorktree: true }]);
    v3.writeUInt32BE(2, 4);
    expect(parseIndex(v3)).toBeNull();
    for (const version of [2, 4]) {
      const head = indexFile(version, []);
      head.writeUInt32BE(1, 8);
      const open = Buffer.concat([head.subarray(0, 12), Buffer.alloc(62, 1), Buffer.from("abcdefgh"), Buffer.alloc(20, 0xff)]);
      expect([version, parseIndex(open)]).toEqual([version, null]);
    }
    const prefix = indexFile(4, [{ path: "a" }]);
    prefix[12 + 62] = 5;
    expect(parseIndex(prefix)).toBeNull();
  });
});

describe("the formats of a git folder", () => {
  it("reads the line of a .git file, and refuses other text", () => {
    const folder = join(ROOT, "trees", "a");
    expect(gitDirFromLink("gitdir: /x/y z\r\n", folder)).toBe("/x/y z");
    expect(gitDirFromLink("gitdir:../../repo/.git/worktrees/a\n", folder)).toBe(join(COMMON, "worktrees", "a"));
    for (const text of ["", "gitdir:\n", "gitdir: \n/x", "x gitdir: /x"]) expect([text, gitDirFromLink(text, folder)]).toEqual([text, undefined]);
  });

  it("gives the last value of a key of a section, with its comments and quotes", () => {
    const text = '[core] bare = no\n[remote "core"]\n bare = yes\n[CORE]\n\tBare = "true" # text\n[user]\n bare = 0\n';
    expect(configValue(text, "core", "bare")).toBe("true");
    expect(configValue("[core]bare=no", "core", "bare")).toBe("no");
    expect(configValue(text, "core", "other")).toBeUndefined();
    expect(["true", "YES", "on", "1", "false", "", "0", "off"].map(configFlag)).toEqual([true, true, true, true, false, false, false, false]);
  });
});

describe("cleanFromFiles", () => {
  const TREE = join(ROOT, "trees", "t");
  const GIT_DIR = join(COMMON, "worktrees", "t");
  const ROOT_TREE = id("7e");
  const HEAD = id("c1");
  const SECOND = 1_000_000_000n;

  /** A clean linked tree: two tracked files, a sparse entry, and ignored files by three rules. */
  const setup = (change: { entries?: EntrySpec[]; extensions?: Buffer[]; edit?: (files: FakeFiles) => void } = {}): { files: FakeFiles; repo: GitRepoFiles } => {
    const files = new FakeFiles();
    loose(files, HEAD, "commit", commitBody(ROOT_TREE, []));
    files.file(join(COMMON, "refs", "heads", "t"), HEAD);
    files.file(join(COMMON, "info", "exclude"), "secret\n");
    files.file(join(GIT_DIR, "HEAD"), "ref: refs/heads/t\n");
    files.file(join(TREE, ".git"), `gitdir: ${GIT_DIR}\n`);
    const times = { mtimeNs: SECOND + 123n, ctimeNs: SECOND + 456n };
    files.file(join(TREE, "a.txt"), "one", times);
    files.file(join(TREE, ".gitignore"), "node_modules\n", times);
    files.file(join(TREE, "sub", ".gitignore"), "*.tmp\n", times);
    files.file(join(TREE, "sub", "x.tmp"), "");
    files.file(join(TREE, "node_modules", "m", "index.js"), "");
    files.file(join(TREE, "secret"), "");
    const tracked = (path: string, size: number): EntrySpec => ({ path, size, mtimeS: 1, mtimeNs: 123, ctimeS: 1, ctimeNs: 456 });
    const entries = change.entries ?? [tracked("a.txt", 3), tracked(".gitignore", 13), tracked("sub/.gitignore", 6), { path: "sparse/file", skipWorktree: true }];
    files.file(join(GIT_DIR, "index"), indexFile(3, entries, change.extensions ?? [treeExtension(ROOT_TREE)]), { mtimeNs: 5n * SECOND });
    change.edit?.(files);
    return { files, repo: new GitRepoFiles(COMMON, files) };
  };

  it("tells a clean tree", () => {
    const { files, repo } = setup();
    expect(cleanFromFiles(TREE, repo, files)).toBe(true);
  });

  it("is sure of a change when the cache tree is another tree, or a tracked file is gone", () => {
    for (const [name, made] of Object.entries({
      tree: setup({ extensions: [treeExtension(id("7f"))] }),
      gone: setup({ edit: (files) => files.nodes.delete(join(TREE, "a.txt")) }),
    })) {
      expect([name, cleanFromFiles(TREE, made.repo, made.files)]).toEqual([name, false]);
    }
  });

  it("compares the execute bit when the access gives it", () => {
    const same = setup({ edit: (files) => { files.executables = new Set(); } });
    expect(cleanFromFiles(TREE, same.repo, same.files)).toBe(true);
    const changed = setup({ edit: (files) => { files.executables = new Set([join(TREE, "a.txt")]); } });
    expect(cleanFromFiles(TREE, changed.repo, changed.files)).toBeNull();
  });

  it("tells in its span why a read is not sure, with no path", async () => {
    const telemetry = captureTelemetry();
    const unregister = telemetry.register();
    try {
      const sure = setup();
      cleanFromFiles(TREE, sure.repo, sure.files);
      const unsure = setup({ edit: (files) => files.file(join(TREE, "sub", "new.txt"), "") });
      cleanFromFiles(TREE, unsure.repo, unsure.files);
      worktreesFromFiles(join(ROOT, "repo"), unsure.repo, unsure.files);
      expect((await telemetry.spans()).map((span) => [span.name, span.attributes])).toEqual([
        ["git.repo_files.clean", { [REPO_FILES_ATTRIBUTES.outcome]: "sure" }],
        ["git.repo_files.clean", { [REPO_FILES_ATTRIBUTES.outcome]: "unsure", [REPO_FILES_ATTRIBUTES.cause]: "untracked-file" }],
        ["git.repo_files.worktrees", { [REPO_FILES_ATTRIBUTES.outcome]: "unsure", [REPO_FILES_ATTRIBUTES.cause]: "head" }],
      ]);
    } finally {
      unregister();
      await telemetry.shutdown();
    }
  });

  it("is not sure in each case that git status must decide", () => {
    const plain = (path: string, extra: Partial<EntrySpec> = {}): EntrySpec => ({ path, size: 3, mtimeS: 1, mtimeNs: 123, ctimeS: 1, ctimeNs: 456, ...extra });
    /** The index of a case can have only `a.txt`, so the files with ignore rules must be ignored too. */
    const ignoreIgnoreFiles = (files: FakeFiles): void => {
      files.file(join(COMMON, "info", "exclude"), "secret\n.gitignore\n");
    };
    const cases: Record<string, Parameters<typeof setup>[0]> = {
      noGitFile: { edit: (files) => files.nodes.delete(join(TREE, ".git")) },
      notGitdir: { edit: (files) => files.file(join(TREE, ".git"), "something else") },
      noHead: { edit: (files) => files.nodes.delete(join(GIT_DIR, "HEAD")) },
      noCommit: { edit: (files) => files.file(join(COMMON, "refs", "heads", "t"), id("d9")) },
      noIndex: { edit: (files) => files.nodes.delete(join(GIT_DIR, "index")) },
      unsure: { extensions: [treeExtension(ROOT_TREE), extension("link", Buffer.alloc(4))] },
      noCacheTree: { extensions: [] },
      conflict: { entries: [plain("a.txt", { stage: 1 })] },
      intentToAdd: { entries: [plain("a.txt", { intentToAdd: true })] },
      link: { entries: [plain("a.txt", { mode: 0o120000 })] },
      size: { entries: [plain("a.txt", { size: 4 })] },
      seconds: { entries: [plain("a.txt", { mtimeS: 2 })] },
      ctimeSeconds: { entries: [plain("a.txt", { ctimeS: 2 })] },
      mtimeNs: { entries: [plain("a.txt", { mtimeNs: 124 })] },
      ctimeNs: { entries: [plain("a.txt", { ctimeNs: 457 })] },
      folder: { entries: [plain("sub", { size: 0 })] },
      racy: { edit: (files) => files.file(join(GIT_DIR, "index"), files.nodes.get(join(GIT_DIR, "index"))?.data ?? "", { mtimeNs: SECOND + 123n }) },
      badExclude: { edit: (files) => files.file(join(COMMON, "info", "exclude"), "[abc\n") },
      badIgnore: { edit: (files) => files.file(join(TREE, "sub", ".gitignore"), "[x\n") },
      unlistable: { edit: (files) => files.unlistable.add(join(TREE, "sub")) },
      nested: { edit: (files) => files.dir(join(TREE, "sub", "inner", ".git")) },
      replaced: { edit: (files) => files.file(join(COMMON, "refs", "replace", HEAD), id("c2")) },
      grafts: { edit: (files) => files.file(join(COMMON, "info", "grafts"), HEAD) },
      assumeUnchanged: { entries: [plain("a.txt", { assumeUnchanged: true })], edit: ignoreIgnoreFiles },
      byteRule: { edit: (files) => files.file(join(COMMON, "info", "exclude"), "secret\n?.txt\n").file(join(TREE, "é.txt"), "") },
      untracked: { edit: (files) => files.file(join(TREE, "sub", "new.txt"), "") },
    };
    for (const [name, change] of Object.entries(cases)) {
      const { files, repo } = setup(change);
      expect([name, cleanFromFiles(TREE, repo, files)]).toEqual([name, null]);
    }
  });

  it("compares only the seconds when the index holds no nanoseconds", () => {
    const entry: EntrySpec = { path: "a.txt", size: 3, mtimeS: 1, mtimeNs: 0, ctimeS: 1, ctimeNs: 0 };
    const { files, repo } = setup({ entries: [entry], edit: (f) => {
      f.nodes.delete(join(TREE, ".gitignore"));
      f.nodes.delete(join(TREE, "sub", ".gitignore"));
      f.nodes.delete(join(TREE, "sub", "x.tmp"));
      f.file(join(COMMON, "info", "exclude"), "secret\nnode_modules\n");
    } });
    expect(cleanFromFiles(TREE, repo, files)).toBe(true);
  });
});

describe("nodeGitFileAccess", () => {
  it("reads the disk, and gives null for each read that fails", () => {
    const base = mkdtempSync(join(tmpdir(), "client-git-access-"));
    try {
      mkdirSync(join(base, "dir"));
      writeFileSync(join(base, "file.txt"), "abcdef");
      const files = nodeGitFileAccess("linux");
      expect(files.entries(base)?.map((entry) => [entry.name, entry.kind]).sort()).toEqual([["dir", "dir"], ["file.txt", "file"]]);
      expect(files.readText(join(base, "file.txt"))).toBe("abcdef");
      expect(Buffer.from(files.readAt(join(base, "file.txt"), 2, 10) ?? []).toString()).toBe("cdef");
      expect(files.fileStat(join(base, "dir"))?.kind).toBe("dir");
      expect(files.fileStat(join(base, "file.txt"))).toMatchObject({ kind: "file", size: 6 });
      expect(nodeGitFileAccess("win32").fileStat(join(base, "file.txt"))?.kind).toBe("file");
      expect(nodeGitFileAccess().fileStat(join(base, "file.txt"))?.size).toBe(6);
      const missing = join(base, "missing");
      expect(files.entries(missing)).toBeNull();
      expect(files.readText(missing)).toBeNull();
      expect(files.readAt(missing, 0, 4)).toBeNull();
      expect(files.fileStat(missing)).toBeNull();
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
