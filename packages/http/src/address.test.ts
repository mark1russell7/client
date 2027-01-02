/** The ranges of the special addresses against a list by hand, and properties of the parser and of the ranges. */

import { readFileSync } from "node:fs";
import { BlockList } from "node:net";
import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { formatAddress, isPublicAddress, parseAddress, parseRange, rangeHas, specialClass } from "./address.js";

/**
 * The ranges that no public host has, by hand from the IANA registries of special-purpose addresses: the first address, the last
 * address, and the two neighbours with the class of each one. A neighbour without a class is a public address.
 */
const RANGES: ReadonlyArray<readonly [first: string, last: string, name: string, before: string | undefined, after: string | undefined]> = [
  ["0.0.0.0", "0.255.255.255", "this-network", undefined, "1.0.0.0"],
  ["10.0.0.0", "10.255.255.255", "private", "9.255.255.255", "11.0.0.0"],
  ["100.64.0.0", "100.127.255.255", "shared (CGNAT)", "100.63.255.255", "100.128.0.0"],
  ["127.0.0.0", "127.255.255.255", "loopback", "126.255.255.255", "128.0.0.0"],
  ["169.254.0.0", "169.254.255.255", "link-local", "169.253.255.255", "169.255.0.0"],
  ["172.16.0.0", "172.31.255.255", "private", "172.15.255.255", "172.32.0.0"],
  ["192.0.0.0", "192.0.0.255", "IETF protocol assignment", "191.255.255.255", "192.0.1.0"],
  ["192.0.2.0", "192.0.2.255", "documentation", "192.0.1.255", "192.0.3.0"],
  ["192.88.99.0", "192.88.99.255", "6to4 relay", "192.88.98.255", "192.88.100.0"],
  ["192.168.0.0", "192.168.255.255", "private", "192.167.255.255", "192.169.0.0"],
  ["198.18.0.0", "198.19.255.255", "benchmarking", "198.17.255.255", "198.20.0.0"],
  ["198.51.100.0", "198.51.100.255", "documentation", "198.51.99.255", "198.51.101.0"],
  ["203.0.113.0", "203.0.113.255", "documentation", "203.0.112.255", "203.0.114.0"],
  ["224.0.0.0", "239.255.255.255", "multicast", "223.255.255.255", undefined],
  ["240.0.0.0", "255.255.255.255", "reserved", undefined, undefined],
  ["2001::", "2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff", "IETF protocol assignment", "2000:ffff:ffff:ffff:ffff:ffff:ffff:ffff", "2001:200::"],
  ["2001:db8::", "2001:db8:ffff:ffff:ffff:ffff:ffff:ffff", "documentation", "2001:db7:ffff:ffff:ffff:ffff:ffff:ffff", "2001:db9::"],
  ["3fff::", "3fff:fff:ffff:ffff:ffff:ffff:ffff:ffff", "documentation", "3ffe:ffff:ffff:ffff:ffff:ffff:ffff:ffff", "3fff:1000::"],
  ["::", "::", "unspecified", undefined, undefined],
  ["::1", "::1", "loopback", undefined, undefined],
  ["fc00::", "fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff", "unique local (private)", undefined, undefined],
  ["fe80::", "febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff", "link-local", undefined, undefined],
  ["fec0::", "feff:ffff:ffff:ffff:ffff:ffff:ffff:ffff", "site-local", undefined, undefined],
  ["ff00::", "ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff", "multicast", undefined, undefined],
  // The addresses outside 2000::/3 that have no name
  ["::2", "::3", "reserved", undefined, undefined],
  ["4000::", "fbff:ffff:ffff:ffff:ffff:ffff:ffff:ffff", "reserved", "3fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff", undefined],
  ["fe00::", "fe7f:ffff:ffff:ffff:ffff:ffff:ffff:ffff", "reserved", undefined, undefined],
];

describe("the edges of the special ranges", () => {
  it.each(RANGES)("%s to %s is %s, and its public neighbours are public", (first, last, name, before, after) => {
    for (const address of [first, last]) {
      expect(specialClass(parseAddress(address)!), address).toBe(name);
      expect(isPublicAddress(address), address).toBe(false);
    }
    for (const address of [before, after]) if (address !== undefined) expect(specialClass(parseAddress(address)!), address).toBeUndefined();
  });

  it.each(RANGES.filter(([first]) => !first.includes(":")))("an IPv6 address that holds an address of %s to %s has its class", (first, last, name) => {
    for (const address of [first, last]) {
      const hex = [...parseAddress(address)!].map((byte) => byte.toString(16).padStart(2, "0"));
      const pair = `${hex[0]}${hex[1]}:${hex[2]}${hex[3]}`;
      expect(specialClass(parseAddress(`::ffff:${address}`)!)).toBe(`${name} (in IPv6)`);
      expect(specialClass(parseAddress(`64:ff9b::${address}`)!)).toBe(`${name} (in IPv6)`);
      expect(specialClass(parseAddress(`2002:${pair}::1`)!)).toBe(`${name} (in 6to4)`);
    }
  });
});

const bytes = (length: number) => fc.uint8Array({ minLength: length, maxLength: length });
/** An IPv6 address with many groups of zeros, because their short form has the most rules. */
const sparse = fc.array(fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 0xffff })), { minLength: 8, maxLength: 8 }).map((groups) => Uint8Array.from(groups.flatMap((group) => [group >> 8, group & 0xff])));
const address = fc.oneof(bytes(4), bytes(16), sparse);

describe("the properties of the addresses", () => {
  it("reads the bytes of each address back from its text, and the URL parser has the same text", () => {
    fc.assert(
      fc.property(address, (value) => {
        const text = formatAddress(value);
        expect([...parseAddress(text)!]).toEqual([...value]);
        const hostname = new URL(value.length === 4 ? `http://${text}/` : `http://[${text}]/`).hostname;
        expect(hostname).toBe(value.length === 4 ? text : `[${text}]`);
      }),
    );
  });

  it("has an address in a range when the block list of Node.js has it", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(4, 16).chain((length) => fc.tuple(bytes(length), fc.integer({ min: 0, max: length * 8 }), fc.integer({ min: 0, max: length * 8 - 1 }))),
        ([base, prefix, flipped]) => {
          const family = base.length === 4 ? "ipv4" : "ipv6";
          const list = new BlockList();
          list.addSubnet(formatAddress(base), prefix, family);
          // One bit that is not the same: the address is in the range only when the bit is after the prefix
          const other = Uint8Array.from(base);
          other[flipped >> 3]! ^= 0x80 >> (flipped & 7);
          const range = parseRange(`${formatAddress(base)}/${prefix}`)!;
          for (const candidate of [base, other]) expect(rangeHas(range, candidate)).toBe(list.check(formatAddress(candidate), family));
          expect(rangeHas(range, other)).toBe(flipped >= prefix);
          // The last bit of the prefix, and the first bit after it
          for (const bit of [prefix - 1, prefix].filter((at) => at >= 0 && at < base.length * 8)) {
            const edge = Uint8Array.from(base);
            edge[bit >> 3]! ^= 0x80 >> (bit & 7);
            expect(rangeHas(range, edge)).toBe(bit >= prefix);
          }
        },
      ),
    );
  });
});

describe("the entries of one file", () => {
  it.each(["address", "frame", "parsers"])("the entry ./%s loads no module of Node.js except node:net, and no other package", (entry) => {
    const exported = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, { import: string }> }).exports;
    expect(exported[`./${entry}`]?.import).toBe(`./dist/${entry}.js`);
    const open = [entry];
    const outside = new Set<string>();
    for (const file of open) {
      const source = readFileSync(new URL(`./${file}.ts`, import.meta.url), "utf8");
      for (const [, name] of source.matchAll(/^(?:import|export)\b[^;]*?from "([^"]+)";/gm)) {
        const own = /^\.\/(.+)\.js$/.exec(name!)?.[1];
        if (own === undefined) outside.add(name!);
        else if (!open.includes(own)) open.push(own);
      }
    }
    expect([...outside].filter((name) => name !== "node:net")).toEqual([]);
  });
});
