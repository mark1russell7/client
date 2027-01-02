/**
 * The checks of the `app/1` manifest, as plain functions. Each problem has the path of its field.
 *
 * 1. The JSON Schema of `app/1` checks the form of each field. A manifest with a schema problem gets no more checks.
 * 2. Each name is unique in its list, and each name resolves: a shape, an operation, a role or an app.
 * 3. Each power is a known power of the platform, and each shape of its line can have it. Thus a stream has no versions.
 *    Each right is a right of a procedure family.
 * 4. Each stored shape has an upgrade step to each of its versions.
 * 5. The dependencies of apps make no cycle.
 * 6. The code parts: `readCode` of `code.ts`. A problem of their form does not stop the checks 2 to 5.
 */

import { stronglyConnectedComponents } from "@mark1russell7/collections/graph";
import { isErr } from "@mark1russell7/optional";
import { schemaChecker, type SchemaChecker } from "@mark1russell7/optional/schema";
import { formHint, isCodePath, placeProblem, readCode, rightsOfHost, type AppHostFacts } from "./code.js";
import { WAITING_FAMILIES } from "./families.js";
import { POWER_NAMES, WAITING_POWERS, powerOf, powersOfShape } from "./powers.js";
import { problemAt as problem } from "./problem.js";
import { APP_SCHEMA } from "./schema.js";
import type { AppCheck, AppDescription, AppManifest, AppPath, AppProblem } from "./types.js";

/** The part of a manifest that the check of cycles reads: the name of the app and the names of its dependencies. */
export interface AppNode {
  /** The identity of the app. The check reads only its name. */
  readonly identity: { readonly name: string };
  /** The needs of the app. The check reads only the names of the apps. */
  readonly needs: { readonly apps: readonly { readonly name: string }[] };
}

/** The options of `checkApp`. */
export interface CheckAppOptions extends AppHostFacts {
  /**
   * The other apps that the platform knows. Each dependency must name one of them, and the check of cycles reads their
   * dependencies too. The check ignores an app with the name of the checked app.
   */
  readonly apps?: readonly AppNode[];
}

/** The checker of the schema. The first check reads the schema, and the next checks use the same checker. */
let checker: SchemaChecker<AppManifest> | undefined;

function schemaCheckerOfApps(): SchemaChecker<AppManifest> {
  if (checker !== undefined) return checker;
  const made = schemaChecker<AppManifest>(APP_SCHEMA);
  if (isErr(made)) throw new Error(`The schema of app/1 has problems: ${made.error.map((problem) => `${problem.pointer} ${problem.problem}`).join("; ")}`);
  checker = made.value;
  return checker;
}

/** This function adds a `duplicate` problem for each item of a list whose name comes before in the list. */
function uniqueNames(problems: AppProblem[], names: readonly string[], pathOf: (index: number) => AppPath, what: string): void {
  const seen = new Set<string>();
  names.forEach((name, index) => {
    if (seen.has(name)) problems.push(problem("duplicate", pathOf(index), `The ${what} "${name}" comes two times.`));
    seen.add(name);
  });
}

/**
 * This function checks a manifest of `app/1`. It gives the problems in the order of the checks: the schema, the names,
 * the fields, the operations, the access, the needs, the upgrades, the cycles and the code parts.
 *
 * The check runs each pattern of the schema of a component on its props, and a bad pattern can use much time. So give the
 * source `saved` for a manifest that no person reviewed.
 *
 * It throws a `RangeError` for a name in `open` that no procedure family has.
 *
 * @param value - The manifest, as a value of JSON.
 * @param options - The other apps that the platform knows, the source of the manifest and the procedures that the host opens.
 */
export function checkApp(value: unknown, options: CheckAppOptions = {}): AppCheck {
  const checked = schemaCheckerOfApps()(value);
  const form = isErr(checked)
    ? checked.error.map(({ path, keyword, expected, found }) =>
        problem(isCodePath(path) ? "code-form" : "schema", path, `The schema refuses the field (${keyword}): it expects ${expected} and finds ${found}.${isCodePath(path) ? formHint(path) : ""}`),
      )
    : [];
  if (form.some((one) => one.code === "schema")) return { ok: false, problems: form };
  // Each problem of the form is in a code part. The other parts have the form of a manifest, so their checks can run.
  const manifest = value as AppManifest;
  const problems: AppProblem[] = [];
  const shapes = new Map(manifest.shapes.map((shape) => [shape.name, shape]));
  const operations = new Set(manifest.operations.map((operation) => operation.name));
  const roles = new Set(manifest.access.roles.map((role) => role.name));

  const shapeName = (name: string | undefined, path: AppPath): void => {
    if (name !== undefined && !shapes.has(name)) problems.push(problem("unknown-shape", path, `No shape has the name "${name}".`));
  };
  const operationName = (name: string | undefined, path: AppPath): void => {
    if (name !== undefined && !operations.has(name)) problems.push(problem("unknown-operation", path, `No operation has the name "${name}".`));
  };

  // 2. Unique names.
  uniqueNames(problems, manifest.shapes.map((shape) => shape.name), (index) => ["shapes", index, "name"], "shape");
  uniqueNames(problems, manifest.operations.map((operation) => operation.name), (index) => ["operations", index, "name"], "operation");
  uniqueNames(problems, manifest.access.roles.map((role) => role.name), (index) => ["access", "roles", index, "name"], "role");
  uniqueNames(problems, manifest.needs.rights ?? [], (index) => ["needs", "rights", index], "right");
  uniqueNames(problems, manifest.needs.apps.map((app) => app.name), (index) => ["needs", "apps", index, "name"], "app");

  // 2. The fields of each shape.
  manifest.shapes.forEach((shape, s) => {
    const fields = shape.fields ?? [];
    uniqueNames(problems, fields.map((field) => field.name), (index) => ["shapes", s, "fields", index, "name"], "field");
    fields.forEach((field, f) => {
      const at: AppPath = ["shapes", s, "fields", f];
      if (field.type === "link") {
        if (field.to === undefined) problems.push(problem("field-type", at, `The link field "${field.name}" has no "to".`));
        else shapeName(field.to, [...at, "to"]);
      } else if (field.to !== undefined) {
        problems.push(problem("field-type", [...at, "to"], `Only a link field has "to". The field "${field.name}" is a ${field.type}.`));
      }
      if (field.type === "choice") {
        if (field.cases === undefined) problems.push(problem("field-type", at, `The choice field "${field.name}" has no "cases".`));
      } else if (field.cases !== undefined) {
        problems.push(problem("field-type", [...at, "cases"], `Only a choice field has "cases". The field "${field.name}" is a ${field.type}.`));
      }
    });
  });

  // 2. The shapes of each operation.
  manifest.operations.forEach((operation, o) => {
    const at: AppPath = ["operations", o];
    shapeName(operation.input, [...at, "input"]);
    shapeName(operation.output, [...at, "output"]);
    (operation.reads ?? []).forEach((name, index) => shapeName(name, [...at, "reads", index]));
    (operation.writes ?? []).forEach((name, index) => shapeName(name, [...at, "writes", index]));
  });

  // 2. The roles and the operations of each grant.
  manifest.access.grants.forEach((grant, g) => {
    const at: AppPath = ["access", "grants", g];
    if (!roles.has(grant.role)) problems.push(problem("unknown-role", [...at, "role"], `No role has the name "${grant.role}".`));
    grant.operations.forEach((name, index) => {
      if (name !== "*") operationName(name, [...at, "operations", index]);
    });
  });

  // 3. The powers.
  for (const name of Object.keys(manifest.needs.powers)) {
    const at: AppPath = ["needs", "powers", name];
    const power = powerOf(name);
    if (power === undefined) {
      const waits = WAITING_POWERS.includes(name) ? ` The power "${name}" waits for its first app.` : "";
      problems.push(problem("unknown-power", at, `The platform has no power "${name}". The known powers are: ${POWER_NAMES.join(", ")}.${waits}`));
      continue;
    }
    const line = manifest.needs.powers[power.name] ?? [];
    uniqueNames(problems, line, (index) => [...at, index], power.names === "operations" ? "operation" : "shape");
    line.forEach((target, index) => {
      if (power.names === "operations") return operationName(target, [...at, index]);
      const shape = shapes.get(target);
      if (shape === undefined) shapeName(target, [...at, index]);
      else if (!power.fits(shape)) {
        problems.push(problem("wrong-shape", [...at, index], `The shape "${target}" of the kind "${shape.kind}" cannot have the power "${name}". The power needs ${power.needs}.`));
      }
    });
  }

  // 3. The rights.
  const rights = rightsOfHost(options);
  (manifest.needs.rights ?? []).forEach((name, index) => {
    if (rights.includes(name)) return;
    const family = WAITING_FAMILIES.find((one) => name.startsWith(`${one}.`));
    const waits = family !== undefined ? ` The family "${family}" is not open to an app.` : "";
    problems.push(problem("unknown-right", ["needs", "rights", index], `The platform has no right "${name}". The known rights are: ${rights.join(", ")}.${waits}`));
  });

  // 2. The operation of the install.
  operationName(manifest.lifecycle.install, ["lifecycle", "install"]);

  // 4. The upgrade steps.
  const steps = new Set<string>();
  const complete = new Set<string>(); // The keys of the steps that go from one version to the next one.
  manifest.lifecycle.upgrades.forEach((upgrade, u) => {
    const at: AppPath = ["lifecycle", "upgrades", u];
    const shape = shapes.get(upgrade.shape);
    if (shape === undefined) shapeName(upgrade.shape, [...at, "shape"]);
    operationName(upgrade.step, [...at, "step"]);
    if (upgrade.to !== upgrade.from + 1) {
      problems.push(problem("bad-upgrade", [...at, "to"], `A step goes from one version to the next one: from ${upgrade.from} to ${upgrade.from + 1}, not to ${upgrade.to}.`));
    } else if (shape !== undefined && upgrade.to > shape.version) {
      problems.push(problem("bad-upgrade", [...at, "to"], `The shape "${upgrade.shape}" stops at the version ${shape.version}, so no step goes above it.`));
    }
    const key = `${upgrade.shape}@${upgrade.from}`; // A name has no "@", so the key is unique.
    if (steps.has(key)) problems.push(problem("duplicate", at, `Two steps move the shape "${upgrade.shape}" from the version ${upgrade.from}.`));
    steps.add(key);
    if (upgrade.to === upgrade.from + 1) complete.add(key);
  });
  manifest.shapes.forEach((shape, s) => {
    if (shape.stored !== true) return;
    // One problem for each shape, with the first missing step. The search stops there, so its time grows with the steps, not with the version.
    let from = 1;
    while (from < shape.version && complete.has(`${shape.name}@${from}`)) from += 1;
    if (from < shape.version) problems.push(problem("missing-upgrade", ["shapes", s, "version"], `The stored shape "${shape.name}" has the version ${shape.version}, but no step from the version ${from} to ${from + 1}.`));
  });

  // 2 and 5. The dependencies and their cycles.
  problems.push(...dependencyProblems(manifest, options.apps ?? []));

  // 6. The code parts. With a problem of their form, they have no more checks.
  if (form.length === 0) problems.push(...readCode(manifest, options).problems);
  else problems.push(...form, ...(options.source === "saved" ? [placeProblem(manifest)] : []));

  return { ok: problems.length === 0, problems };
}

/**
 * This function gives the problems of the dependencies of a manifest: each dependency names a known app, and no
 * dependency is on a cycle. The search of cycles uses `stronglyConnectedComponents` of `@mark1russell7/collections`.
 */
function dependencyProblems(manifest: AppNode, apps: readonly AppNode[]): AppProblem[] {
  const self = manifest.identity.name;
  const graph = new Map<string, readonly string[]>([[self, manifest.needs.apps.map((app) => app.name)]]);
  for (const app of apps) {
    if (app.identity.name !== self && !graph.has(app.identity.name)) graph.set(app.identity.name, app.needs.apps.map((dependency) => dependency.name));
  }
  const components = stronglyConnectedComponents(graph.keys(), (node) => graph.get(node) ?? []);
  const own = components.find((component) => component.includes(self)) ?? [self];
  const problems: AppProblem[] = [];
  manifest.needs.apps.forEach((dependency, index) => {
    const at: AppPath = ["needs", "apps", index, "name"];
    if (dependency.name === self) {
      problems.push(problem("cycle", at, `The app "${self}" needs itself.`));
    } else if (!graph.has(dependency.name)) {
      problems.push(problem("unknown-app", at, `No known app has the name "${dependency.name}".`));
    } else if (own.includes(dependency.name)) {
      problems.push(problem("cycle", at, `The dependencies make a cycle: ${cycleText(graph, self, dependency.name)}.`));
    }
  });
  return problems;
}

/** This function gives the text of one cycle through an edge: the names from `self` back to `self`. */
function cycleText(graph: ReadonlyMap<string, readonly string[]>, self: string, next: string): string {
  // A search by levels from `next` back to `self` gives the shortest way back.
  const before = new Map<string, string>([[next, self]]);
  const queue = [next];
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head]!;
    if (node === self) break;
    for (const successor of graph.get(node) ?? []) {
      if (!before.has(successor) && graph.has(successor)) {
        before.set(successor, node);
        queue.push(successor);
      }
    }
  }
  const way = [self];
  for (let node: string | undefined = before.get(self); node !== undefined && node !== self; node = before.get(node)) way.push(node);
  way.push(self);
  return way.reverse().join(" → ");
}

/**
 * This function gives the description of a manifest: its names, its counts, the powers that each shape can have and has, and
 * the operations that no grant lets a role call. Give it a manifest that `checkApp` accepts.
 */
export function describeApp(manifest: AppManifest): AppDescription {
  const { powers } = manifest.needs;
  const granted = new Set(manifest.access.grants.flatMap((grant) => grant.operations));
  return {
    name: manifest.identity.name,
    title: manifest.identity.title,
    owner: manifest.identity.owner,
    version: manifest.identity.version,
    shapes: manifest.shapes.map((shape) => ({
      name: shape.name,
      kind: shape.kind,
      version: shape.version,
      stored: shape.stored === true,
      fields: shape.fields?.length ?? 0,
      canHave: powersOfShape(shape),
      has: powersOfShape(shape).filter((power) => powers[power]?.includes(shape.name)),
    })),
    operations: manifest.operations.map((operation) => operation.name),
    roles: manifest.access.roles.map((role) => role.name),
    powers: Object.keys(powers),
    scheduled: [...(powers.schedules ?? [])],
    apps: manifest.needs.apps.map((app) => app.name),
    rights: [...(manifest.needs.rights ?? [])],
    components: (manifest.components ?? []).map((component) => component.name),
    procedures: (manifest.procedures ?? []).map((procedure) => procedure.name),
    ungranted: granted.has("*") ? [] : manifest.operations.map((operation) => operation.name).filter((name) => !granted.has(name)),
    keepDays: manifest.history.keepDays,
    upgrades: manifest.lifecycle.upgrades.length,
  };
}
