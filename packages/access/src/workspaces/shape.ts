/**
 * The form of a model of unknown type: each field that the checks read is there and has the right type.
 *
 * `modelProblems` starts with this check. Thus a model with a missing part gives problem lines, and the other checks do not throw.
 * The check reads no meaning: an unknown id or a wrong share is a problem of the other checks. A field that is not known passes.
 */

/** A check of one value. `where` is the path of the value in the model. */
type Check = (value: unknown, where: string, problems: string[]) => void;

const text: Check = (value, where, problems) => {
  if (typeof value !== "string") problems.push(`${where}: give a text.`);
};

const mark: Check = (value, where, problems) => {
  if (typeof value !== "boolean") problems.push(`${where}: give true or false.`);
};

/** This check passes each value. The other checks of the model read the value and give its problem. */
const anyValue: Check = () => undefined;

function optional(check: Check): Check {
  return (value, where, problems) => {
    if (value !== undefined) check(value, where, problems);
  };
}

function list(check: Check): Check {
  return (value, where, problems) => {
    if (!Array.isArray(value)) return void problems.push(`${where}: give a list.`);
    // An index loop also reads the holes of a list
    for (let index = 0; index < value.length; index++) check(value[index], `${where}[${index}]`, problems);
  };
}

function record(fields: Readonly<Record<string, Check>>): Check {
  return (value, where, problems) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return void problems.push(`${where}: give a record.`);
    for (const [name, check] of Object.entries(fields)) check((value as Record<string, unknown>)[name], where === "model" ? name : `${where}.${name}`, problems);
  };
}

const texts = list(text);

const MODEL = record({
  people: list(record({ id: text, title: text, identities: texts, home: optional(text) })),
  memberRoles: optional(list(record({ id: text, title: text, rights: texts, includes: optional(texts), workspaces: optional(texts) }))),
  workspaces: list(
    record({
      id: text,
      title: text,
      members: list(record({ person: text, role: text })),
      priority: optional(text),
      budget: record({ share: anyValue }),
      everywhere: optional(mark),
      parent: optional(text),
    }),
  ),
  grants: list(record({ from: text, to: text, access: texts, why: optional(text) })),
  labels: record({ rules: list(record({ when: record({}), workspace: text, why: text })), fallback: text }),
  recordGrants: optional(
    list(record({ record: record({ kind: text, id: text }), home: text, grantee: text, access: texts, by: text, at: text, approvals: optional(list(record({ person: text, at: text }))) })),
  ),
});

/** This function gives each part of a value that does not have the form of a model, one line each. An empty list means a good form. */
export function shapeProblems(value: unknown): string[] {
  const problems: string[] = [];
  MODEL(value, "model", problems);
  return problems;
}
