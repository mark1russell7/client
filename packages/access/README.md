# @procedures/access

[![npm](https://img.shields.io/npm/v/@procedures/access?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/access)

```sh
npm install @procedures/access @procedures/client
```

The rights of a principal on a scope: access lists, owners, rights that imply other rights, and conditions over the document of a check. The rules of the app are a policy. The package has no procedures, and the package root registers nothing.

## The engine

A scope is a name of the app, for example `space`, `board:b1` or `user:u1`. A scope can have an access list:

```ts
const list = {
  owner: "user:u_mark",
  access: [
    { principal: "group:core", rights: ["write"] },
    { principal: "email:zoe@example.com", rights: ["read"] },
    { principal: "signed-in", rights: ["write"], when: { $eq: ["$$doc.by", "$$principal.user"] } },
  ],
};
```

| Principal | Who |
| --- | --- |
| `user:<id>` | One user |
| `email:<address>` | The user with this verified email. The case of the letters does not matter. |
| `group:<id>` | Each member of the group |
| `signed-in` | Each signed-in user |
| `anyone` | Each request, also without a user |

- The owner has each right. The owner names one user, one email or one group.
- The default rights are `read`, `write`, `share` and `admin`. `admin` implies `share` and `write`, and each of them implies `read`. The policy can give another model.
- An entry with `when` gives its rights only where the evaluator of the policy gives exactly `true` for that document. An error is false. The variables are `principal` (`user`, `email`, `groups`, `signedIn`), `doc`, `prev` and `op`.
- An agent without a user (a service account) has each right. An agent that acts for a user has the rights of that user.

## The policy of the app

```ts
import { Access, DEFAULT_RIGHTS } from "@procedures/access";

const access = new Access({
  // The owner of a personal scope has each right, before its list
  implicit: (scope, subject) => (subject.user && scope === `user:${subject.user}` ? DEFAULT_RIGHTS.all : undefined),
  // A board without a list follows the space
  parent: (scope) => (scope.startsWith("board:") ? "space" : undefined),
  // The space without a list: the signed-in users read
  fallback: (scope, subject) => (scope === "space" && subject.user ? ["read"] : []),
  // The conditions use an expression language of the app
  evaluate: (condition, variables) => evaluateExpression(condition, variables) === true,
});

access.can("write", "board:b1", subject, lists, { op: "write", doc, prev });
```

| Hook | What it gives |
| --- | --- |
| `implicit(scope, subject)` | The rights before the list. A defined result is final. |
| `parent(scope)` | The scope whose rights a scope without a list takes |
| `fallback(scope, subject)` | The rights of a scope without a list and without a parent. The default is none. |
| `names(principal, subject)` | More principal names of the app, for example `link` for anyone |
| `superuser(subject)` | A subject with each right. The default is an agent without a user. |
| `evaluate(condition, variables)` | The value of a `when` condition |

- `conditionalOn(right, scope, subject, lists)` tells if a conditional entry can give the right on some documents. Then check each document with its context.
- `readable(scopes, subject, lists)` gives the scopes that the subject can read.
- `asAccessList(raw)` checks a stored list, and keeps only its known fields.

## The principal of a request

`subjectOf(principal)` reads the principal of the request hook (`ctx.principal`). Its `via` decides, and its id does not:

- `anonymous`: no user.
- `agent-token` and the host token `token`: a service account.
- Each other `via`: the user of the id. The claims give `email`, `groups` and `agent`.

A refused request has no principal, and its subject is anonymous.

`accessAdmitItem` gives the output filter of a host (`admitItem`). It admits an item when the subject can read the scope of the item:

```ts
const server = createProcedureServer({
  admitItem: accessAdmitItem({ access, lists: () => listsOfTheTenant(), scopeOf: (item) => item._scope ?? "space" }),
});
```

- An item without a scope is refused.
- A conditional entry sees the item as `doc`.
- The option `docOf` gives the document of an item for a `when` condition. The default is the item itself.

## The rows of a collection

The option `admission` of `createCollectionProcedures()` takes a rule of the rows and a guard of the writes (roadmap CLI-41). `accessAdmitItem` gives the rule, and `accessWriteGuard` gives the guard:

```ts
const lists = () => listsOfTheTenant();
const procedures = createCollectionProcedures("notes", {
  admission: {
    // Each read gives only the rows that the subject can read
    admit: accessAdmitItem({ access, lists, scopeOf: (row) => row.value._scope ?? "space", docOf: (row) => row.value }),
    // Each set, patch and delete needs the right `write`
    guard: accessWriteGuard({ access, lists, scopeOf: (doc) => doc._scope ?? "space" }),
  },
});
```

- The rule gets each row `{ id, value }`. Thus `scopeOf` and `docOf` read `row.value`.
- The guard gets the stored document (`prev`) and the new document (`doc`). Its `scopeOf` reads a document.
- A `when` condition of the guard gets `op`: `write` for a `set` and a `patch`, and `delete` for a `delete`.
- A write that moves a document to another scope needs the right on the two scopes. A write with no document is refused.

Two more functions are for the subscribers of the change events. They read the same rules as `accessAdmitItem`:

```ts
const rules = { access, lists, scopesOf: (partition: string | undefined) => (partition === undefined ? undefined : [partition]) };
const admission = {
  admit: accessAdmitItem({ access, lists, scopeOf: (row) => row.value._scope, docOf: (row) => row.value }),
  // True: the caller reads each row of the partition, so its events pass with no filter
  admitsAll: accessAdmitsAll(rules),
  // Another key at a re-check: the subscriber gets a reset hint
  rightsKey: accessRightsKey(rules),
};
```

- `scopesOf` names each scope that an item of the partition can have. Give undefined when the app cannot name them all.
- `accessAdmitsAll` is true when the caller has the right on each of these scopes with no condition. A scope that only a `when` condition opens gives false. Scopes that are not known give false.
- `accessRightsKey` gives a text with the subject, its open scopes and their conditions. It changes when the lists admit other rows for the caller. A change for another caller keeps it.
- With `recheck.maxAge` of the publisher, a caller whose rows became fewer gets a `reset` hint at the next re-check, with no rights signal.
- Scopes that are not known give no key. Each re-check then gives a `reset` hint.

## Workspaces

The entry `@procedures/access/workspaces` is an add-on. A workspace is a scope of records with members. A grant lets one workspace read or write another workspace. Label rules give each record its workspace.

```ts
import { canReadDoc, labelOf, modelProblems } from "@procedures/access/workspaces";

const model = {
  people: [{ id: "ada", title: "Ada", identities: ["ada@example.com"], home: "ada" }],
  workspaces: [
    { id: "ada", title: "Ada", members: [{ person: "ada", role: "owner" }], budget: { share: 60 } },
    { id: "vault", title: "Vault", members: [{ person: "ada", role: "owner" }], budget: { share: 40 } },
  ],
  grants: [],
  labels: { rules: [{ when: { folder: "notes-*" }, workspace: "ada", why: "Notes of Ada" }], fallback: "vault" },
};

modelProblems(model); // => []
const folder = labelOf(model, { folder: "notes-2026" }).workspace; // => "ada"
const doc = labelOf(model, { folder: "notes-2026", doc: "page-1" }).workspace; // => "ada"
canReadDoc(model, "ada", folder, doc); // => true
canReadDoc(model, undefined, folder, doc); // => false
```

`canReadDoc` and `canWriteDoc` take the label of the folder and the label of the document. The person must have the right in the two workspaces.

| Member role | Rights in the workspace |
| --- | --- |
| `owner` | `admin`, which gives `share`, `write` and `read` |
| `member` | `read` and `write` |
| `reader` | `read` |

These three roles are built in (`DEFAULT_ROLES`). A model cannot change them. A model adds its own roles as data in `memberRoles`:

```ts
const custom = {
  ...model,
  memberRoles: [
    { id: "dropbox", title: "Drop box", rights: ["write"] },
    { id: "editor", title: "Editor", rights: ["share"], includes: ["reader", "dropbox"] },
    { id: "clerk", title: "Clerk", rights: ["read", "write"], workspaces: ["ada"] },
  ],
};

modelProblems(custom); // => []
roleRights(custom, "editor", "ada"); // => ["read", "write", "share"]
roleRights(custom, "clerk", "vault"); // => []
```

- A role gives its `rights`, and the rights of each role of `includes`.
- A role with `workspaces` applies only there. A role with no `workspaces` applies in each workspace.
- An unknown role, and a role that does not apply in the workspace, give no right.
- `modelProblems` refuses a role with an unknown right, a loop of inclusions, and a member whose role does not apply.
- Each workspace needs a member with the role `owner`. A custom role with `admin` does not make an owner.
- `rolesOf(model)` gives each role by id. `roleGives(model, id, workspace, right)` tells if a role gives one right.

- The engine gives each decision. Each workspace is the scope `workspace:<id>`, with an access list from the model.
- A grant gives a person no right. Only an automation that runs as a workspace (`workspaceSubject(id)`) uses a grant. A chain of grants gives no access.
- The policy has no superuser. An agent with no user gets only the rights that a list gives it.
- A scope with no list gives no right. An unknown person reads nothing.
- In this rights model, `write` does not give `read`, and `share` gives no other right.

### The diff of all decisions

`decisionsOf(model)` gives each decision of a model: each right of each person and each workspace, and each move of data. `decisionDiff` gives the decisions that differ. Use it as a gate for a change of a model.

```ts
const changes = decisionDiff(decisionsOf(before), decisionsOf(after));
// => [{ decision: "person ada: write in vault", before: false, after: true }]
```

- An empty list means that the two models decide the same.
- To compare two versions of this package, give the entry of the other version as the second argument of `decisionsOf`.
- The procedure `access.model.diff` takes `before` and `after`. It gives `same`, the changes and the count of the decisions of each model.
- The count of the moves is the cube of the count of the workspaces. `decisionCount(model)` gives the count of all decisions. The procedure refuses a model with more than 500,000 decisions.

### Record scopes

A record grant shares one record (a table, a workflow, a unit or a file) with another workspace. A record has the scope `record:<home>:<kind>:<id>`. Its parent is the scope of its home.

- `RECORD_POLICY` is the workspace policy with the parent rule of a record scope. `recordAccess` is the engine of this policy.
- `recordLists(model)` gives the list of each workspace and one list for each record with an active grant. A record with no grant takes the list of its home.
- A grant is active when each owner of the home approved it (`recordGrantState`). Until then it waits and gives no right.
- A member of the grantee gets the rights of the role, cut to the access of the grant. A grant opens no other record of the home.
- A record that no rule matches goes to the fallback. The fallback has one member, its owner, and no grant reaches it.
- A caller that gets a problem from `modelProblems` uses no part of the model.

### Pipelines

A pipeline is data: the stages of the work, and the moves of the work from one stage into the next. Each stage is a workspace. An automation of a join workspace does each move, so the join reads the source stage and writes the target stage.

```ts
import { pipelineFindings, pipelineMove, pipelinePlan, withPipelinePlan } from "@procedures/access/workspaces";

const pipeline = {
  id: "launch",
  title: "From research to sales",
  stages: [{ workspace: "research" }, { workspace: "product" }, { workspace: "sales" }],
  moves: [
    { from: "research", to: "product", via: "research-to-product" },
    { from: "product", to: "sales", via: "product-to-sales" },
  ],
};

const plan = pipelinePlan(model, pipeline, { members: [{ person: "ada", role: "owner" }] });
const next = withPipelinePlan(model, plan); // a copy: the model does not change
pipelineFindings(next, pipeline); // the problems first, then the notes
pipelineMove(next, pipeline, "research", "product", ["research"]); // => { ok: true, labels: ["product"], ... }
```

- `pipelineFindings` gives each problem and each note, with a code and the fix in the text. A caller does not start a pipeline with a problem.
- A note tells a person what to examine before a decision:
  - a move that shows data to new readers (`widens`)
  - a move back into an earlier stage (`back-move`)
  - a join that reaches more stages than its moves need (`via-wider`)
  - a stage with no move (`stage-alone`).
- `pipelineMove` is the check of one step of a workflow in a join. It refuses:
  - a move that the pipeline does not have
  - a record that is not of the source stage
  - a join that cannot read the source or write the target
  - a record with a label that the join does not read.
- `pipelinePlan` gives the workspaces and the grants that the model does not have. It chooses no person: the caller gives the members of each new workspace. A new workspace has a share of 0, so the sum of the shares does not change.
- A move can name the `parent` of its join: the canonical join of its two stages. The plan gives the parent read and write on each stage, so a move and a move back can be two children of one join.

### Procedures

| Procedure | What it does |
| --- | --- |
| `access.model.diff` | Gives each right and each move of data that differs between two models. |
| `access.flow.check` | Tells if data can move from one workspace into another, through which workspaces, and which people then see more. |
| `access.pipeline.check` | Gives the problems of a model and of a pipeline, and the flow of each move. |
| `access.pipeline.plan` | Gives the workspaces and the grants that a model needs for a pipeline. |
| `access.pipeline.move` | Decides the move of one record into the next stage. |

Each procedure is pure: the caller gives the model, and the procedure reads and writes no store. `access.model.diff` and `access.flow.check` refuse a model with a problem.

The entry `@procedures/access/register` registers these procedures. The entry `@procedures/access/module` gives them as a module and registers nothing. `access.pipeline.move` is the step of a workflow: a refused move is an error by default, so the workflow stops before it writes a record.

## The engine in a browser

The entry `@procedures/access/rights` has the class `Access` and its types, with no procedure and no schema. A browser can use it. For example, the entry `@procedures/datastore/access` gives the rights of a person in a store with it.

## The rights of an app

The entry `@procedures/access/app-rights` has the rules of a call of an app. It names no procedure: each procedure carries its right in the field `appRight` of its metadata. The entry has no I/O, so a browser can use it.

A procedure with no `appRight` is not open to an app. A host makes the families from its registry, so a new procedure needs no change in this package:

```ts
import { appFamiliesOf, createAppRights } from "@procedures/access/app-rights";

// beds.list has .meta({ appRight: "beds.read" }), and beds.water has .meta({ appRight: "beds.write" })
const rights = createAppRights(appFamiliesOf(registry.getAll()));
rights.names; // => ["beds.read", "beds.write"]

const needs = ["beds.read", "beds.write"]; // needs.rights of the manifest
rights.refusalOfCall(needs, "beds.water"); // => undefined: the call is permitted
rights.refusalOfCall(rights.readRights(needs), "beds.water"); // => a reason: the call writes
rights.refusalOfCall(needs, "beds.remove"); // => 'No right of an app gives "beds.remove".'
```

- A right has the form `<family>.<level>`. No right gives another right.
- `appFamiliesOf` throws a `RangeError` for a right with a bad form, and for a right that only reads on a procedure that declares a write.
- `carryRights(procedures, family)` gives a list of procedures their rights from one table. It throws a `RangeError` for a procedure that the table does not name.
- `rightsOfProcedures(names)` gives the rights that a manifest can name on the host. It throws a `RangeError` for a name that no family has.
- `refusalOfCall(rights, procedure, open)` gives the reason of a refusal, or undefined. The set `open` only closes procedures.
- `readRights(rights)` keeps the rights that only read, for a call that writes nothing.
- `rightsOfCall(needs, callerRights)` gives the rights that the app needs and the caller also has. `exposeOfRights` makes them the expose rule of a server.

The list of the procedures of the platform is `APP_FAMILIES` of `@procedures/apps`.

The procedures `apps.families` and `apps.rightsOfCall` of `@procedures/apps` give the list and the rights of a call.

## Changes of members, roles and grants

A change of a member, a role or a grant is a typed record. `checkChange` decides it against the model before the change, and gives the next model. The engine gives each right, so the guard has no second rule set.

| Change | Right of the actor |
| --- | --- |
| `member.set`, `member.remove` | `admin` on the workspace |
| `role.set`, `role.remove` | `admin` on each workspace where the role applies, before and after the change |
| `grant.set`, `grant.revoke` | `share` on the workspace that the grant reaches (`to`) |

- A person cannot raise their own role. The role `owner` has the highest rank. A custom role has the rank of the highest standard role below `owner` whose rights it holds. A person also cannot define a role that gives their own role a new right.
- Each change needs a passkey step-up of the actor, 5 minutes old or less. The host verifies the passkey and gives a `StepUp` record.
- The actor must have the role `owner` in the workspace. For a change of a role, this applies to each workspace of the role. A custom role with `admin` or `share` cannot confirm a change. Thus it makes no owner.
- The next model must have no new problem of `modelProblems`. Thus no change removes the last owner of a workspace, and no change removes a role that a member has.
- The priority of a workspace is a member, and a person writes their home. The removal of a member clears each of the two that names the person.
- A new role with no `write` clears only the home. `changeClears` gives these fields, and the decision and the event have them in `cleared`.
- A role with no `workspaces` applies in each workspace. Only a person who owns each one can define it. `changeWorkspaces` gives the workspaces of a change.
- No change edits a built-in role.
- `explainRight` tells why a person has or does not have a right. `peopleView` gives the members and the grants of each workspace that a person reads.

`createPeopleModule` gives the module of the procedures `access.people.*` of a store. The host gives the store and a function that gives the person and the step-up of each call. `peopleProcedures` gives the same procedures as a list.

```ts
import { createPeopleModule } from "@procedures/access";
import { createRegistry } from "@procedures/client";

const registry = createRegistry(
  createPeopleModule({
    store, // read() gives { model, version }. commit() writes the model and appends the event in one step.
    callerOf: (context) => ({ person: personOfCall(context), stepUp: stepUpOfCall(context) }),
  }),
);
```

- `list`, `explain` and `check` read the model. `explain` refuses a workspace that the caller does not read. `check` decides a change with no write, so a page can ask for the passkey first.
- `member.set` takes the id of a built-in role, or of a role of the model that applies in the workspace.
- `member.set`, `member.remove`, `role.set`, `role.remove`, `grant.set` and `grant.revoke` change the model. A refusal is a `PeopleChangeError` with the code of the guard.
- Each accepted change gives an event `access.<kind>` with the actor, the state before and the `traceparent` of its span. The event of a role change also has each workspace of the role.
- Each change is a span `access.people.change`, a point of `procedures.access.changes` and of `procedures.access.change.duration`. A refusal is a log record of severity WARN, and a failure is an error record of severity ERROR, through `diagnostics` of `@mark1russell7/otel-ts/log`.
