/**
 * The rights of an app, as plain functions over a list of procedures. Each procedure of the list needs one right, and the
 * functions check a call against the rights.
 *
 * - A family holds the procedures of one subject, for example tables. A right has the form `<family>.<level>`, for
 *   example `tables.read`. Each procedure needs one right.
 * - This module names no procedure. Each procedure carries its right in the field `appRight` of its metadata, and
 *   `appFamiliesOf` reads the families from the procedures of a registry. Thus a new procedure changes only its own package.
 * - `createAppRights` gives the rules for one list of families.
 * - An app gets no right of its own. Its manifest names the rights that it needs, and each caller has rights. A call has
 *   only the rights that are in the two lists. No right gives another right: `tables.write` does not give `tables.read`.
 *
 * `@procedures/apps` has the list for a check with no registry, and the procedures `apps.families` and `apps.rightsOfCall`.
 *
 * The entry has no I/O, so a browser can use it.
 */

import { pathToKey, type AnyProcedure, type ProcedurePath } from "@procedures/client";

/** A procedure of the SDK and the right that a call of it needs. */
export interface AppProcedure {
  /** The name of the procedure, for example `datastore.rows`. */
  readonly name: string;
  /** The right that a call needs, for example `tables.read`. */
  readonly right: string;
}

/** A family of procedures of the SDK. */
export interface AppFamily {
  /** The name of the family. It is the first part of each right of the family. */
  readonly name: string;
  /** The title that a person sees. */
  readonly title: string;
  /** The procedures of the family. */
  readonly procedures: readonly AppProcedure[];
}

/** The part of the needs of a manifest that names rights. */
export interface AppRightsNeeds {
  /** The names of the rights, for example `tables.read`. */
  readonly rights?: readonly string[] | undefined;
}

/** The parts of a procedure that give its right: `metadata.appRight`, and the effects that the right must fit. */
export type AppRightSource = Pick<AnyProcedure, "path" | "metadata">;

/** The form of a right: the family, a dot and the level. */
const RIGHT: RegExp = /^([a-z][A-Za-z0-9]*)\.[a-z][A-Za-z0-9]*$/;

/** This function tells if a right only reads: its level is `read`. */
const readsOnly = (right: string): boolean => right.endsWith(".read");

/**
 * This function makes a family. `levels` gives the names of the procedures of each level of rights.
 *
 * @param name - The name of the family, for example `tables`.
 * @param title - The title that a person sees.
 * @param levels - The names of the procedures of each level, for example `{ read: ["datastore.rows"] }`.
 */
export function appFamily(name: string, title: string, levels: Readonly<Record<string, readonly string[]>>): AppFamily {
  const procedures = Object.entries(levels).flatMap(([level, names]) => names.map((procedure) => Object.freeze({ name: procedure, right: `${name}.${level}` })));
  return Object.freeze({ name, title, procedures: Object.freeze(procedures) });
}

/**
 * This function gives the right that a procedure carries, or undefined for a procedure that is not open to an app.
 *
 * It throws a `RangeError` for a right with a bad form, and for a right that only reads on a procedure that declares a
 * write. A call that writes nothing gets each read right, so such a right opens a write to it.
 */
export function carriedRight({ path, metadata }: AppRightSource): string | undefined {
  const right: unknown = metadata["appRight"];
  if (right === undefined) return undefined;
  const name = pathToKey(path);
  if (typeof right !== "string" || !RIGHT.test(right)) throw new RangeError(`The right of "${name}" is not a family and a level, for example "tables.read".`);
  if (readsOnly(right) && (metadata.effects?.writes ?? []).length > 0) throw new RangeError(`"${name}" declares a write, so it cannot carry the right "${right}". A right that only reads opens no write.`);
  return right;
}

/**
 * This function gives procedures that carry their rights. A package uses it for the list of its own procedures.
 *
 * It throws a `RangeError` for a procedure that the family does not name. Thus a new procedure cannot be without a decision.
 *
 * @param procedures - The procedures of the package.
 * @param family - The right of each of them, as `appFamily` makes it.
 */
export function carryRights(procedures: readonly AnyProcedure[], family: AppFamily): AnyProcedure[] {
  const rights = new Map(family.procedures.map(({ name, right }) => [name, right]));
  return procedures.map((procedure) => {
    const name = pathToKey(procedure.path);
    const right = rights.get(name);
    if (right === undefined) throw new RangeError(`The family "${family.name}" has no right for "${name}". Give the procedure a right.`);
    return { ...procedure, metadata: { ...procedure.metadata, appRight: right } };
  });
}

/**
 * This function gives the families of the procedures that carry a right, for example the procedures of a registry.
 * The right that a procedure carries replaces the right of the same name in `base`. A family that `base` does not have comes last.
 *
 * It throws the errors of `carriedRight`.
 *
 * @param procedures - The procedures of a host. A procedure with no right is not in the result.
 * @param base - The families that the result starts from. They give the titles. The default is none.
 */
export function appFamiliesOf(procedures: Iterable<AppRightSource>, base: readonly AppFamily[] = []): AppFamily[] {
  const carried = new Map<string, string>();
  for (const procedure of procedures) {
    const right = carriedRight(procedure);
    if (right !== undefined) carried.set(pathToKey(procedure.path), right);
  }
  const lists = new Map<string, AppProcedure[]>(base.map((family) => [family.name, []]));
  const put = (name: string, right: string): void => {
    const family = right.slice(0, right.indexOf("."));
    lists.set(family, [...(lists.get(family) ?? []), Object.freeze({ name, right })]);
  };
  // A name of `base` keeps its place, so the order of the list stays stable
  for (const { name, right } of base.flatMap((family) => family.procedures)) put(name, carried.get(name) ?? right);
  const known = new Set(base.flatMap((family) => family.procedures.map((procedure) => procedure.name)));
  for (const [name, right] of carried) if (!known.has(name)) put(name, right);
  const titles = new Map(base.map((family) => [family.name, family.title]));
  return [...lists].map(([name, list]) => Object.freeze({ name, title: titles.get(name) ?? name, procedures: Object.freeze(list) }));
}

/**
 * This function gives the rights of a call: the needs of the app that the caller also has. The result has the order of
 * the needs, and each right comes one time. An app with no `rights` in its needs gets no right.
 *
 * @param needs - The needs part of the manifest of the app.
 * @param callerRights - The names of the rights of the caller.
 */
export function rightsOfCall(needs: AppRightsNeeds, callerRights: readonly string[]): string[] {
  const caller = new Set(callerRights);
  return [...new Set(needs.rights ?? [])].filter((right) => caller.has(right));
}

/** The rules of the rights of an app, for one list of families. `createAppRights` makes them. */
export interface AppRights {
  /** The families. A procedure that is not in them is not open to an app. */
  readonly families: readonly AppFamily[];
  /** The names of the known rights, in the order of the families. */
  readonly names: readonly string[];
  /** This function gives the right that a call of a procedure needs, or undefined for a procedure outside the families. */
  readonly rightOfProcedure: (procedure: string) => string | undefined;
  /** This function gives the rights of a list that only read. A right that no family has does not pass. */
  readonly readRights: (rights: readonly string[]) => string[];
  /**
   * This function gives the rights that a list of procedures needs, in the order of the families. A host gives the names
   * of its procedures, and gets the rights that a manifest can name there.
   *
   * It throws a `RangeError` for a name that no family has. A wrong name in the list of a host is an error at its start.
   */
  readonly rightsOfProcedures: (procedures: Iterable<string>) => string[];
  /**
   * This function gives the reason why the rights of a call do not permit a procedure, or undefined when they permit it.
   * The check of a manifest and the scope of a running call use this one rule. `open` has the names of the procedures that
   * the host opens to an app, and its default is each procedure of the families.
   */
  readonly refusalOfCall: (rights: readonly string[], procedure: string, open?: ReadonlySet<string>) => string | undefined;
  /**
   * This function tells if the rights of a call permit a procedure. It refuses each procedure outside the families, also
   * with each right. `refusalOfCall` gives the reason of a refusal.
   */
  readonly permitsProcedure: (rights: readonly string[], procedure: string) => boolean;
  /** This function gives the names of the procedures that the rights of a call permit, in the order of the families. */
  readonly proceduresOfRights: (rights: readonly string[]) => string[];
  /**
   * This function gives the expose rule of a call of an app: true for each procedure that the rights permit. A host gives
   * the rule to its server for each caller, for example in the option `exposeTo` of `ProcedureServer`.
   *
   * The server applies the one rule to the call and to each nested call whose name is data. Thus `pages.draw` starts only
   * the read procedures that the app can also call directly.
   */
  readonly exposeOfRights: (rights: readonly string[]) => (path: ProcedurePath) => boolean;
}

/**
 * This function gives the rules for a list of families.
 *
 * It throws a `RangeError` for a procedure that is there two times, and for a right of a different family.
 *
 * ```ts
 * const appRights = createAppRights(appFamiliesOf(registry.getAll()));
 * exposeTo: (principal) => appRights.exposeOfRights(rightsOfCall(manifest.needs, rightsOf(principal)))
 * ```
 *
 * @param families - The families, for example the result of `appFamiliesOf`.
 */
export function createAppRights(families: readonly AppFamily[]): AppRights {
  const rightOf = new Map<string, string>();
  for (const family of families) {
    for (const { name, right } of family.procedures) {
      if (rightOf.has(name)) throw new RangeError(`The procedure "${name}" is in the families two times.`);
      if (RIGHT.exec(right)?.[1] !== family.name) throw new RangeError(`The right "${right}" of "${name}" is not a right of the family "${family.name}".`);
      rightOf.set(name, right);
    }
  }
  const names = Object.freeze([...new Set(rightOf.values())]);
  const reads = new Set(names.filter(readsOnly));

  const refusalOfCall: AppRights["refusalOfCall"] = (rights, procedure, open) => {
    const right = open === undefined || open.has(procedure) ? rightOf.get(procedure) : undefined;
    if (right === undefined) return `No right of an app gives "${procedure}".`;
    return rights.includes(right) ? undefined : `"${procedure}" needs the right "${right}", and the needs of the app do not have it.`;
  };
  const permitsProcedure: AppRights["permitsProcedure"] = (rights, procedure) => refusalOfCall(rights, procedure) === undefined;

  return Object.freeze({
    families: Object.freeze([...families]),
    names,
    rightOfProcedure: (procedure) => rightOf.get(procedure),
    readRights: (rights) => rights.filter((right) => reads.has(right)),
    rightsOfProcedures: (procedures) => {
      const needed = new Set<string>();
      for (const name of procedures) {
        const right = rightOf.get(name);
        if (right === undefined) throw new RangeError(`No right of an app gives "${name}", so a host cannot open it to an app.`);
        needed.add(right);
      }
      return names.filter((right) => needed.has(right));
    },
    refusalOfCall,
    permitsProcedure,
    proceduresOfRights: (rights) => [...rightOf.keys()].filter((name) => permitsProcedure(rights, name)),
    exposeOfRights: (rights) => (path) => permitsProcedure(rights, pathToKey(path)),
  } satisfies AppRights);
}
