// The record scopes: the policy with the parent rule, the lists of the record grants, and the state of a grant.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  homeOfScope,
  modelProblems,
  personSubject,
  RECORD_ID_MAX,
  RECORD_POLICY,
  recordAccess,
  recordGrantsOf,
  recordGrantState,
  recordGrantWaitsFor,
  recordLists,
  recordScope,
  workspaceAccess,
  workspaceLists,
  workspaceScope,
  workspaceSubject,
  WORKSPACE_POLICY,
  type RecordGrant,
  type RecordGrantModel,
  type RecordRef,
} from "./index.js";

const TIME = "2026-12-01T00:00:00Z";

/** A made-up model: the home "lab" with two owners, a member and a reader, and the workspace "shop" with a member and a reader. */
const BASE: RecordGrantModel = {
  people: [{ id: "ada", title: "Ada", identities: ["ada"] }, { id: "ben", title: "Ben", identities: ["ben"] }, { id: "cai", title: "Cai", identities: ["cai"] }, { id: "dov", title: "Dov", identities: ["dov"] }, { id: "eli", title: "Eli", identities: ["eli"] }],
  workspaces: [
    { id: "lab", title: "Lab", members: [{ person: "ada", role: "owner" }, { person: "ben", role: "owner" }, { person: "cai", role: "member" }, { person: "dov", role: "reader" }], budget: { share: 50 } },
    { id: "shop", title: "Shop", members: [{ person: "eli", role: "owner" }, { person: "cai", role: "reader" }], budget: { share: 50 } },
    { id: "far", title: "Far", members: [{ person: "dov", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "lab" },
};

const PARTS: RecordRef = { kind: "table", id: "parts" };
const OTHER: RecordRef = { kind: "table", id: "other" };

function grant(over: Partial<RecordGrant> = {}): RecordGrant {
  return {
    record: PARTS,
    home: "lab",
    grantee: "shop",
    access: ["read"],
    by: "ada",
    at: TIME,
    approvals: [{ person: "ada", at: TIME }, { person: "ben", at: TIME }],
    ...over,
  };
}

const withGrants = (...recordGrants: RecordGrant[]): RecordGrantModel => ({ ...BASE, recordGrants });
const reads = (model: RecordGrantModel, subject: ReturnType<typeof personSubject>, home = "lab", record = PARTS) =>
  recordAccess.can("read", recordScope(home, record), subject, recordLists(model));

describe("the scope of a record", () => {
  it("names the home, the kind and the id", () => {
    expect(recordScope("lab", PARTS)).toBe("record:lab:table:parts");
    expect(recordScope("lab", { kind: "file", id: "a/b:c" })).toBe("record:lab:file:a/b:c");
  });

  it("gives the home of a record scope and nothing for another scope", () => {
    expect(homeOfScope("record:lab:table:parts")).toBe("lab");
    expect(homeOfScope("record:lab:file:a/b:c")).toBe("lab");
    expect(homeOfScope("workspace:lab")).toBeUndefined();
    expect(homeOfScope("record:lab")).toBeUndefined();
    expect(homeOfScope("record:Bad Home:table:x")).toBeUndefined();
  });

  it("gives the parent rule to the policy and keeps the rest of the workspace policy", () => {
    expect(RECORD_POLICY.parent?.("record:lab:table:parts")).toBe(workspaceScope("lab"));
    expect(RECORD_POLICY.parent?.("workspace:lab")).toBeUndefined();
    expect(WORKSPACE_POLICY.parent).toBeUndefined();
    expect(RECORD_POLICY.rights).toBe(WORKSPACE_POLICY.rights);
    expect(Object.isFrozen(RECORD_POLICY)).toBe(true);
  });
});

describe("the state of a record grant", () => {
  it("is active when each owner of the home approved it", () => {
    expect(recordGrantState(BASE, grant())).toBe("active");
    expect(recordGrantWaitsFor(BASE, grant())).toEqual([]);
  });

  it("waits for each owner who did not approve, in the order of the model", () => {
    const one = grant({ approvals: [{ person: "ben", at: TIME }] });
    expect(recordGrantState(BASE, one)).toBe("waiting");
    expect(recordGrantWaitsFor(BASE, one)).toEqual(["ada"]);
    expect(recordGrantWaitsFor(BASE, grant({ approvals: undefined }))).toEqual(["ada", "ben"]);
  });

  it("waits when the home has no owner or is not in the model", () => {
    expect(recordGrantState(BASE, grant({ home: "nowhere" }))).toBe("waiting");
    expect(recordGrantsOf(BASE)).toEqual([]);
  });
});

describe("the lists of the record grants", () => {
  it("gives the lists of the workspaces and nothing more when there is no grant", () => {
    const lists = recordLists(BASE);
    expect([...lists.keys()]).toEqual([...workspaceLists(BASE).keys()]);
    expect(recordLists(BASE)).toBe(lists);
  });

  it("gives a shared record the entries of its home, then the entries of the grant", () => {
    const model = withGrants(grant());
    const list = recordLists(model).get(recordScope("lab", PARTS));
    expect(list?.access?.slice(0, -3)).toEqual(workspaceLists(model).get(workspaceScope("lab"))?.access);
    expect(list?.access?.slice(-3)).toEqual([
      { principal: "workspace:shop", rights: ["read"] },
      { principal: "user:eli", rights: ["read"] },
      { principal: "user:cai", rights: ["read"] },
    ]);
    expect(recordLists(model)).toBe(recordLists(model));
  });

  it("lets a member of the grantee read the record, cut to the role and to the access", () => {
    const model = withGrants(grant({ access: ["read", "write"] }));
    const write = (person: string) => recordAccess.can("write", recordScope("lab", PARTS), personSubject(person), recordLists(model));
    expect(reads(model, personSubject("eli"))).toBe(true);
    expect(write("eli")).toBe(true);
    // Cai reads the shop as a reader: the grant adds a read, never a write.
    expect(reads(model, personSubject("cai"))).toBe(true);
    const shopReads = withGrants(grant({ access: ["read"] }));
    expect(recordAccess.can("write", recordScope("lab", PARTS), personSubject("eli"), recordLists(shopReads))).toBe(false);
  });

  it("gives a member of the grantee with a custom role the rights of that role, cut to the access", () => {
    const shared = (rights: string[], workspaces?: string[]): RecordGrantModel => ({
      ...withGrants(grant({ access: ["read", "write"] })),
      memberRoles: [{ id: "base", title: "Base", rights }, { id: "extra", title: "Extra", rights: [], includes: ["base"], ...(workspaces ? { workspaces } : {}) }],
      workspaces: BASE.workspaces.map((space) => (space.id === "shop" ? { ...space, members: [{ person: "eli", role: "extra" }] } : space)),
    });
    const rightsOf = (model: RecordGrantModel): string[] => [...recordAccess.rightsOn(recordScope("lab", PARTS), personSubject("eli"), recordLists(model))].sort();
    expect(rightsOf(shared(["write"]))).toEqual(["write"]);
    // `admin` implies each right, but the grant gives only a read and a write
    expect(rightsOf(shared(["admin"]))).toEqual(["read", "write"]);
    expect(rightsOf(shared(["share"]))).toEqual([]);
    // The role applies in the lab, and not in the grantee
    expect(rightsOf(shared(["write"], ["lab"]))).toEqual([]);
  });

  it("opens no other record of the home, and no workspace scope", () => {
    const model = withGrants(grant());
    expect(reads(model, personSubject("eli"), "lab", OTHER)).toBe(false);
    expect(workspaceAccess.can("read", workspaceScope("lab"), personSubject("eli"), workspaceLists(model))).toBe(false);
  });

  it("keeps the rights of the people of the home", () => {
    const model = withGrants(grant());
    for (const person of ["ada", "ben", "cai", "dov"]) expect(reads(model, personSubject(person))).toBe(true);
    expect(recordAccess.can("write", recordScope("lab", PARTS), personSubject("cai"), recordLists(model))).toBe(true);
    expect(recordAccess.can("write", recordScope("lab", PARTS), personSubject("dov"), recordLists(model))).toBe(false);
  });

  it("gives an automation that runs as the grantee the access of the grant", () => {
    const model = withGrants(grant());
    expect(reads(model, workspaceSubject("shop"))).toBe(true);
    expect(recordAccess.can("write", recordScope("lab", PARTS), workspaceSubject("shop"), recordLists(model))).toBe(false);
    expect(reads(model, workspaceSubject("far"))).toBe(false);
  });

  it("gives no right while the grant waits, and none to an anonymous subject", () => {
    const model = withGrants(grant({ approvals: [{ person: "ada", at: TIME }] }));
    expect(recordLists(model).has(recordScope("lab", PARTS))).toBe(false);
    expect(reads(model, personSubject("eli"))).toBe(false);
    expect(reads(withGrants(grant()), personSubject(undefined))).toBe(false);
  });

  it("does not chain: a grant into the grantee gives no right on the shared record", () => {
    const model = withGrants(grant(), grant({ record: OTHER, home: "shop", grantee: "far", approvals: [{ person: "eli", at: TIME }] }));
    expect(reads(model, personSubject("dov"), "shop", OTHER)).toBe(true);
    expect(reads(model, personSubject("dov"), "lab", PARTS)).toBe(true); // Dov is a reader of the lab.
    expect(reads(model, workspaceSubject("far"), "lab", PARTS)).toBe(false);
  });

  it("skips a grant of an unknown workspace and a grant of a workspace to itself", () => {
    const model = withGrants(grant({ grantee: "nowhere" }), grant({ home: "nowhere" }), grant({ grantee: "lab" }));
    expect([...recordLists(model).keys()]).toEqual([...workspaceLists(model).keys()]);
  });

  it("drops an access that the model does not know, and ends the read when the grant goes", () => {
    const model = withGrants(grant({ access: ["read", "admin"] }));
    expect(recordLists(model).get(recordScope("lab", PARTS))?.access?.find((entry) => entry.principal === "workspace:shop")).toEqual({ principal: "workspace:shop", rights: ["read"] });
    expect(reads(model, personSubject("eli"))).toBe(true);
    expect(reads({ ...model, recordGrants: [] }, personSubject("eli"))).toBe(false);
  });

  it("reads a prototype key as no role", () => {
    const hostile: RecordGrantModel = {
      ...BASE,
      workspaces: [BASE.workspaces[0]!, { ...BASE.workspaces[1]!, members: [{ person: "eli", role: "toString" as never }] }, BASE.workspaces[2]!],
      recordGrants: [grant()],
    };
    expect(reads(hostile, personSubject("eli"))).toBe(false);
  });
});

describe("the record scopes by property", () => {
  const seedOf = { seed: 342, numRuns: 120 };
  const people = ["ada", "ben", "cai", "dov", "eli"];
  const accesses = fc.subarray(["read", "write"], { minLength: 1 });
  const grants = fc.array(
    fc.record({
      record: fc.record({ kind: fc.constantFrom("table", "workflow", "unit", "file" as const), id: fc.constantFrom("a", "b", "c:d", "e/f") }),
      home: fc.constantFrom("lab", "shop", "far"),
      grantee: fc.constantFrom("lab", "shop", "far"),
      access: accesses,
      by: fc.constantFrom(...people),
      at: fc.constant(TIME),
      approvals: fc.option(fc.subarray(people).map((list) => list.map((person) => ({ person, at: TIME }))), { nil: undefined }),
    }),
    { maxLength: 6 },
  ) as fc.Arbitrary<RecordGrant[]>;

  it("never takes a right from the home: each right of the list of a workspace stays on each record of it", () => {
    fc.assert(
      fc.property(grants, fc.constantFrom(...people), fc.constantFrom("read", "write"), (list, person, right) => {
        const model: RecordGrantModel = { ...BASE, recordGrants: list };
        for (const grantOne of list) {
          const home = workspaceAccess.can(right, workspaceScope(grantOne.home), personSubject(person), workspaceLists(model));
          const record = recordAccess.can(right, recordScope(grantOne.home, grantOne.record), personSubject(person), recordLists(model));
          if (home) expect(record).toBe(true);
        }
      }),
      seedOf,
    );
  });

  it("gives a person no right on a record beyond the home and the active grants of it", () => {
    fc.assert(
      fc.property(grants, fc.constantFrom(...people), fc.constantFrom("read", "write"), (list, person, right) => {
        const model: RecordGrantModel = { ...BASE, recordGrants: list };
        for (const grantOne of list) {
          const scope = recordScope(grantOne.home, grantOne.record);
          if (!recordAccess.can(right, scope, personSubject(person), recordLists(model))) continue;
          const viaHome = workspaceAccess.can(right, workspaceScope(grantOne.home), personSubject(person), workspaceLists(model));
          const viaGrant = list.some(
            (one) => one.home === grantOne.home && one.record.kind === grantOne.record.kind && one.record.id === grantOne.record.id && one.home !== one.grantee && recordGrantState(model, one) === "active" && one.access.includes(right),
          );
          expect(viaHome || viaGrant).toBe(true);
        }
      }),
      seedOf,
    );
  });

  it("gives the same lists for a model with no active grant as for the workspaces", () => {
    fc.assert(
      fc.property(grants, (list) => {
        const waiting = list.map((one) => ({ ...one, approvals: [] }));
        const model: RecordGrantModel = { ...BASE, recordGrants: waiting };
        expect([...recordLists(model).entries()]).toEqual([...workspaceLists(model).entries()]);
      }),
      seedOf,
    );
  });
});

describe("the problems of a record grant in modelProblems", () => {
  const good = { record: { kind: "table", id: "orders" }, home: BASE.workspaces[0]!.id, grantee: BASE.workspaces[1]!.id, access: ["read"], by: "ada", at: "2026-12-20T10:00:00Z" };
  const of = (...grants: unknown[]) => modelProblems({ ...BASE, labels: { rules: [], fallback: "far" }, recordGrants: grants } as unknown as RecordGrantModel);

  it("gives a line for each bad part", () => {
    expect(of(good)).toEqual([]);
    const cases: [object, string][] = [
      [{ record: { kind: "box", id: "x" } }, 'the kind "box" is not'],
      [{ record: { kind: "table", id: "a\nb" } }, "the id of a record is 1 to"],
      [{ record: { kind: "table", id: "x".repeat(RECORD_ID_MAX + 1) } }, "the id of a record is 1 to"],
      [{ home: "gone" }, '"gone" is not a workspace.'],
      [{ grantee: "gone" }, '"gone" is not a workspace.'],
      [{ grantee: good.home }, "the people of a workspace already read its records"],
      [{ access: [] }, "give at least one access"],
      [{ access: ["admin"] }, 'the access "admin" is not read or write.'],
      [{ access: ["read", "read"] }, "an access is there two times."],
      [{ at: "yesterday" }, 'give "at" as an ISO time in UTC.'],
    ];
    for (const [part, words] of cases) expect(of({ ...good, ...part })).toEqual([expect.stringContaining(words)]);
    expect(of(good, good)).toEqual([expect.stringContaining("the grant is there two times")]);
  });
});
