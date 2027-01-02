/**
 * The code parts of an `app/1` manifest: the components and the procedures of an app of its own, and the rights that they need.
 *
 * - `components` names catalog components. Each one has a module, an export of it and a JSON Schema of its props. `data` names
 *   the procedure that gives its data, and `on` names the procedure of each event.
 * - `procedures` names handlers. Each one has a module, an export of it and `calls`, the list of the procedures of the platform
 *   that the handler calls. The name of a procedure is the name of an operation, so the grants and the writes of the operation
 *   apply to it.
 * - `needs.rights` names the rights of the app. A call that no right permits is a problem (`code-needs`). A host gives its
 *   running handler the same rule: `refusalOfCall`.
 * - Only a folder app has code parts, because a person reviews its files. A saved app with a code part has a problem (`code-place`).
 *
 * The module has no I/O. It loads no module of an app: a host does that, and only for an app with no problem.
 */

import { isErr } from "@mark1russell7/optional";
import { schemaChecker } from "@mark1russell7/optional/schema";
import { DEFAULT_APP_RIGHTS, type AppRights } from "./families.js";
import { problemAt } from "./problem.js";
import type { AppCode, AppComponent, AppManifest, AppPath, AppProblem, AppSource } from "./types.js";

/** The facts of a host that the check of the code parts reads. */
export interface AppHostFacts {
  /**
   * The source of the manifest. The default is `folder`. Give `saved` for each manifest that no person reviewed: its code
   * parts have the problem `code-place`, and the check does not read the schema of a component.
   */
  readonly source?: AppSource | undefined;
  /**
   * The names of the procedures of the platform that the host opens to an app. The default is each procedure of the families.
   * The rights of these procedures are the rights that a manifest can name.
   */
  readonly open?: ReadonlySet<string> | undefined;
  /** The rules of the rights of the host, as `appRightsOf` gives them for its registry. The default is the list `APP_FAMILIES`. */
  readonly appRights?: AppRights | undefined;
}

/** The code parts of a manifest, and their problems. */
export interface AppCodeCheck {
  /** The code parts. A manifest with a problem of its code parts gives `NO_CODE`. */
  readonly code: AppCode;
  /** The problems, in the order of the manifest. */
  readonly problems: readonly AppProblem[];
}

/** The code parts of an app that has none. */
export const NO_CODE: AppCode = Object.freeze({ components: Object.freeze([]), procedures: Object.freeze([]), rights: Object.freeze([]) });

/**
 * This function gives the rights that a manifest can name on a host.
 *
 * It throws a `RangeError` for a name in `open` that no family has, as `rightsOfProcedures` does.
 */
export function rightsOfHost(facts: AppHostFacts = {}): readonly string[] {
  const { appRights = DEFAULT_APP_RIGHTS, open } = facts;
  return open === undefined ? appRights.names : appRights.rightsOfProcedures(open);
}

/** This function tells if the manifest gives `writes` to an operation. A handler of an operation with no `writes` gets only the rights that read. */
export function operationWrites(manifest: Pick<AppManifest, "operations">, operation: string): boolean {
  return (manifest.operations.find((one) => one.name === operation)?.writes ?? []).length > 0;
}

/** This function tells if a grant of the manifest names an operation. An operation with no grant is closed to each role. */
export function isGranted(manifest: Pick<AppManifest, "access">, operation: string): boolean {
  return manifest.access.grants.some(({ operations }) => operations.includes("*") || operations.includes(operation));
}

/** This function tells if a problem of the schema is a problem of a code part. The rights are not one: the needs have their own problems. */
export function isCodePath(path: AppPath): boolean {
  return path[0] === "components" || path[0] === "procedures";
}

/** The words that a person needs for a field with a pattern. */
const FORM_HINTS: Readonly<Record<string, string>> = {
  module: " A module is a .ts file in the folder of the app, outside db, for example parts/health.ts.",
  export: " An export is the name of a value of the module.",
};

/** This function gives more words for a problem of the form of a code part, or an empty text. A field of the props has no words. */
export function formHint(path: AppPath): string {
  const field = path.length === 3 ? String(path[2]) : "";
  return Object.hasOwn(FORM_HINTS, field) ? FORM_HINTS[field]! : "";
}

/** This function gives the problem of a saved app with a code part, also when the form of the part is bad. */
export function placeProblem(manifest: AppManifest): AppProblem {
  return problemAt("code-place", [manifest.components === undefined ? "procedures" : "components"], "A saved app has no code parts. Put the app in a folder, so that a person reviews its code.");
}

/** This function gives a problem for each item whose name an earlier item has. */
function doubles(list: "components" | "procedures", items: readonly { readonly name: string }[]): AppProblem[] {
  const seen = new Set<string>();
  return items.flatMap(({ name }, index) => {
    if (seen.has(name)) return [problemAt("code-name", [list, index, "name"], `An earlier item has the name "${name}".`)];
    seen.add(name);
    return [];
  });
}

/** This function gives the problem of the props of a component, or none when its schema is good and its props fit it. */
function propsProblems(component: AppComponent, index: number): AppProblem[] {
  const checker = schemaChecker(component.schema);
  if (isErr(checker)) {
    const first = checker.error[0]!;
    return [problemAt("code-props", ["components", index, "schema"], `The schema of the component "${component.name}" is not a JSON Schema. At "${first.pointer}": ${first.problem}.`)];
  }
  const fit = checker.value(component.props ?? {});
  if (!isErr(fit)) return [];
  const first = fit.error[0]!;
  return [problemAt("code-props", ["components", index, "props"], `The props of the component "${component.name}" do not fit its schema. At "${first.pointer}": it expects ${first.expected} and finds ${first.found}.`)];
}

/**
 * This function reads the code parts of a manifest and gives their problems. Give it a manifest with no problem of its form.
 * `checkApp` uses it, and a host uses it to get the code parts of an app with no problem.
 *
 * With a right that the host does not have, the check gives no `code-needs` problem. The problem of the right comes from
 * `checkApp`, and a call can depend on that right.
 *
 * @param manifest - The manifest.
 * @param facts - The source of the manifest, and the procedures that the host opens.
 */
export function readCode(manifest: AppManifest, facts: AppHostFacts = {}): AppCodeCheck {
  const { components = [], procedures = [] } = manifest;
  const rights = manifest.needs.rights ?? [];
  if (components.length + procedures.length === 0) return { code: rights.length === 0 ? NO_CODE : { ...NO_CODE, rights }, problems: [] };
  if (facts.source === "saved") return { code: NO_CODE, problems: [placeProblem(manifest)] };

  const operations = new Set(manifest.operations.map((operation) => operation.name));
  const own = new Set(procedures.map((procedure) => procedure.name));
  const link = (path: AppPath, name: string): AppProblem[] => (own.has(name) ? [] : [problemAt("code-link", path, `The app has no procedure "${name}" of its own.`)]);
  const { readRights, refusalOfCall } = facts.appRights ?? DEFAULT_APP_RIGHTS;
  const known = rightsOfHost(facts);
  const rightsAreKnown = rights.every((right) => known.includes(right));

  const callProblems = (path: AppPath, operation: string, call: string): AppProblem[] => {
    const refusal = refusalOfCall(rights, call, facts.open);
    if (refusal !== undefined) return [problemAt("code-needs", path, refusal)];
    // A host gives the handler of an operation with no `writes` only the rights that read
    if (operationWrites(manifest, operation) || refusalOfCall(readRights(rights), call, facts.open) === undefined) return [];
    return [problemAt("code-needs", path, `"${call}" writes, and the operation "${operation}" writes nothing. Give the operation "writes" in the manifest, or remove the call.`)];
  };

  const problems = [
    ...doubles("components", components),
    ...doubles("procedures", procedures),
    ...components.flatMap((component, c) => [
      ...propsProblems(component, c),
      ...(component.data === undefined ? [] : link(["components", c, "data"], component.data)),
      ...Object.entries(component.on ?? {}).flatMap(([event, name]) => link(["components", c, "on", event], name)),
    ]),
    ...procedures.flatMap((procedure, p) => [
      ...(operations.has(procedure.name) ? [] : [problemAt("code-name", ["procedures", p, "name"], `The manifest has no operation "${procedure.name}". Add it, so that a grant can name it.`)]),
      ...(rightsAreKnown ? procedure.calls.flatMap((call, index) => callProblems(["procedures", p, "calls", index], procedure.name, call)) : []),
    ]),
  ];
  return { code: problems.length === 0 && rightsAreKnown ? { components, procedures, rights } : NO_CODE, problems };
}
