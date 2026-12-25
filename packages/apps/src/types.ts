/**
 * The types of the `app/1` manifest, of its problems and of its description.
 *
 * An app is a named set of declarations with a version. The manifest has seven parts: identity, shapes, operations,
 * access, needs, history and lifecycle. A page is not a part: it is one power in the needs. A power follows a shape of
 * data, so each power has its own optional line, and the line names the shapes that get the power.
 *
 * An app of a folder can also have code parts: components and procedures of its own.
 */

import type { AppTheme } from "./style.js";

/** The name of the format of the manifest. */
export const APP_FORMAT = "app/1";

/** The kind of a shape of data. The kind tells which powers the shape can have. */
export type ShapeKind =
  | "value"
  | "record"
  | "list"
  | "set"
  | "table"
  | "tree"
  | "graph"
  | "grid"
  | "series"
  | "stream"
  | "event"
  | "document"
  | "file";

/** The type of a field of a shape. */
export type FieldType = "boolean" | "number" | "text" | "time" | "bytes" | "choice" | "link";

/** A field of a shape. */
export interface AppField {
  /** The name of the field, unique in its shape. */
  readonly name: string;
  /** The type of the field. */
  readonly type: FieldType;
  /** The name of the shape that a `link` field points at. Only a `link` field has it. */
  readonly to?: string;
  /** The cases of a `choice` field. Only a `choice` field has them. */
  readonly cases?: readonly string[];
  /** This value is true when the field can be absent. */
  readonly optional?: boolean;
}

/** A shape of data that the app keeps or takes in. Each shape has its own version. */
export interface AppShape {
  /** The name of the shape, unique in the app. */
  readonly name: string;
  /** The kind of the shape. */
  readonly kind: ShapeKind;
  /** The version of the shape: 1 for a new shape, and `SHAPE_VERSION_LIMIT` at most. An upgrade step moves the data from each version to the next one. */
  readonly version: number;
  /** The fields of the shape. A shape with no fields holds one plain value. */
  readonly fields?: readonly AppField[];
  /** This value is true when the platform keeps records of the shape. A shape that is only an input or an output is not stored. */
  readonly stored?: boolean;
}

/** An operation of the app: one typed call. */
export interface AppOperation {
  /** The name of the operation, unique in the app, for example `notes.add`. */
  readonly name: string;
  /** The text that tells what the operation does. */
  readonly description?: string;
  /** The name of the shape of the input. No input means an empty input. */
  readonly input?: string;
  /** The name of the shape of the output. No output means an empty output. */
  readonly output?: string;
  /** The names of the shapes that the operation reads. */
  readonly reads?: readonly string[];
  /** The names of the shapes that the operation writes. */
  readonly writes?: readonly string[];
  /** The codes of the errors that the operation can give. */
  readonly errors?: readonly string[];
}

/** A role of the access part. */
export interface AppRole {
  /** The name of the role, unique in the app. */
  readonly name: string;
  /** The text that tells who has the role. */
  readonly description?: string;
}

/** A grant: a role can call the named operations. The operation name `*` names each operation of the app. */
export interface AppGrant {
  /** The name of the role. */
  readonly role: string;
  /** The names of the operations, or `*`. */
  readonly operations: readonly string[];
}

/** The access part: who can call each operation. The platform refuses each call that no grant permits. */
export interface AppAccess {
  /** The roles of the app. */
  readonly roles: readonly AppRole[];
  /** The grants of the app. */
  readonly grants: readonly AppGrant[];
}

/** A dependency on another app. */
export interface AppDependency {
  /** The name of the other app. */
  readonly name: string;
  /** The range of versions of the other app, as a text, for example `^1.2.0`. */
  readonly version: string;
}

/**
 * The powers that the app uses, with one optional line for each power. An absent line means that the app does not use the
 * power. The line names the shapes that get the power. The line of the schedules names operations.
 */
export interface AppPowers {
  /** The shapes that a page of the app shows. */
  readonly pages?: readonly string[];
  /** The shapes that have versions and proposals. Each shape must have a diff and an apply. */
  readonly versions?: readonly string[];
  /** The streams and the events that the app shares with other apps. */
  readonly events?: readonly string[];
  /** The shapes that a person can use with no network. */
  readonly sync?: readonly string[];
  /** The shapes that a person can find by their words. */
  readonly search?: readonly string[];
  /** The streams and the events that a person can get a notification of. */
  readonly notifications?: readonly string[];
  /** The shapes that hold files. */
  readonly files?: readonly string[];
  /** The shapes that a person can comment on. */
  readonly comments?: readonly string[];
  /** The operations that the platform starts at a time. The workspace sets the time. */
  readonly schedules?: readonly string[];
  /** The shapes that show who has the same item open. */
  readonly presence?: readonly string[];
}

/** The name of a power of the platform. */
export type PowerName = keyof AppPowers;

/** The needs part: what the app can use of the platform and of other apps. The platform gives no more than this. */
export interface AppNeeds {
  /** The powers of the platform that the app uses, for example `{ "pages": ["note"] }`. An app with no power has `{}`. */
  readonly powers: AppPowers;
  /** The other apps that the app uses. */
  readonly apps: readonly AppDependency[];
  /**
   * The rights that the app needs to call the procedures of the platform, for example `tables.read`. A call of the app has
   * a right only when the caller also has it. No list means no right.
   */
  readonly rights?: readonly string[];
}

/** The history part: the record of each change. */
export interface AppHistory {
  /** The number of days that the platform keeps the record of a change. `null` keeps each record. */
  readonly keepDays: number | null;
}

/** An upgrade step: one operation moves the data of one shape from one version to the next one. */
export interface AppUpgrade {
  /** The name of the shape. */
  readonly shape: string;
  /** The version before the step. */
  readonly from: number;
  /** The version after the step: `from + 1`. */
  readonly to: number;
  /** The name of the operation that moves the data. */
  readonly step: string;
}

/** The lifecycle part: install, upgrade and remove. */
export interface AppLifecycle {
  /** The name of the operation that runs at the install. */
  readonly install?: string;
  /** The upgrade steps of the stored shapes. */
  readonly upgrades: readonly AppUpgrade[];
  /** What the remove does with the data. `archive` keeps the data in an archive. */
  readonly remove: "archive";
}

/** The identity part: the name, the title, the owner and the version of the app. */
export interface AppIdentity {
  /** The name of the app: lowercase letters, digits and hyphens. */
  readonly name: string;
  /** The title that a person sees. */
  readonly title: string;
  /** The owner of the app. */
  readonly owner: string;
  /** The version of the app, as Semantic Versioning, for example `1.2.0`. */
  readonly version: string;
}

/** A component of the app: a view that the app brings. The fields are data. The host loads the module. */
export interface AppComponent {
  /** The name of the component, unique in the app: lowercase letters, digits and hyphens. */
  readonly name: string;
  /** The title that a person sees. */
  readonly title?: string;
  /** The file of the module in the folder of the app, for example `parts/health.ts`. */
  readonly module: string;
  /** The export of the module that shows the component. */
  readonly export: string;
  /** The JSON Schema of the props, draft 2020-12. */
  readonly schema: Readonly<Record<string, unknown>>;
  /** The props. No props mean `{}`. */
  readonly props?: Readonly<Record<string, unknown>>;
  /** The name of the procedure of the app that gives the data. */
  readonly data?: string;
  /** The name of the procedure of the app for each event of the component. */
  readonly on?: Readonly<Record<string, string>>;
}

/** A procedure of the app: the handler of one of its operations. The fields are data. The host loads the module. */
export interface AppOwnProcedure {
  /** The name of an operation of the manifest. The grants and the writes of the operation apply to the procedure. */
  readonly name: string;
  /** The file of the module in the folder of the app, for example `parts/health.ts`. */
  readonly module: string;
  /** The export of the module that gives the handler. */
  readonly export: string;
  /** The names of the procedures of the platform that the handler calls, for example `datastore.rows`. */
  readonly calls: readonly string[];
}

/** The code parts of an app, with the rights that they have. */
export interface AppCode {
  /** The components of the app. */
  readonly components: readonly AppComponent[];
  /** The procedures of the app. */
  readonly procedures: readonly AppOwnProcedure[];
  /** The rights in the needs of the app. */
  readonly rights: readonly string[];
}

/**
 * The source of a manifest. A `folder` app is in a repository, so a person reviews its code. A `saved` app is a document
 * that a person or an agent saved, so it has no code parts.
 */
export type AppSource = "folder" | "saved";

/** A manifest of the format `app/1`. */
export interface AppManifest {
  /** The format: `app/1`. */
  readonly format: typeof APP_FORMAT;
  /** The identity part. */
  readonly identity: AppIdentity;
  /** The shapes of the data. */
  readonly shapes: readonly AppShape[];
  /** The operations. */
  readonly operations: readonly AppOperation[];
  /** The access part. */
  readonly access: AppAccess;
  /** The needs part. */
  readonly needs: AppNeeds;
  /** The history part. */
  readonly history: AppHistory;
  /** The lifecycle part. */
  readonly lifecycle: AppLifecycle;
  /** The style of the app. An app with no theme has the style of its host. */
  readonly theme?: AppTheme;
  /** The text that an agent reads before it changes the app: `MAX_INSTRUCTIONS` characters at most, and not only spaces. */
  readonly instructions?: string;
  /** The components of the app. The list has one item at least. An app with no component has no list. */
  readonly components?: readonly AppComponent[];
  /** The procedures of the app. The list has one item at least. An app with no procedure has no list. */
  readonly procedures?: readonly AppOwnProcedure[];
}

/** The path of a field in a manifest: the keys and the indexes from the root. */
export type AppPath = readonly (string | number)[];

/** The code of a problem of a code part. `AppProblemCode` tells what each one means. */
export type AppCodeProblemCode = "code-form" | "code-place" | "code-name" | "code-link" | "code-props" | "code-needs";

/**
 * The code of a problem of a manifest.
 *
 * - `schema`: the JSON Schema of `app/1` refuses the field.
 * - `duplicate`: two items of one list have the same name.
 * - `unknown-shape`, `unknown-operation`, `unknown-role`, `unknown-app`: a name points at nothing.
 * - `unknown-power`: a line of the powers has the name of no known power of the platform.
 * - `unknown-right`: a need names no right of a procedure family.
 * - `wrong-shape`: a line of the powers names a shape that cannot have the power, for example versions of a stream.
 * - `field-type`: a field has a key that its type does not use, or misses a key that its type needs.
 * - `bad-upgrade`: an upgrade step does not go from one version to the next one, or goes past its shape.
 * - `missing-upgrade`: a stored shape has no upgrade step to one of its versions. A shape gives one problem, for its first missing step.
 * - `cycle`: the dependencies of apps make a cycle.
 * - `code-form`: the JSON Schema of `app/1` refuses a field of a component or of a procedure.
 * - `code-place`: a saved app has a code part.
 * - `code-name`: two components or two procedures have the same name, or a procedure has the name of no operation.
 * - `code-link`: a component names a procedure that the app does not have.
 * - `code-props`: the schema of a component is not a JSON Schema, or the props do not fit it.
 * - `code-needs`: a procedure calls a procedure of the platform that the needs do not permit.
 */
export type AppProblemCode =
  | "schema"
  | "duplicate"
  | "unknown-shape"
  | "unknown-operation"
  | "unknown-role"
  | "unknown-app"
  | "unknown-power"
  | "unknown-right"
  | "wrong-shape"
  | "field-type"
  | "bad-upgrade"
  | "missing-upgrade"
  | "cycle"
  | AppCodeProblemCode;

/** A problem of a manifest. */
export interface AppProblem {
  /** The code of the problem. */
  readonly code: AppProblemCode;
  /** The path of the bad field. */
  readonly path: AppPath;
  /** The JSON Pointer (RFC 6901) of the bad field. */
  readonly pointer: string;
  /** The problem, in words. */
  readonly message: string;
}

/** The result of a check. */
export interface AppCheck {
  /** This value is true when the manifest has no problem. */
  readonly ok: boolean;
  /** The problems, in the order of the checks. */
  readonly problems: readonly AppProblem[];
}

/** One shape in the description of an app. */
export interface ShapeDescription {
  /** The name of the shape. */
  readonly name: string;
  /** The kind of the shape. */
  readonly kind: ShapeKind;
  /** The version of the shape. */
  readonly version: number;
  /** This value is true when the platform keeps records of the shape. */
  readonly stored: boolean;
  /** The number of fields. */
  readonly fields: number;
  /** The powers that the shape can have, from its kind and its fields. */
  readonly canHave: readonly string[];
  /** The powers that the app gives to the shape. */
  readonly has: readonly string[];
}

/** The description of an app: what it has, in counts and names. */
export interface AppDescription {
  /** The name of the app. */
  readonly name: string;
  /** The title of the app. */
  readonly title: string;
  /** The owner of the app. */
  readonly owner: string;
  /** The version of the app. */
  readonly version: string;
  /** The shapes, in the order of the manifest. */
  readonly shapes: readonly ShapeDescription[];
  /** The names of the operations. */
  readonly operations: readonly string[];
  /** The names of the roles. */
  readonly roles: readonly string[];
  /** The names of the powers that the app needs. */
  readonly powers: readonly string[];
  /** The operations that the platform starts at a time. */
  readonly scheduled: readonly string[];
  /** The names of the apps that the app needs. */
  readonly apps: readonly string[];
  /** The rights that the app needs. */
  readonly rights: readonly string[];
  /** The names of the components of the app. */
  readonly components: readonly string[];
  /** The names of the procedures of the app. */
  readonly procedures: readonly string[];
  /** The operations that no grant lets a role call. Nobody can call them. */
  readonly ungranted: readonly string[];
  /** The number of days that the platform keeps the record of a change. `null` keeps each record. */
  readonly keepDays: number | null;
  /** The number of upgrade steps. */
  readonly upgrades: number;
}
