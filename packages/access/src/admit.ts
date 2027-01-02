/**
 * The subject of a principal, and the rules of a collection from the access lists: the output
 * filter of a host (`accessAdmitItem`), the full rights of a partition (`accessAdmitsAll`), the key
 * of the rows of a caller (`accessRightsKey`) and the guard of the writes (`accessWriteGuard`).
 */
import type { AdmitItem, CollectionWriteGuard, Invocation, Principal } from "@procedures/client";
import type { Access, AccessLists, AccessSubject, Right } from "./access.js";

/** The options of `subjectOf`. */
export interface SubjectOfOptions {
  /** The `via` of a principal without a user (default `anonymous`). */
  readonly anonymousVia?: readonly string[] | undefined;
  /** The `via` of a service account: an agent without a user (default `agent-token` and the host token `token`). */
  readonly serviceVia?: readonly string[] | undefined;
}

/**
 * This function gives the subject of a principal of the request hook. The `via` of the principal
 * decides: a service account, anonymous, or a user with the id of the principal. The id never
 * decides, so a user with the id `agent` stays a user. The claims give `email`, `groups` and
 * `agent`. Without a principal (a refused request, or a call from this process), the subject is
 * anonymous.
 *
 * - A principal whose id is not a text with characters is anonymous. Thus it is not a signed-in user.
 * - An email that its provider did not verify gives no right: the claim `email_verified` is `false`.
 * - A group needs an id that is a text with characters or a finite number.
 */
export function subjectOf(principal: Principal | undefined, options: SubjectOfOptions = {}): AccessSubject {
  if (!principal) return {};
  if ((options.serviceVia ?? ["agent-token", "token"]).includes(principal.via)) return { agent: true };
  if ((options.anonymousVia ?? ["anonymous"]).includes(principal.via)) return {};
  if (!isName(principal.id)) return {};
  const claims = principal.claims ?? {};
  // Some providers send the boolean of a claim as a text
  const refused = claims["email_verified"] === false || claims["email_verified"] === "false";
  const email = typeof claims["email"] === "string" && claims["email"] && !refused ? claims["email"] : undefined;
  const groups = Array.isArray(claims["groups"])
    ? (claims["groups"] as unknown[])
        .filter((group): group is { id: unknown; role?: unknown } => typeof group === "object" && group !== null && "id" in group)
        .filter((group) => isName(group.id) || (typeof group.id === "number" && Number.isFinite(group.id)))
        .map((group) => ({ id: String(group.id), role: typeof group.role === "string" ? group.role : "member" }))
    : undefined;
  return {
    user: principal.id,
    ...(email ? { email } : {}),
    ...(groups ? { groups } : {}),
    ...(claims["agent"] === true ? { agent: true } : {}),
  };
}

/** This function tells whether a value is a text with a character that is not a space. */
function isName(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** The options that the rules of the reads share: give the same values to each rule of a collection. */
export interface AccessReadOptions {
  readonly access: Access;
  /** The access lists for an invocation, for example from a cache of the documents of the lists. */
  readonly lists: (invocation: Invocation) => AccessLists | Promise<AccessLists>;
  /** The subject of the principal of the call (default `subjectOf`). */
  readonly subjectOf?: ((principal: Principal | undefined) => AccessSubject) | undefined;
  /** The right that an item needs (default `read`). */
  readonly right?: Right | undefined;
  /**
   * The time in milliseconds that the rules of the reads keep the lists of one invocation (default 0).
   * With 0, each item asks for the lists again. A stream keeps one invocation for its full life.
   * Thus this time is also the longest delay of a change of the rights in an open stream.
   */
  readonly listsMaxAge?: number | undefined;
}

/** The options of `accessAdmitItem`. `TItem` is the type that the callbacks get for an item of the collection. */
export interface AccessAdmitOptions<TItem = unknown> extends AccessReadOptions {
  /** The scope of an item. An item without a scope is refused. */
  readonly scopeOf: (item: TItem) => string | undefined;
  /**
   * The document of an item for a `when` condition (default: the item itself). For the rows
   * `{ id, value }` of a collection (roadmap CLI-41), give `(row) => row.value`.
   */
  readonly docOf?: ((item: TItem) => unknown) | undefined;
}

/**
 * This function gives the output filter of a host (`admitItem`): it admits an item when the
 * subject has the right on the scope of the item. A conditional entry sees the document of the
 * item (`docOf`) as `doc`. The rule `admission.admit` of a collection has the same shape.
 */
export function accessAdmitItem<TItem = unknown>(options: AccessAdmitOptions<TItem>): AdmitItem {
  const rights = readerOf(options);
  const docOf = options.docOf ?? ((item: TItem): unknown => item);
  return async (value, invocation) => {
    const item = value as TItem;
    const scope = options.scopeOf(item);
    if (scope === undefined) return false;
    const reader = await rights(invocation);
    return reader.each(scope) || (reader.conditions(scope).length > 0 && reader.one(scope, docOf(item)));
  };
}

/** The rights of one caller on the items of a scope. The rules of the reads share it, so they cannot differ. */
interface ScopeReader {
  readonly subject: AccessSubject;
  /** True when the caller has the right on each item of the scope. */
  each(scope: string): boolean;
  /** The conditions that can give the caller the right on some items of the scope. */
  conditions(scope: string): readonly unknown[];
  /** True when the caller has the right on one item of the scope, with the conditions over its document. */
  one(scope: string, doc: unknown): boolean;
}

/** The subject of a call and its access lists. */
interface Caller {
  readonly subject: AccessSubject;
  readonly lists: AccessLists;
}

/** This function gives the subject and the lists of an invocation. The rules of the reads and of the writes share it. */
function callerOf(options: AccessReadOptions): (invocation: Invocation) => Promise<Caller> {
  const subjectFor = options.subjectOf ?? ((principal: Principal | undefined) => subjectOf(principal));
  return async (invocation) => {
    const subject = subjectFor(invocation.principal);
    return { subject, lists: await options.lists(invocation) };
  };
}

/** This function keeps the caller of an invocation for `maxAge` milliseconds. It does not keep a failure. */
function keptCaller(read: (invocation: Invocation) => Promise<Caller>, maxAge: number): (invocation: Invocation) => Promise<Caller> {
  const kept = new WeakMap<Invocation, { readonly at: number; readonly caller: Promise<Caller> }>();
  return (invocation) => {
    const now = performance.now();
    const last = kept.get(invocation);
    if (last !== undefined && now - last.at < maxAge) return last.caller;
    const caller = read(invocation);
    kept.set(invocation, { at: now, caller });
    caller.catch(() => {
      if (kept.get(invocation)?.caller === caller) kept.delete(invocation);
    });
    return caller;
  };
}

/** This function gives the reader of the scopes for an invocation. */
function readerOf(options: AccessReadOptions): (invocation: Invocation) => Promise<ScopeReader> {
  const { access } = options;
  const right = options.right ?? "read";
  const maxAge = options.listsMaxAge ?? 0;
  const caller = maxAge > 0 ? keptCaller(callerOf(options), maxAge) : callerOf(options);
  return async (invocation) => {
    const { subject, lists } = await caller(invocation);
    return {
      subject,
      each: (scope) => access.can(right, scope, subject, lists),
      conditions: (scope) => access.conditionsOn(right, scope, subject, lists),
      one: (scope, doc) => access.can(right, scope, subject, lists, { op: right, doc }),
    };
  };
}

/** The options of `accessAdmitsAll` and `accessRightsKey`. */
export interface AccessPartitionOptions extends AccessReadOptions {
  /**
   * The scopes of the items of a partition (undefined for a collection without partitions). Name
   * each scope that `scopeOf` can give for an item of the partition. Give undefined when the app
   * cannot name them all, or when the partition can have an item without a scope.
   */
  readonly scopesOf: (partition: string | undefined, invocation: Invocation) => readonly string[] | undefined | Promise<readonly string[] | undefined>;
}

/**
 * This function gives the rule `admission.admitsAll` of a collection: it is true when the caller has
 * the right on each scope of the partition with no condition. `accessAdmitItem` with the same
 * options then admits each item of the partition, so the change events pass with no filter.
 *
 * - A scope that only a `when` condition opens gives false.
 * - Scopes that the app cannot name (undefined), and no scope, give false.
 */
export function accessAdmitsAll(options: AccessPartitionOptions): (invocation: Invocation, partition: string | undefined) => Promise<boolean> {
  const rights = readerOf(options);
  return async (invocation, partition) => {
    const scopes = await options.scopesOf(partition, invocation);
    if (scopes === undefined || scopes.length === 0) return false;
    const reader = await rights(invocation);
    return scopes.every((scope) => reader.each(scope));
  };
}

/**
 * This function gives the rule `admission.rightsKey` of a collection: a text that changes when the
 * access lists admit other rows of the partition for the caller. It has the subject, and for each
 * scope of the partition its right: all items, the conditions of the items, or none. A change of the
 * rights of another caller keeps the key.
 *
 * - Scopes that the app cannot name (undefined) give an unknown key (undefined).
 * - The conditions must be JSON data. A change of the code of `evaluate` does not change the key.
 */
export function accessRightsKey(options: AccessPartitionOptions): (invocation: Invocation, partition: string | undefined) => Promise<string | undefined> {
  const rights = readerOf(options);
  return async (invocation, partition) => {
    const scopes = await options.scopesOf(partition, invocation);
    if (scopes === undefined) return undefined;
    const reader = await rights(invocation);
    const open = [...new Set(scopes)].sort().flatMap((scope): unknown[] => {
      if (reader.each(scope)) return [[scope, true]];
      const conditions = reader.conditions(scope);
      return conditions.length === 0 ? [] : [[scope, conditions]];
    });
    // A condition reads the subject, so a new group or email can change its rows
    const { user, email, groups } = reader.subject;
    return JSON.stringify([user ?? null, email ?? null, (groups ?? []).map((group) => group.id).sort(), open]);
  };
}

/**
 * The options of `accessWriteGuard`. `TDoc` is the type that `scopeOf` gets for a document of the collection.
 * The guard reads the lists at each write: `listsMaxAge` has no effect on it.
 */
export interface AccessWriteGuardOptions<TDoc = unknown> extends AccessReadOptions {
  /** The scope of a stored document. A write of a document without a scope is refused. */
  readonly scopeOf: (doc: TDoc) => string | undefined;
  /** The right that a write needs (default `write`). */
  readonly right?: Right | undefined;
}

/**
 * This function gives the guard of the writes of a collection (`admission.guard`, roadmap CLI-41).
 * It permits a write when the subject has the right on the scope of the stored document and on
 * the scope of the new document.
 *
 * - A `when` condition gets `op`, `doc` and `prev`. The `op` of a `set` and of a `patch` is
 *   `write`, and the `op` of a `delete` is `delete`.
 * - A write with no document, for example a delete of a missing id, is refused.
 * - A write that moves a document to another scope needs the right on the two scopes.
 */
export function accessWriteGuard<TDoc = unknown>(options: AccessWriteGuardOptions<TDoc>): CollectionWriteGuard {
  const right = options.right ?? "write";
  const caller = callerOf(options);
  return async (write, invocation) => {
    const scopes = new Set<string>();
    for (const doc of [write.prev, write.doc]) {
      if (doc === undefined) continue;
      const scope = options.scopeOf(doc as TDoc);
      if (scope === undefined) return false;
      scopes.add(scope);
    }
    if (scopes.size === 0) return false;
    const { subject, lists } = await caller(invocation);
    const context = { op: write.op === "delete" ? "delete" : "write", doc: write.doc, prev: write.prev };
    for (const scope of scopes) {
      if (!options.access.can(right, scope, subject, lists, context)) return false;
    }
    return true;
  };
}
