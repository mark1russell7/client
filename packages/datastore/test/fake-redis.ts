/**
 * A Redis server in memory for the tests of this machine. It knows the commands of the adapter, and it does each script of
 * the adapter in TypeScript, because no Lua is here. The same tests start on a real Redis and a real Valkey in CI, and
 * those servers do the scripts themselves.
 */

import { createHash } from "node:crypto";
import { ADD, READ, WRITE } from "../src/redis/scripts.js";
import type { RedisKind } from "../src/redis/index.js";
import { compareNames } from "../src/contract/order.js";

interface Entry {
  readonly kind: RedisKind;
  value: unknown;
  ends: number;
}

const sha1 = (text: string): string => createHash("sha1").update(text).digest("hex");

/** This function makes the test of a pattern of the server, with `*`, `?` and the backslash. */
function matcherOf(pattern: string): (text: string) => boolean {
  const source = pattern.replace(/\\(.)|([*?])|[.+^${}()|[\]]/gsu, (all, exact: string | undefined, wild: string | undefined) => (exact !== undefined ? exact.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&") : wild === "*" ? ".*" : wild === "?" ? "." : `\\${all}`));
  const expression = new RegExp(`^${source}$`, "su");
  return (text) => expression.test(text);
}

/** A server with its log of commands. */
export interface FakeRedis {
  readonly send: (words: readonly string[]) => Promise<unknown>;
  readonly subscribe: (pattern: string, listener: (channel: string, message: string) => void) => Promise<() => void>;
  /** The commands that the server got. */
  readonly log: (readonly string[])[];
}

/** This function makes an empty server. */
export function fakeRedis(clock: () => number): FakeRedis {
  const entries = new Map<string, Entry>();
  const listeners = new Set<(channel: string, message: string) => void>();
  const log: (readonly string[])[] = [];
  const tell = (key: string, event: string): void => {
    for (const listener of [...listeners]) listener(`__keyspace@0__:${key}`, event);
  };
  const find = (key: string): Entry | undefined => {
    const found = entries.get(key);
    if (found === undefined || found.ends > clock()) return found;
    entries.delete(key);
    tell(key, "expired");
    return undefined;
  };
  const typed = (key: string, kind: RedisKind): Entry | undefined => {
    const found = find(key);
    if (found !== undefined && found.kind !== kind) throw new Error("WRONGTYPE Operation against a key holding the wrong kind of value");
    return found;
  };
  /** This function gives the entry of a write, and makes it when it is not there. */
  const open = (key: string, kind: RedisKind, value: unknown): Entry => {
    const found = typed(key, kind) ?? { kind, value, ends: Number.POSITIVE_INFINITY };
    entries.set(key, found);
    return found;
  };
  const pairs = (words: readonly string[]): [string, string][] => words.flatMap((word, n) => (n % 2 === 0 ? [[word, words[n + 1]!] as [string, string]] : []));

  const writes: Record<string, (key: string, words: readonly string[]) => unknown> = {
    DEL: (key) => {
      if (find(key) === undefined) return 0;
      entries.delete(key);
      tell(key, "del");
      return 1;
    },
    SET: (key, [text]) => {
      entries.set(key, { kind: "string", value: text, ends: Number.POSITIVE_INFINITY });
      tell(key, "set");
    },
    HSET: (key, words) => {
      const map = open(key, "hash", new Map<string, string>()).value as Map<string, string>;
      for (const [name, text] of pairs(words)) map.set(name, text);
      tell(key, "hset");
    },
    RPUSH: (key, words) => {
      (open(key, "list", []).value as string[]).push(...words);
      tell(key, "rpush");
    },
    SADD: (key, words) => {
      const set = open(key, "set", new Set<string>()).value as Set<string>;
      for (const word of words) set.add(word);
      tell(key, "sadd");
    },
    ZADD: (key, words) => {
      const map = open(key, "zset", new Map<string, number>()).value as Map<string, number>;
      for (const [score, member] of pairs(words)) map.set(member, Number(score));
      tell(key, "zadd");
    },
    XADD: (key, [id, ...words]) => {
      (open(key, "stream", []).value as unknown[]).push([id, words]);
      tell(key, "xadd");
    },
    PEXPIRE: (key, [ms]) => {
      entries.get(key)!.ends = clock() + Number(ms);
      tell(key, "expire");
    },
    PERSIST: (key) => {
      entries.get(key)!.ends = Number.POSITIVE_INFINITY;
      tell(key, "persist");
    },
  };

  /** This function gives the reply of the read command of a kind. A hash and a set have no order, so the reply turns it. */
  const reply = (kind: RedisKind, value: unknown): unknown => {
    if (kind === "hash") return [...(value as Map<string, string>)].reverse().flat();
    if (kind === "set") return [...(value as Set<string>)].reverse();
    if (kind === "zset") return [...(value as Map<string, number>)].sort((a, b) => a[1] - b[1] || compareNames(a[0], b[0])).flatMap(([member, score]) => [member, String(score)]);
    return value;
  };
  const current = (key: string, kind: RedisKind): readonly [value: unknown, version: string] => {
    const found = typed(key, kind);
    if (found === undefined) return [undefined, "-"];
    const value = reply(kind, found.value);
    if (kind === "string") return [value, sha1(value as string)];
    const parts = kind === "hash" ? pairs(value as string[]).map((pair) => JSON.stringify(pair)).sort() : kind === "set" ? [...(value as string[])].sort() : value;
    return [value, sha1(JSON.stringify(parts))];
  };

  const scripts: Record<string, (key: string, words: readonly string[]) => unknown> = {
    [READ]: (key, [kind]) => {
      const [value, version] = current(key, kind as RedisKind);
      return value === undefined ? null : [version, value];
    },
    [WRITE]: (key, [kind, expected, ms, ...rest]) => {
      const [, version] = current(key, kind as RedisKind);
      if (expected !== "" && expected !== version) return -1;
      if (rest.length === 0) return writes["DEL"]!(key, []);
      if (kind !== "string") writes["DEL"]!(key, []);
      for (let at = 0; at < rest.length; ) {
        const count = Number(rest[at]);
        const write = writeOf.get(rest[at + 1]!);
        if (typeof write !== "function") throw new Error(`ERR unknown command '${rest[at + 1]}'`);
        write(key, rest.slice(at + 2, at + 1 + count));
        at += count + 1;
      }
      if (ms !== "") writes["PEXPIRE"]!(key, [ms!]);
      return 1;
    },
    [ADD]: (key, [, by, ms]) => {
      const text = typed(key, "string")?.value as string | undefined;
      if (text !== undefined && !/^-?\d+\.?\d*[eE]?[+-]?\d*$/.test(text)) return null;
      const sum = String(Number(text ?? 0) + Number(by));
      const { ends } = find(key) ?? { ends: Number.POSITIVE_INFINITY };
      entries.set(key, { kind: "string", value: sum, ends });
      tell(key, "incrbyfloat");
      if (ms === "") writes["PERSIST"]!(key, []);
      else writes["PEXPIRE"]!(key, [ms!]);
      return sum;
    },
  };

  /** This function does a script of a person. No Lua is here, so it knows two forms: a list of the values, and one command of a key. */
  const scriptOfPerson = (text: string, values: readonly string[], isRead: boolean): unknown => {
    if (text === "return {ARGV[1], ARGV[2]}") return values;
    const [, name, key, more] = /^return redis\.call\('(\w+)', '([^']+)'(, ARGV\[1\])?\)$/.exec(text) ?? [];
    if (key === undefined) throw new Error("ERR Error compiling script (new function): user_script:1: syntax error");
    if (name === "EXISTS") return find(key) === undefined ? 0 : 1;
    if (isRead) throw new Error("ERR Write commands are not allowed from read-only scripts. script: 0, on @user_script:1.");
    const write = writeOf.get(name!);
    if (typeof write !== "function") throw new Error("ERR Unknown Redis command called from script");
    return write(key, more === undefined ? [] : values) ?? (name === "SET" ? "OK" : 1);
  };

  // The names of the commands can come from a socket, so a map has them: it has no name of its own.
  const [writeOf, scriptOf] = [new Map(Object.entries(writes)), new Map(Object.entries(scripts))];

  return {
    log,
    send: async (words) => {
      log.push(words);
      const [name, ...rest] = words as [string, ...string[]];
      if (rest[1] === "0" && name.startsWith("EVAL")) return scriptOfPerson(rest[0]!, rest.slice(2), name === "EVAL_RO");
      if (name === "EVAL") {
        const [text, , key, ...own] = rest as [string, string, string, ...string[]];
        const script = scriptOf.get(text);
        if (typeof script !== "function") throw new Error("ERR unknown script");
        return script(key, own);
      }
      if (name === "EXISTS") return find(rest[0]!) === undefined ? 0 : 1;
      if (name === "SCAN") {
        const [cursor, , pattern, , count, , kind] = rest as [string, string, string, string, string, string, string];
        const isMatch = matcherOf(pattern);
        // A real server looks at some places of its table in each step. A key can come two times, and a step can be empty.
        const keys = [...entries.keys()].reverse();
        const step = Math.min(Number(count), 2);
        const start = Number(cursor);
        const found = keys.slice(Math.max(0, start - 1), start + step).filter((key) => isMatch(key) && find(key)?.kind === kind);
        return [start + step >= keys.length ? "0" : String(start + step), found];
      }
      const write = writeOf.get(name);
      if (typeof write !== "function") throw new Error(`ERR unknown command '${name}'`);
      return write(rest[0]!, rest.slice(1)) ?? "OK";
    },
    subscribe: async (pattern, listener) => {
      const isMatch = matcherOf(pattern);
      const own = (channel: string, message: string): void => {
        if (isMatch(channel)) setImmediate(() => listener(channel, message));
      };
      listeners.add(own);
      return () => void listeners.delete(own);
    },
  };
}
