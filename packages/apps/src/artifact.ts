/**
 * The reader of `artifact.json`: a folder of a site as an app of `app/1`, as a plain function.
 *
 * The settings file of a folder is already a small manifest: a title, an owner, its collections and their rules.
 *
 * 1. The folder gives the name of the app. The fields `title`, `owner` and `version` give the rest of the identity.
 * 2. Each collection gives a stored table, with one operation that reads it and one that writes it.
 * 3. The rules of the database give the roles and the grants. A rule with an unknown part opens nothing.
 * 4. The kind of the folder gives the power `pages`, and the capability `comments` gives the power `comments`. The file
 *    does not tell which collections have a power, so each shape gets it.
 *
 * The check of `app/1` accepts each manifest that the reader gives. A value that the file does not give has a stand-in.
 * The gaps name each stand-in, and each field that `app/1` has no place for.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { pointerText } from "@mark1russell7/optional/schema";
import { APP_NAME_PATTERN, NAME_PATTERN, VERSION_PATTERN } from "./schema.js";
import { APP_FORMAT, type AppAccess, type AppGrant, type AppManifest, type AppPath, type AppShape, type PowerName } from "./types.js";

/**
 * The code of a gap.
 *
 * - `no-place`: `app/1` has no place for the field, so the manifest does not hold it.
 * - `missing`: the file does not give a value that the manifest needs.
 * - `bad-value`: the value of the field, or the name of the folder, has a form that the reader cannot use.
 */
export type ArtifactGapCode = "no-place" | "missing" | "bad-value";

/** One gap: a field of `artifact.json` that the reader did not map. */
export interface ArtifactGap {
  /** The code of the gap. */
  readonly code: ArtifactGapCode;
  /** The path of the field in `artifact.json`. An empty path is the whole file, or the name of the folder. */
  readonly path: AppPath;
  /** The JSON Pointer (RFC 6901) of the field in `artifact.json`. */
  readonly pointer: string;
  /** The JSON Pointer of the part of the manifest that has a stand-in or no value. A field with no place has no target. */
  readonly target?: string;
  /** The gap, in words. */
  readonly message: string;
}

/** The result of the reader: the manifest, and the gaps. */
export interface ArtifactApp {
  /** The manifest of `app/1`. `checkApp` accepts it. */
  readonly manifest: AppManifest;
  /** The gaps, in the order of the reader. */
  readonly gaps: readonly ArtifactGap[];
}

/** The kinds of a folder. The value tells if the folder has a page. */
const KIND_HAS_PAGE: ReadonlyMap<unknown, boolean> = new Map([["tracker", true], ["page", true], ["study", true], ["canvas", true], ["tables", false]]);

/** The levels of a rule, from the lowest to the highest. A level can do all that a lower level can do. */
const LEVELS = ["view", "admin", "owner"] as const;
type Level = (typeof LEVELS)[number];

/** The fields that the reader maps. Each other field is a gap. */
const MAPPED: ReadonlySet<string> = new Set(["title", "owner", "version", "collections", "capabilities", "kind"]);

const APP_NAME = new RegExp(APP_NAME_PATTERN);
const NAME = new RegExp(NAME_PATTERN);
const VERSION = new RegExp(VERSION_PATTERN);

/** The longest text that the schema of `app/1` accepts in the identity. */
const TEXT_MAX = 2000;

/** This function tells if a value is a text that the identity of a manifest can hold. */
const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= TEXT_MAX;

/** This function adds one gap to the list of the reader. */
type AddGap = (code: ArtifactGapCode, path: AppPath, message: string, target?: AppPath) => void;

/** The levels that read and write one collection. An absent level opens nothing. */
interface Rule {
  readonly read?: Level | undefined;
  readonly write?: Level | undefined;
}

/**
 * This function reads the `artifact.json` of a folder as a manifest of `app/1`, with the list of its gaps.
 * It accepts each value and never throws.
 *
 * @param artifactJson - The parsed value of `artifact.json`.
 * @param folder - The name of the folder. It is the name of the app.
 */
export function appOfArtifact(artifactJson: unknown, folder: string): ArtifactApp {
  const gaps: ArtifactGap[] = [];
  const add: AddGap = (code, path, message, target) => {
    gaps.push({ code, path, pointer: pointerText(path), ...(target === undefined ? {} : { target: pointerText(target) }), message });
  };

  const named = APP_NAME.test(folder);
  if (!named) add("bad-value", [], 'The name of the folder is not a name of an app, so "unnamed" stands in.', ["identity", "name"]);
  const name = named ? folder : "unnamed";
  const title = isText(folder) ? folder : name;

  if (!isRecord(artifactJson)) {
    add("bad-value", [], "The file is not a JSON object, so each part of the manifest has a stand-in.", []);
    return { manifest: manifestOf({ name, title, owner: "unknown", version: "0.0.0" }, [PAGE], NO_ACCESS, []), gaps };
  }

  /** This function gives a text of the identity, or its stand-in with a gap. */
  const identity = (key: string, standIn: string, good: (value: string) => boolean = () => true): string => {
    const value = artifactJson[key];
    if (isText(value) && good(value)) return value;
    const why = value === undefined ? `The file has no "${key}"` : `The value of "${key}" has a bad form`;
    add(value === undefined ? "missing" : "bad-value", [key], `${why}, so "${standIn}" stands in.`, ["identity", key]);
    return standIn;
  };
  const who = { name, title: identity("title", title), owner: identity("owner", "unknown"), version: identity("version", "0.0.0", (value) => VERSION.test(value)) };

  const collections = collectionsOf(artifactJson["collections"], add);
  const shapes = collections.length === 0 ? [PAGE] : collections.map((collection): AppShape => ({ name: collection, kind: "table", version: 1, stored: true }));
  const powers: PowerName[] = [];
  const access = capabilitiesOf(artifactJson["capabilities"], collections, powers, add);

  const kind = artifactJson["kind"];
  const hasPage = KIND_HAS_PAGE.get(kind);
  if (hasPage === true) powers.unshift("pages");
  if (hasPage !== undefined) add("no-place", ["kind"], 'The kind tells only if the app needs the power "pages". The manifest has no place for the kind.');
  else if (kind === undefined) add("missing", ["kind"], 'The file has no "kind", so the app does not get the power "pages".', ["needs", "powers"]);
  else add("bad-value", ["kind"], 'The kind is unknown, so the app does not get the power "pages".', ["needs", "powers"]);

  for (const key of Object.keys(artifactJson)) if (!MAPPED.has(key)) add("no-place", [key], `The manifest has no place for the field "${key}".`);

  return { manifest: manifestOf(who, shapes, access, powers), gaps };
}

/** The shape of an app with no collection: a manifest needs one shape at least. */
const PAGE: AppShape = { name: "page", kind: "document", version: 1 };

/** The access of an app with no rule: a manifest needs one role at least, and the role can call nothing. */
const NO_ACCESS: AppAccess = { roles: [{ name: "owner" }], grants: [] };

/** This function gives the name of the operation that reads or writes a collection. */
const operationOf = (collection: string, act: "read" | "write"): string => `${collection}.${act}`;

/** This function makes the manifest. It keeps each record, has no upgrade step, and the remove makes an archive. */
function manifestOf(identity: AppManifest["identity"], shapes: readonly AppShape[], access: AppAccess, powers: readonly PowerName[]): AppManifest {
  return {
    format: APP_FORMAT,
    identity,
    shapes,
    operations: shapes
      .filter((shape) => shape.stored === true)
      .flatMap(({ name }) => [
        { name: operationOf(name, "read"), output: name, reads: [name] },
        { name: operationOf(name, "write"), input: name, writes: [name] },
      ]),
    access,
    needs: { powers: Object.fromEntries(powers.map((power) => [power, shapes.map((shape) => shape.name)])), apps: [] },
    history: { keepDays: null },
    lifecycle: { upgrades: [], remove: "archive" },
  };
}

/** This function gives the names of the collections that can be names of shapes. Each other item is a gap. */
function collectionsOf(value: unknown, add: AddGap): readonly string[] {
  const names = new Set<string>();
  if (Array.isArray(value)) {
    value.forEach((item: unknown, index) => {
      if (typeof item !== "string" || !NAME.test(item)) add("bad-value", ["collections", index], "The item is not a name of a shape, so the manifest does not have the collection.", ["shapes"]);
      else if (names.has(item)) add("bad-value", ["collections", index], `The collection "${item}" comes two times.`, ["shapes"]);
      else names.add(item);
    });
  }
  if (names.size > 0) add("missing", ["collections"], "The file does not give the fields of the collections, so the shapes have no fields.", ["shapes"]);
  else if (value === undefined || Array.isArray(value)) add("missing", ["collections"], 'The file gives no collection that the manifest can hold, so the shape "page" stands in.', ["shapes"]);
  else add("bad-value", ["collections"], 'The value is not a list, so the shape "page" stands in.', ["shapes"]);
  return [...names];
}

/** This function reads the capabilities. It gives the access, and it adds the power of the comments to the powers. */
function capabilitiesOf(value: unknown, collections: readonly string[], powers: PowerName[], add: AddGap): AppAccess {
  const at = "capabilities";
  if (value !== undefined && !isRecord(value)) {
    add("bad-value", [at], "The value is not an object, so no role can call an operation.", ["access", "grants"]);
    return NO_ACCESS;
  }
  const capabilities = value ?? {};
  for (const [key, options] of Object.entries(capabilities)) {
    if (key === "db") continue;
    if (key !== "comments") {
      add("no-place", [at, key], `The manifest has no place for the capability "${key}".`);
      continue;
    }
    powers.push("comments");
    if (!isRecord(options) || Object.keys(options).length > 0) add("no-place", [at, key], "The manifest has no place for the options of the comments.");
  }

  const db = capabilities["db"];
  if (db !== undefined && !isRecord(db)) {
    add("bad-value", [at, "db"], "The value is not an object, so no role can call an operation.", ["access", "grants"]);
    return NO_ACCESS;
  }
  for (const key of Object.keys(db ?? {})) if (key !== "rules") add("no-place", [at, "db", key], `The manifest has no place for the field "${key}" of the database.`);
  const rules: unknown = db?.["rules"];
  if (!Array.isArray(rules) || rules.length === 0) {
    const missing = rules === undefined || Array.isArray(rules);
    add(missing ? "missing" : "bad-value", [at, "db", "rules"], "The file gives no list of rules, so no role can call an operation.", ["access", "grants"]);
    return NO_ACCESS;
  }
  return accessOf(rulesOf(rules, collections, add));
}

/**
 * This function gives the rule of each collection. The rule of a collection stands before the rule of the whole
 * database, whose path is empty. A rule that the reader cannot read in full closes each collection that it can name.
 */
function rulesOf(rules: readonly unknown[], collections: readonly string[], add: AddGap): ReadonlyMap<string, Rule> {
  const byPath = new Map<string, Rule>();
  const closed = new Set<string>();

  rules.forEach((rule, index) => {
    const at: AppPath = ["capabilities", "db", "rules", index];
    /** This function adds a gap of the rule, and closes the collections that the rule can name. */
    const close = (code: ArtifactGapCode, path: AppPath, message: string, names: readonly string[]): void => {
      add(code, path, message, ["access", "grants"]);
      for (const name of names) closed.add(name);
    };
    if (!isRecord(rule)) return close("bad-value", at, "The rule is not an object, so the rules open no collection.", collections);
    const path = rule["path"];
    if (typeof path !== "string") {
      return close(path === undefined ? "missing" : "bad-value", [...at, "path"], "The rule has no path, so the rules open no collection.", collections);
    }
    const first = path.split("/")[0]!;
    const scope = first === "" || first.includes("*") ? collections : collections.filter((name) => name === first);
    if (path !== "" && !collections.includes(path)) {
      return close("no-place", [...at, "path"], "The path is not a collection of the manifest, so the rules do not open the collection that it starts with.", scope);
    }
    if (byPath.has(path)) return close("bad-value", [...at, "path"], "Two rules have the same path, so the rules do not open it.", scope);

    const level = (act: "read" | "write"): Level | undefined => {
      const found = LEVELS.find((known) => known === rule[act]);
      if (found === undefined) add(rule[act] === undefined ? "missing" : "bad-value", [...at, act], `The rule has no known level for "${act}", so it lets no role ${act}.`, ["access", "grants"]);
      return found;
    };
    byPath.set(path, { read: level("read"), write: level("write") });
    for (const key of Object.keys(rule)) {
      if (!["path", "read", "write"].includes(key)) close("no-place", [...at, key], `The manifest has no place for the field "${key}" of a rule, so the rule opens nothing.`, scope);
    }
  });

  return new Map(collections.map((name) => [name, closed.has(name) ? {} : (byPath.get(name) ?? byPath.get("") ?? {})]));
}

/** This function gives the roles and the grants of the rules. Each role has the operations of its level and of each lower level. */
function accessOf(rules: ReadonlyMap<string, Rule>): AppAccess {
  const used = new Set([...rules.values()].flatMap((rule) => [rule.read, rule.write]));
  const levels = LEVELS.filter((level) => used.has(level));
  if (levels.length === 0) return NO_ACCESS;
  const permits = (role: Level, needed: Level | undefined): boolean => needed !== undefined && LEVELS.indexOf(role) >= LEVELS.indexOf(needed);
  const grants = levels.map((role): AppGrant => ({
    role,
    operations: [...rules].flatMap(([name, rule]) => [
      ...(permits(role, rule.read) ? [operationOf(name, "read")] : []),
      ...(permits(role, rule.write) ? [operationOf(name, "write")] : []),
    ]),
  }));
  return { roles: levels.map((name) => ({ name })), grants };
}
