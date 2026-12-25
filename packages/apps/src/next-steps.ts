/**
 * The next steps of an app: two or three changes that a person can ask an agent for after a change of the app.
 *
 * - The steps come from the manifest and from the saved workflows, with no call of a model. Thus they cost no tokens, and the same app gets the same steps.
 * - Each step has a title for its button and a text for the agent. The text is a full ask in plain words.
 * - The first steps correct a gap of the app.
 *   A gap is a table that no operation reads, a date with no view in its order, or an app with no role that only reads.
 * - Two general steps come last, so each app has two steps or more.
 *
 * The module has no I/O.
 */

import type { AppManifest } from "./types.js";

/** One next step: the words of its button, and the ask that it sends. */
export interface NextStep {
  readonly title: string;
  readonly text: string;
}

/** The most next steps of an app. */
export const MAX_NEXT_STEPS = 3;

/** The parts of a manifest that the steps read. */
export type NextStepsApp = Pick<AppManifest, "shapes" | "operations" | "access">;

const READER_STEP: NextStep = { title: "Add a role that only reads", text: "Add a role that reads each view of the app and changes nothing." };

/** This function gives the next steps of an app: two or three. `workflows` are the saved workflows that the app can use. */
export function nextSteps(app: NextStepsApp, workflows: readonly { readonly operation: string; readonly title: string }[] = []): readonly NextStep[] {
  const tables = app.shapes.filter((shape) => shape.stored === true);
  const [first] = tables;
  if (first === undefined) return [{ title: "Add the first table", text: "Add the first table of the app, with the fields that fit the purpose of the app." }, READER_STEP];
  const readsOf = (table: string) => app.operations.filter((operation) => operation.reads?.includes(table));
  const steps = tables.filter((table) => readsOf(table.name).length === 0).map((table): NextStep => ({ title: `Add a view of ${table.name}`, text: `Add a view that lists the rows of the table "${table.name}".` }));
  for (const table of tables) {
    const day = table.fields?.find((field) => field.type === "time");
    if (day === undefined || readsOf(table.name).some((operation) => operation.name.includes(day.name))) continue;
    steps.push({ title: `Show ${table.name} by ${day.name}`, text: `Add a view of the table "${table.name}" in the order of the field "${day.name}", with the next date first.` });
    break;
  }
  // A role with a right to each operation can change the data, so an app with no other role has no role that only reads.
  if (!app.access.grants.some((grant) => !grant.operations.includes("*"))) steps.push(READER_STEP);
  const used = new Set(app.operations.map((operation) => operation.name));
  const free = workflows.find((workflow) => !used.has(workflow.operation));
  if (free !== undefined) steps.push({ title: `Use the workflow ${free.title}`, text: `Add the saved workflow "${free.operation}" to the app.` });
  steps.push({ title: `Add a field to ${first.name}`, text: `Add a field to the table "${first.name}" for a short note.` }, { title: "Add one more view", text: `Add a view that counts the rows of the table "${first.name}" in groups.` });
  return steps.slice(0, MAX_NEXT_STEPS);
}
