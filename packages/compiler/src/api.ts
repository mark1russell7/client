/**
 * The format `api-operation/1`: one operation of an HTTP API as data. The document gives the service, the
 * input, the request and the response. Each value of the request and of the response is a term of the formula
 * kit of `@mark1russell7/coeval`, with the standard table of operations (`STD_OPS`).
 *
 * Two pure functions use a document. `buildApiRequest` gives the URL, the method, the headers and the body of
 * one call. `extractApiResponse` reads the HTTP status, the headers and the body text of the answer into a
 * typed result. Neither function sends a request, so the caller gives the fetch.
 *
 * This entry imports no Node built-in, so a browser can also use it.
 *
 * A request holds the credentials in its headers. Do not log a request or its headers.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { encodeBase64 } from "@mark1russell7/text/base64";
import { type FormulaProfile, type Json, type Plan, type Result, STD_OPS, context, formulaMachine, prepare } from "@mark1russell7/coeval";
import { type OutputUnit, type Schema, type SchemaDraft, Validator, dereference } from "@cfworker/json-schema";

/** The name of the format of an operation document. */
export const API_OPERATION_FORMAT = "api-operation/1";

/** A term of the formula kit of `@mark1russell7/coeval`. A bare JSON value is a literal. */
export type ApiTerm = Json;

/** A JSON Schema of the draft 4, 7, 2019-09 or 2020-12. Its `$schema` names the draft, and the default is 2020-12. */
export type ApiJsonSchema = Readonly<Record<string, unknown>> | boolean;

/** The HTTP methods of an operation. */
export type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** A name and the term of its value: one entry of a query, of the headers or of a body. */
export type ApiPair = readonly [name: string, value: ApiTerm];

/**
 * The decoder of a field of an answer. A value that does not fit the decoder makes the field absent.
 * - `any`: each value except `null` and `undefined`.
 * - `text`: a text that is not empty.
 * - `integer`: an integer.
 * - `count`: an integer of 0 or more, or a text of decimal digits. A text above `Number.MAX_SAFE_INTEGER` does not fit,
 *   because a number cannot hold it.
 * - `number`: a finite number.
 * - `bool`: a truth value.
 * - `date`: a text in the form of RFC 2822 or of ISO 8601. The field holds its time in milliseconds.
 */
export type ApiDecode = "any" | "text" | "integer" | "count" | "number" | "bool" | "date";

/** A field of an answer: its name, the term of its value and its decoder (`any` when it is absent). */
export type ApiField = readonly [name: string, value: ApiTerm, decode?: ApiDecode];

/**
 * The kind of a failure of a call.
 * - `network`: the request did not reach the service, or no answer came.
 * - `timeout`: no answer came in the time limit.
 * - `server`: the service had an error, or its answer does not fit the operation.
 * - `rate-limited`: the service refused the request because of its rate limit.
 * - `auth`: the service refused the credentials.
 * - `refused`: the service refused the input. The same request fails again.
 */
export type ApiFailureKind = "network" | "timeout" | "server" | "rate-limited" | "auth" | "refused";

/**
 * The authentication of a service. `secret` is the name of the credential binding. Its value is a record, and the
 * terms read it as the name `credential`. `schema` is the JSON Schema of that record.
 * - `basic`: the header `authorization` with the Basic scheme of RFC 7617, from the terms `user` and `password`.
 * - `bearer`: the header `authorization` with the Bearer scheme of RFC 6750, from the term `token`.
 * - `header`: the header `header` with the value of the term `value`.
 */
export type ApiAuth =
  | { readonly scheme: "basic"; readonly secret: string; readonly user: ApiTerm; readonly password: ApiTerm; readonly schema?: ApiJsonSchema }
  | { readonly scheme: "bearer"; readonly secret: string; readonly token: ApiTerm; readonly schema?: ApiJsonSchema }
  | { readonly scheme: "header"; readonly secret: string; readonly header: string; readonly value: ApiTerm; readonly schema?: ApiJsonSchema };

/** A rule of the errors: the HTTP status from `from` to `to` gives a failure of the kind `kind`. */
export interface ApiStatusRule {
  readonly from: number;
  readonly to: number;
  readonly kind: ApiFailureKind;
  /** The term of the reason when the answer has no message. It reads the names `status` and `body`. */
  readonly reason: ApiTerm;
}

/** The errors of a service: the kinds of the HTTP statuses, and the error envelope of its answers. */
export interface ApiErrors {
  /** The rules of the statuses outside the success range. The first rule that holds the status applies. */
  readonly statuses?: readonly ApiStatusRule[];
  /** The kind and the reason of a status that no rule holds. The default is `server`. */
  readonly otherwise?: { readonly kind: ApiFailureKind; readonly reason: ApiTerm };
  /** The term of the message of an error answer, a text. It reads the names `status` and `body`. */
  readonly message?: ApiTerm;
  /** The term of the error code of an error answer, an integer. */
  readonly code?: ApiTerm;
  /**
   * The wait before the same request goes again, for the failures of the kinds `kinds`. The header gives the seconds, or an
   * HTTP date. A date needs the header `date` of the answer, because the clock of the service made it. Without it, the
   * wait is `minMs`. The longest wait is 2,147,483,647 ms, the limit of a timer.
   */
  readonly retry?: { readonly header: string; readonly minMs: number; readonly kinds: readonly ApiFailureKind[] };
}

/** The service of an operation. */
export interface ApiService {
  /** The origin: `https://`, the host and an optional port, with no path. */
  readonly origin: string;
  readonly auth?: ApiAuth;
  readonly errors?: ApiErrors;
}

/** The request of an operation. The terms read the names `input` and `credential`. */
export interface ApiRequestSpec {
  readonly method: ApiMethod;
  /** The term of the path: a text that starts with `/`. */
  readonly path: ApiTerm;
  /** The entries of the query, in order. A name can occur more than one time. */
  readonly query?: readonly ApiPair[];
  /** The headers, in order. Each name is a lowercase token. */
  readonly headers?: readonly ApiPair[];
  /** The body: a form (`application/x-www-form-urlencoded`) or a JSON object, with its fields in order. */
  readonly body?: { readonly type: "form" | "json"; readonly fields: readonly ApiPair[] };
}

/** The response of an operation. The terms read the names `status` and `body`. */
export interface ApiResponseSpec {
  /** The range of the HTTP statuses of a success. The default is 200 to 299. */
  readonly ok?: readonly [from: number, to: number];
  /** The form of the body: a JSON object (the default), a JSON value, or no body. */
  readonly body?: "object" | "json" | "none";
  /** The JSON Schema of the body of a success. */
  readonly schema?: ApiJsonSchema;
  /** The term of the reason when the body of a success is not JSON, or does not fit `schema`. */
  readonly invalid?: ApiTerm;
  /** The fields of a success, in order. */
  readonly fields: readonly ApiField[];
}

/** One operation of an HTTP API as data (the format `api-operation/1`). */
export interface ApiOperation {
  readonly format: typeof API_OPERATION_FORMAT;
  readonly name?: string;
  readonly summary?: string;
  readonly service: ApiService;
  /** The JSON Schema of the input. */
  readonly input: ApiJsonSchema;
  readonly request: ApiRequestSpec;
  readonly response: ApiResponseSpec;
}

/** One call of an API. Its fields fit the `init` of `fetch`. */
export interface ApiRequest {
  readonly url: string;
  readonly method: ApiMethod;
  /** The headers. They hold the credentials. */
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
}

/** The parts of an HTTP response that `extractApiResponse` reads. A `Response` of `fetch` and its text fit it. */
export interface ApiResponse {
  readonly status: number;
  readonly text: string;
  readonly headers?: { get(name: string): string | null } | undefined;
}

/**
 * A request that `buildApiRequest` cannot make.
 * - `input`: the input does not fit the input schema.
 * - `credential`: the credential binding is absent, or its record does not fit its schema.
 * - `operation`: a term of the operation gives an error, or a value that the request cannot hold.
 */
export interface ApiBuildFailure {
  readonly ok: false;
  readonly kind: "input" | "credential" | "operation";
  readonly errors: readonly string[];
}

/** The result of `buildApiRequest`. */
export type ApiBuild = { readonly ok: true; readonly request: ApiRequest } | ApiBuildFailure;

/** A call that failed. `extractApiResponse` does not throw: it gives a failure. */
export interface ApiFailure {
  readonly ok: false;
  readonly kind: ApiFailureKind;
  /** The HTTP status. It is `0` when no answer came. */
  readonly status: number;
  /** The message of the service, or the reason of the failure. */
  readonly errors: readonly string[];
  /** The error code of the service. */
  readonly code?: number;
  /** The shortest wait before the same request goes again. */
  readonly retryAfterMs?: number;
}

/** A success: the fields of the answer that have a value. */
export interface ApiSuccess {
  readonly ok: true;
  readonly [field: string]: unknown;
}

/** The result of `extractApiResponse`. */
export type ApiRead = ApiSuccess | ApiFailure;

/**
 * The web globals that this entry uses. Browsers, Node.js and the other runtimes of WinterTC give them. The lib of
 * this package is `esnext` only, with no DOM and no Node.js types, so this view gives their types.
 */
interface WebGlobals {
  readonly TextEncoder: new () => { encode(text: string): Uint8Array };
  readonly URL: new (text: string) => { readonly origin: string };
  readonly URLSearchParams: new (init: readonly (readonly [string, string])[]) => { toString(): string };
}

const WEB = globalThis as unknown as WebGlobals;

/** This function gives a copy of a JSON value that shares no object with it. */
const jsonCopy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

// =============================================================================
// The check of the structure
// =============================================================================

const METHODS: ReadonlySet<string> = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const KINDS: ReadonlySet<string> = new Set(["network", "timeout", "server", "rate-limited", "auth", "refused"]);
const DECODES: ReadonlySet<string> = new Set(["any", "text", "integer", "count", "number", "bool", "date"]);
const TOKEN = /^[!#$%&'*+.^_`|~0-9a-z-]+$/;
const ORIGIN = /^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$/;

/** This function tells if a value is a text of a set. A list with one text is not a text. */
const isOneOf = (set: ReadonlySet<string>, value: unknown): boolean => typeof value === "string" && set.has(value);

/** This function tells if a text is an origin that a URL can have. The pattern alone accepts the port 99999 and the host `a..b`. */
function isOrigin(value: unknown): boolean {
  if (typeof value !== "string" || !ORIGIN.test(value)) return false;
  try {
    // `URL` removes the port 443, because it is the default of `https:`.
    return new WEB.URL(value).origin === value.replace(/:443$/, "");
  } catch {
    return false;
  }
}

/** This function gives the problems of a JSON Schema: a pattern that is not a regular expression, and a `$ref` with no target. */
function schemaIssues(schema: unknown, what: string): string[] {
  if (typeof schema === "boolean") return [];
  if (!isRecord(schema)) return [`The ${what} is not a JSON Schema.`];
  const issues = new Set<string>();
  const pattern = (text: unknown): void => {
    try {
      if (typeof text === "string") new RegExp(text, "u");
    } catch {
      issues.add(`The ${what} has the pattern ${JSON.stringify(text)}, which is not a regular expression.`);
    }
  };
  try {
    const lookup = dereference(jsonCopy(schema) as Schema);
    for (const part of new Set(Object.values(lookup))) {
      if (!isRecord(part)) continue;
      pattern(part["pattern"]);
      if (isRecord(part["patternProperties"])) Object.keys(part["patternProperties"]).forEach(pattern);
      const target = part["__absolute_ref__"] ?? part["$ref"];
      if (typeof target === "string" && lookup[target] === undefined) issues.add(`The ${what} has the $ref ${JSON.stringify(part["$ref"])}, which has no target.`);
    }
  } catch {
    issues.add(`The ${what} does not compile.`);
  }
  return [...issues];
}

/** The errors of the formula kit for a kind or an operation that it does not have. They do not depend on the values of a call. */
const UNKNOWN_TERM: ReadonlySet<string> = new Set(["#KIND?", "#NAME?"]);
const NO_VALUES = { input: {}, credential: {}, status: 200, body: {} };

/**
 * This function gives the problem of a term with a kind or an operation that the formula kit does not have. It evaluates the
 * term one time with empty records, so it does not see a fault in a branch that this evaluation does not reach.
 */
function termIssues(doc: unknown, what: string): string[] {
  const result: Result = prepare(MACHINE, doc as ApiTerm, { declaredType: "lit" }).evaluate(context({ names: NO_VALUES }));
  return !result.ok && UNKNOWN_TERM.has(result.error.code) ? [`The term of ${what} gives ${result.error.code}: ${result.error.reason ?? "no reason"}`] : [];
}

const isStatus = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 100 && (value as number) <= 599;

function pairIssues(pairs: unknown, where: string, header: boolean, unique: boolean): string[] {
  if (pairs === undefined) return [];
  if (!Array.isArray(pairs)) return [`${where} is not a list.`];
  const issues: string[] = [];
  const seen = new Set<string>();
  pairs.forEach((pair: unknown, index) => {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string" || pair[0] === "") {
      issues.push(`The entry ${index} of ${where} is not a pair of a name and a term.`);
      return;
    }
    const name = pair[0];
    if (header && (!TOKEN.test(name) || name === "__proto__")) issues.push(`The header name ${JSON.stringify(name)} is not a lowercase token.`);
    if (unique && seen.has(name)) issues.push(`The name ${JSON.stringify(name)} occurs more than one time in ${where}.`);
    seen.add(name);
    issues.push(...termIssues(pair[1], `${name} in ${where}`));
  });
  return issues;
}

function authIssues(auth: unknown): string[] {
  if (auth === undefined) return [];
  if (!isRecord(auth)) return ["The authentication is not a record."];
  const issues: string[] = [];
  if (typeof auth["secret"] !== "string" || auth["secret"] === "") issues.push("The authentication has no name of a credential binding.");
  if (auth["schema"] !== undefined) issues.push(...schemaIssues(auth["schema"], "schema of the credential"));
  const has = (key: string): void => {
    if (!Object.hasOwn(auth, key)) issues.push(`The authentication ${String(auth["scheme"])} has no term ${key}.`);
    else issues.push(...termIssues(auth[key], `the ${key} of the authentication`));
  };
  if (auth["scheme"] === "basic") ["user", "password"].forEach(has);
  else if (auth["scheme"] === "bearer") has("token");
  else if (auth["scheme"] === "header") {
    has("value");
    if (typeof auth["header"] !== "string" || !TOKEN.test(auth["header"]) || auth["header"] === "authorization") issues.push("The header of the authentication is not a lowercase token other than authorization.");
    else if (auth["header"] === "content-type") issues.push("The header of the authentication is content-type, which comes from the body.");
  } else issues.push("The scheme of the authentication is not basic, bearer or header.");
  return issues;
}

function errorsIssues(errors: unknown): string[] {
  if (errors === undefined) return [];
  if (!isRecord(errors)) return ["The errors of the service are not a record."];
  const issues: string[] = [];
  const statuses = errors["statuses"];
  if (statuses !== undefined) {
    if (!Array.isArray(statuses)) issues.push("The status rules are not a list.");
    else
      statuses.forEach((rule: unknown, index) => {
        if (!isRecord(rule) || !isStatus(rule["from"]) || !isStatus(rule["to"]) || (rule["from"] as number) > (rule["to"] as number)) {
          issues.push(`The status rule ${index} has no range of HTTP statuses from 100 to 599.`);
        } else {
          if (!isOneOf(KINDS, rule["kind"])) issues.push(`The status rule ${index} has no failure kind.`);
          if (!Object.hasOwn(rule, "reason")) issues.push(`The status rule ${index} has no term reason.`);
          else issues.push(...termIssues(rule["reason"], `the reason of the status rule ${index}`));
        }
      });
  }
  const otherwise = errors["otherwise"];
  if (otherwise !== undefined) {
    if (!isRecord(otherwise) || !isOneOf(KINDS, otherwise["kind"]) || !Object.hasOwn(otherwise, "reason")) issues.push("The rule otherwise has no failure kind or no term reason.");
    else issues.push(...termIssues(otherwise["reason"], "the reason of the rule otherwise"));
  }
  for (const key of ["message", "code"]) if (errors[key] !== undefined) issues.push(...termIssues(errors[key], `the ${key} of the errors`));
  const retry = errors["retry"];
  if (retry !== undefined) {
    const valid =
      isRecord(retry) &&
      typeof retry["header"] === "string" &&
      TOKEN.test(retry["header"]) &&
      Number.isInteger(retry["minMs"]) &&
      (retry["minMs"] as number) >= 0 &&
      Array.isArray(retry["kinds"]) &&
      retry["kinds"].every((kind) => isOneOf(KINDS, kind));
    if (!valid) issues.push("The retry rule has no lowercase header, no wait of 0 or more milliseconds, or a kind that is not a failure kind.");
  }
  return issues;
}

function requestIssues(request: unknown, authHeader: unknown): string[] {
  if (!isRecord(request)) return ["The request is not a record."];
  const issues: string[] = [];
  if (!isOneOf(METHODS, request["method"])) issues.push("The method is not GET, POST, PUT, PATCH or DELETE.");
  if (!Object.hasOwn(request, "path")) issues.push("The request has no term path.");
  else issues.push(...termIssues(request["path"], "the path"));
  issues.push(...pairIssues(request["query"], "the query", false, false));
  issues.push(...pairIssues(request["headers"], "the headers", true, true));
  const headers = Array.isArray(request["headers"]) ? request["headers"] : [];
  for (const pair of headers) {
    if (!Array.isArray(pair) || typeof pair[0] !== "string") continue;
    if (pair[0] === "authorization" || pair[0] === "content-type" || pair[0] === authHeader) issues.push(`The header ${pair[0]} comes from the authentication or from the body, not from the headers.`);
  }
  const body = request["body"];
  if (body !== undefined) {
    if (!isRecord(body) || (body["type"] !== "form" && body["type"] !== "json")) issues.push("The body is not a record with the type form or json.");
    else issues.push(...pairIssues(body["fields"], "the body", false, body["type"] === "json"));
    if (request["method"] === "GET") issues.push("A GET request has no body.");
  }
  return issues;
}

function responseIssues(response: unknown): string[] {
  if (!isRecord(response)) return ["The response is not a record."];
  const issues: string[] = [];
  const ok = response["ok"];
  if (ok !== undefined && !(Array.isArray(ok) && ok.length === 2 && isStatus(ok[0]) && isStatus(ok[1]) && ok[0] <= ok[1])) {
    issues.push("The success range is not a range of HTTP statuses from 100 to 599.");
  }
  const body = response["body"];
  if (body !== undefined && body !== "object" && body !== "json" && body !== "none") issues.push("The body of the response is not object, json or none.");
  if (response["schema"] !== undefined) issues.push(...schemaIssues(response["schema"], "schema of the response"));
  if (response["invalid"] !== undefined) issues.push(...termIssues(response["invalid"], "the reason of an invalid answer"));
  const fields = response["fields"];
  if (!Array.isArray(fields)) return [...issues, "The fields of the response are not a list."];
  const seen = new Set<string>();
  fields.forEach((field: unknown, index) => {
    if (!Array.isArray(field) || field.length < 2 || field.length > 3 || typeof field[0] !== "string" || field[0] === "") {
      issues.push(`The field ${index} of the response is not a name, a term and an optional decoder.`);
      return;
    }
    const name = field[0];
    if (name === "ok" || name === "__proto__") issues.push(`The field name ${name} of the response is reserved.`);
    if (seen.has(name)) issues.push(`The field ${name} occurs more than one time in the response.`);
    seen.add(name);
    if (field.length === 3 && !isOneOf(DECODES, field[2])) issues.push(`The decoder of the field ${name} is not a decoder of the format.`);
    issues.push(...termIssues(field[1], `the field ${name}`));
  });
  return issues;
}

/**
 * This function gives the problems of the structure of an operation document, or an empty list. It compiles each schema
 * and evaluates each term one time with empty records. So a pattern, a `$ref` or an operation that is not valid is a problem
 * here and not at the first call. `buildApiRequest` and `extractApiResponse` throw an error for a document with a problem.
 *
 * A key that the format does not have is not a problem. `apiOperationUnknownKeys` gives these keys.
 */
export function apiOperationIssues(operation: unknown): string[] {
  if (!isRecord(operation)) return ["The operation is not a record."];
  const issues: string[] = [];
  if (operation["format"] !== API_OPERATION_FORMAT) issues.push(`The format is not ${API_OPERATION_FORMAT}.`);
  issues.push(...schemaIssues(operation["input"], "input schema"));
  const service = operation["service"];
  const auth = isRecord(service) && isRecord(service["auth"]) ? service["auth"] : {};
  if (!isRecord(service)) issues.push("The service is not a record.");
  else {
    if (!isOrigin(service["origin"])) issues.push("The origin is not https:// and a lowercase host, with an optional port and no path.");
    issues.push(...authIssues(service["auth"]), ...errorsIssues(service["errors"]));
  }
  issues.push(...requestIssues(operation["request"], auth["scheme"] === "header" ? auth["header"] : undefined), ...responseIssues(operation["response"]));
  return issues;
}

/** The keys of the records of the format, by the path of the record. The path `*` is each entry of a list. */
const KEYS: Readonly<Record<string, readonly string[]>> = {
  "": ["format", "name", "summary", "service", "input", "request", "response"],
  "/service": ["origin", "auth", "errors"],
  "/service/auth": ["scheme", "secret", "user", "password", "token", "header", "value", "schema"],
  "/service/errors": ["statuses", "otherwise", "message", "code", "retry"],
  "/service/errors/statuses/*": ["from", "to", "kind", "reason"],
  "/service/errors/otherwise": ["kind", "reason"],
  "/service/errors/retry": ["header", "minMs", "kinds"],
  "/request": ["method", "path", "query", "headers", "body"],
  "/request/body": ["type", "fields"],
  "/response": ["ok", "body", "schema", "invalid", "fields"],
};

/**
 * This function gives the JSON Pointers of the keys that the format `api-operation/1` does not have, for example
 * `/service/errors/retries`. The two functions of a call ignore such a key, so a misspelled option has no effect. An
 * author of a document tests that the list is empty. The function does not look into the schemas and the terms.
 */
export function apiOperationUnknownKeys(operation: unknown): string[] {
  const unknown: string[] = [];
  const visit = (value: unknown, rule: string, pointer: string): void => {
    if (Array.isArray(value)) {
      value.forEach((entry, index) => visit(entry, `${rule}/*`, `${pointer}/${index}`));
      return;
    }
    const keys = KEYS[rule];
    if (keys === undefined || !isRecord(value)) return;
    for (const [key, child] of Object.entries(value)) {
      const place = `${pointer}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;
      if (keys.includes(key)) visit(child, `${rule}/${key}`, place);
      else unknown.push(place);
    }
  };
  visit(operation, "", "");
  return unknown;
}

// =============================================================================
// The compiled form of an operation
// =============================================================================

/** A JSON Schema as a check: it gives the JSON Pointers and the messages of the problems of a value. */
type SchemaCheck = (value: unknown) => readonly { readonly path: string; readonly message: string }[];

interface Compiled {
  /** The copy of the document that the check read. A change of the document after the first call has no effect. */
  readonly operation: ApiOperation;
  readonly term: (doc: ApiTerm) => Plan;
  readonly input: SchemaCheck;
  readonly credential: SchemaCheck | undefined;
  readonly body: SchemaCheck | undefined;
}

/** The profile of the terms: the standard table, and a record leaves out a field with the error `#N/A`. */
const PROFILE: FormulaProfile = { ...STD_OPS, omit: (error) => error.code === "#N/A" };
const MACHINE = formulaMachine(PROFILE);
const COMPILED = new WeakMap<object, Compiled>();

/** This function gives the draft of a JSON Schema from its `$schema`. Draft 6 is read as draft 7, and each other value as 2020-12. */
function draftOf(schema: Readonly<Record<string, unknown>>): SchemaDraft {
  const uri = typeof schema["$schema"] === "string" ? schema["$schema"] : "";
  if (/draft-0?4\b/.test(uri)) return "4";
  if (/draft-0?[67]\b/.test(uri)) return "7";
  if (uri.includes("2019-09")) return "2019-09";
  return "2020-12";
}

/** This function gives the JSON Pointer of an instance location of the validator. The location is a URI fragment, for example `#/a%20b`. */
function instancePointer(location: string): string {
  const fragment = location.startsWith("#") ? location.slice(1) : location;
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

/** The keywords whose error tells the cause better than the errors of their subschemas: no branch or more than one branch fits. */
const CHOICES = new Set(["anyOf", "oneOf", "contains"]);

/** The limit of the problems of one value in an answer. A long list with one fault in each entry does not make a long answer. */
const MAX_PROBLEMS = 100;

/** This function gives each part of a location above it, from the nearest to the root. */
function* above(location: string): Generator<string> {
  for (let end = location.lastIndexOf("/"); end > 0; end = location.lastIndexOf("/", end - 1)) yield location.slice(0, end);
}

/**
 * This function keeps the errors that tell a cause. An error below `anyOf`, `oneOf` or `contains` goes, because the error of
 * the keyword tells the cause. The error of a `false` subschema goes when an other error tells its place. Then an error goes
 * when an error of its subschema remains, for example the error of `properties` above the error of a `pattern`.
 */
function causes(errors: readonly OutputUnit[]): OutputUnit[] {
  const choices = new Set(errors.filter((error) => CHOICES.has(error.keyword)).map((error) => error.keywordLocation));
  const kept = errors.filter(
    (error) => !(error.keyword === "false" && errors.length > 1) && !(choices.size > 0 && [...above(error.keywordLocation)].some((place) => choices.has(place))),
  );
  // The set of the places above a kept error makes the work linear in the number of errors.
  const covered = new Set<string>();
  for (const error of kept) {
    for (const place of above(error.keywordLocation)) {
      if (covered.has(place)) break;
      covered.add(place);
    }
  }
  return kept.filter((error) => !covered.has(error.keywordLocation));
}

/**
 * This function gives the check of a JSON Schema, by the validator of `@cfworker/json-schema`. The validator gets a copy of
 * the schema, because it adds properties to each object of the schema. With `first`, the check stops at the first error, for
 * a caller that reads only if a value fits. A value that is nested too deep for the stack does not fit.
 */
function schemaCheck(schema: ApiJsonSchema, first = false): SchemaCheck {
  if (schema === true) return () => [];
  if (schema === false) return () => [{ path: "", message: "No value fits the schema false." }];
  const validator = new Validator(jsonCopy(schema) as Schema, draftOf(schema), first);
  return (value) => {
    let result: ReturnType<Validator["validate"]>;
    try {
      result = validator.validate(value);
    } catch (error) {
      if (error instanceof RangeError) return [{ path: "", message: "The value is nested too deep for its schema." }];
      throw error;
    }
    if (result.valid) return [];
    const problems = causes(result.errors);
    const shown = problems.slice(0, MAX_PROBLEMS).map((error) => ({ path: instancePointer(error.instanceLocation), message: error.error }));
    return problems.length > MAX_PROBLEMS ? [...shown, { path: "", message: `There are ${problems.length - MAX_PROBLEMS} more problems.` }] : shown;
  };
}

function compiled(document: ApiOperation): Compiled {
  const cached = COMPILED.get(document);
  if (cached !== undefined) return cached;
  const issues = apiOperationIssues(document);
  if (issues.length > 0) throw new Error(`The operation is not valid: ${issues.join(" ")}`);
  const operation = jsonCopy(document);
  const plans = new Map<ApiTerm, Plan>();
  // A term of an object or a list is a key by its identity, and a bare literal by its value. The root of a term is
  // a position of a term, thus a bare JSON value there is a literal.
  const term = (doc: ApiTerm): Plan => {
    let plan = plans.get(doc);
    if (plan === undefined) {
      plan = prepare(MACHINE, doc, { declaredType: "lit" });
      plans.set(doc, plan);
    }
    return plan;
  };
  const auth = operation.service.auth;
  const result: Compiled = {
    operation,
    term,
    input: schemaCheck(operation.input),
    credential: auth?.schema === undefined ? undefined : schemaCheck(auth.schema),
    body: operation.response.schema === undefined ? undefined : schemaCheck(operation.response.schema, true),
  };
  COMPILED.set(document, result);
  return result;
}

/** The value of a term, `absent` for the error `#N/A`, or the error. */
type Value = { readonly ok: true; readonly value: unknown } | { readonly ok: true; readonly absent: true } | { readonly ok: false; readonly text: string };

function evaluateTerm(c: Compiled, doc: ApiTerm, names: Readonly<Record<string, unknown>>): Value {
  const result: Result = c.term(doc).evaluate(context({ names }));
  if (result.ok) return result.value === undefined ? { ok: true, absent: true } : { ok: true, value: result.value };
  if (result.error.code === "#N/A") return { ok: true, absent: true };
  return { ok: false, text: `${result.error.code}: ${result.error.reason ?? "no reason"}` };
}

// =============================================================================
// Requests
// =============================================================================

const form = (pairs: readonly (readonly [string, string])[]): string => new WEB.URLSearchParams(pairs).toString();

const FORM = "application/x-www-form-urlencoded";
const JSON_TYPE = "application/json";
const SEGMENT = /^(?:[A-Za-z0-9\-._~!$&'()*+,;=:@]|%[0-9A-Fa-f]{2})*$/;
const HEADER_VALUE = /^[\t\x20-\x7e\x80-\xff]*$/;

class BuildError extends Error {
  readonly kind: ApiBuildFailure["kind"];
  readonly errors: readonly string[];

  constructor(kind: ApiBuildFailure["kind"], errors: readonly string[]) {
    super(errors.join(" "));
    this.kind = kind;
    this.errors = errors;
  }
}

function needValue(c: Compiled, doc: ApiTerm, names: Readonly<Record<string, unknown>>, what: string): unknown {
  const value = evaluateTerm(c, doc, names);
  if (!value.ok) throw new BuildError("operation", [`The term of ${what} gives ${value.text}`]);
  if ("absent" in value) throw new BuildError("operation", [`The term of ${what} gives no value.`]);
  return value.value;
}

function needText(c: Compiled, doc: ApiTerm, names: Readonly<Record<string, unknown>>, what: string): string {
  const value = needValue(c, doc, names, what);
  if (typeof value !== "string") throw new BuildError("operation", [`The term of ${what} gives no text.`]);
  return value;
}

/** This function gives the text of a value of a form, a query or a header, or `undefined` for no value. */
function scalarText(value: unknown, what: string): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return String(value);
  throw new BuildError("operation", [`The term of ${what} gives a value that is not a text, a finite number or a truth value.`]);
}

function pairsOf(c: Compiled, pairs: readonly ApiPair[] | undefined, names: Readonly<Record<string, unknown>>, where: string): [string, string][] {
  const out: [string, string][] = [];
  for (const [name, doc] of pairs ?? []) {
    const value = evaluateTerm(c, doc, names);
    if (!value.ok) throw new BuildError("operation", [`The term of ${name} in ${where} gives ${value.text}`]);
    if ("absent" in value) continue;
    const text = scalarText(value.value, `${name} in ${where}`);
    if (text !== undefined) out.push([name, text]);
  }
  return out;
}

function jsonBody(c: Compiled, pairs: readonly ApiPair[], names: Readonly<Record<string, unknown>>): string {
  // A record with no prototype keeps the key __proto__ as a plain key.
  const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [name, doc] of pairs) {
    const value = evaluateTerm(c, doc, names);
    if (!value.ok) throw new BuildError("operation", [`The term of ${name} in the body gives ${value.text}`]);
    if (!("absent" in value)) out[name] = value.value;
  }
  return JSON.stringify(out, (_key, value: unknown) => {
    // `JSON.stringify` writes such a number as `null`, and the service then reads another value.
    if (typeof value === "number" && !Number.isFinite(value)) throw new BuildError("operation", ["The body has a number that is not finite, and JSON cannot hold it."]);
    return value;
  });
}

function authHeader(c: Compiled, auth: ApiAuth, names: Readonly<Record<string, unknown>>): [string, string] {
  switch (auth.scheme) {
    case "basic": {
      const user = needText(c, auth.user, names, "the user of the authentication");
      const password = needText(c, auth.password, names, "the password of the authentication");
      if (user.includes(":")) throw new BuildError("credential", ["The user of the Basic authentication has a colon."]);
      return ["authorization", `Basic ${encodeBase64(new WEB.TextEncoder().encode(`${user}:${password}`))}`];
    }
    case "bearer":
      return ["authorization", `Bearer ${needText(c, auth.token, names, "the token of the authentication")}`];
    case "header":
      return [auth.header, needText(c, auth.value, names, "the value of the authentication")];
  }
}

function credentialOf(c: Compiled, auth: ApiAuth, credentials: Readonly<Record<string, unknown>>): unknown {
  const credential = Object.hasOwn(credentials, auth.secret) ? credentials[auth.secret] : undefined;
  if (credential === undefined || credential === null) throw new BuildError("credential", [`No credential has the binding ${auth.secret}.`]);
  // The problems give only the paths, never a value: a value can be a secret.
  const problems = c.credential?.(credential) ?? [];
  if (problems.length > 0) {
    throw new BuildError(
      "credential",
      problems.map((problem) => `The credential ${auth.secret} does not fit its schema${problem.path === "" ? "" : ` at ${problem.path}`}.`),
    );
  }
  return credential;
}

function pathOf(c: Compiled, request: ApiRequestSpec, names: Readonly<Record<string, unknown>>): string {
  const path = needText(c, request.path, names, "the path");
  const segments = path.split("/").slice(1);
  if (!path.startsWith("/") || segments.some((segment) => segment === "." || segment === ".." || !SEGMENT.test(segment))) {
    throw new BuildError("operation", ["The path is not a slash and segments of RFC 3986 with no dot segment."]);
  }
  return path;
}

function buildOrThrow(c: Compiled, input: unknown, credentials: Readonly<Record<string, unknown>>): ApiRequest {
  const problems = c.input(input);
  if (problems.length > 0) throw new BuildError("input", problems.map((problem) => (problem.path === "" ? problem.message : `${problem.path}: ${problem.message}`)));
  const { operation } = c;
  const auth = operation.service.auth;
  const names: Record<string, unknown> = { input };
  if (auth !== undefined) names["credential"] = credentialOf(c, auth, credentials);
  const { request } = operation;
  const query = pairsOf(c, request.query, names, "the query");
  const search = query.length === 0 ? "" : `?${form(query)}`;
  const url = `${operation.service.origin}${pathOf(c, request, names)}${search}`;
  const headers: Record<string, string> = {};
  const entries: [string, string][] = [];
  if (auth !== undefined) entries.push(authHeader(c, auth, names));
  entries.push(...pairsOf(c, request.headers, names, "the headers"));
  let body: string | undefined;
  if (request.body !== undefined) {
    const isForm = request.body.type === "form";
    body = isForm ? form(pairsOf(c, request.body.fields, names, "the body")) : jsonBody(c, request.body.fields, names);
    entries.push(["content-type", isForm ? FORM : JSON_TYPE]);
  }
  for (const [name, value] of entries) {
    if (!HEADER_VALUE.test(value)) throw new BuildError("operation", [`The value of the header ${name} has a character that a header cannot have.`]);
    headers[name] = value;
  }
  return body === undefined ? { url, method: request.method, headers } : { url, method: request.method, headers, body };
}

/**
 * This function gives the request of one call of an operation. It checks the input against the input schema and
 * the credential against its schema, then it evaluates the terms. It does not send the request.
 *
 * @param operation - The operation document. A document with a problem of its structure makes the function throw. The first
 *   call keeps a copy of the document, so a later change of the same object has no effect. Make a new object for a change.
 * @param input - The input of the call. The terms read it as the name `input`.
 * @param credentials - The credential records by the name of their binding. The terms read the record of the
 *   binding of the authentication as the name `credential`.
 * @returns The request, or a failure of the kind `input`, `credential` or `operation`.
 */
export function buildApiRequest(operation: ApiOperation, input: unknown, credentials: Readonly<Record<string, unknown>> = {}): ApiBuild {
  const c = compiled(operation);
  try {
    return { ok: true, request: buildOrThrow(c, input, credentials) };
  } catch (error) {
    if (error instanceof BuildError) return { ok: false, kind: error.kind, errors: error.errors };
    throw error;
  }
}

// =============================================================================
// Responses
// =============================================================================

/** This function gives the JSON body of a text in the form of the operation, or `undefined`. */
function parseBody(text: string, form: "object" | "json" | "none"): unknown {
  if (form === "none") return undefined;
  try {
    const value: unknown = JSON.parse(text);
    return form === "json" || isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function decode(value: unknown, decoder: ApiDecode): unknown {
  switch (decoder) {
    case "any":
      return value === null ? undefined : value;
    case "text":
      return typeof value === "string" && value !== "" ? value : undefined;
    case "integer":
      return Number.isInteger(value) ? value : undefined;
    case "count":
      if (typeof value === "string" && /^\d+$/.test(value)) return Number.isSafeInteger(Number(value)) ? Number(value) : undefined;
      return Number.isInteger(value) && (value as number) >= 0 ? value : undefined;
    case "number":
      return typeof value === "number" && Number.isFinite(value) ? value : undefined;
    case "bool":
      return typeof value === "boolean" ? value : undefined;
    case "date": {
      const at = typeof value === "string" ? Date.parse(value) : Number.NaN;
      return Number.isFinite(at) ? at : undefined;
    }
  }
}

/** This function gives the decoded value of an optional term, or `undefined` for no value or an error. */
function optional(c: Compiled, doc: ApiTerm | undefined, names: Readonly<Record<string, unknown>>, decoder: ApiDecode): unknown {
  if (doc === undefined) return undefined;
  const value = evaluateTerm(c, doc, names);
  return value.ok && !("absent" in value) ? decode(value.value, decoder) : undefined;
}

/** This function gives the text of a reason term. A term that gives no text gives a reason that tells it. */
function reasonOf(c: Compiled, doc: ApiTerm, names: Readonly<Record<string, unknown>>): string {
  const value = evaluateTerm(c, doc, names);
  if (value.ok && !("absent" in value) && typeof value.value === "string") return value.value;
  return `The reason term of the operation gives ${value.ok ? "no text." : value.text}`;
}

/** The longest wait of a failure, in milliseconds. `setTimeout` holds no larger number. */
const MAX_WAIT_MS = 2_147_483_647;
const HTTP_DATE = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/;

/** This function gives the time of an HTTP date of RFC 9110 in its preferred form, or `NaN`. */
const httpDate = (text: string): number => (HTTP_DATE.test(text) ? Date.parse(text) : Number.NaN);

function retryAfter(errors: ApiErrors | undefined, kind: ApiFailureKind, response: ApiResponse): number | undefined {
  const retry = errors?.retry;
  if (retry === undefined || !retry.kinds.includes(kind)) return undefined;
  const value = response.headers?.get(retry.header)?.trim() ?? "";
  if (/^\d+$/.test(value)) return Math.min(Math.max(Number(value) * 1000, retry.minMs), Math.max(MAX_WAIT_MS, retry.minMs));
  // The date of the answer comes from the same clock as the date of the wait, so the difference needs no local clock.
  const wait = httpDate(value) - httpDate(response.headers?.get("date")?.trim() ?? "");
  return Number.isNaN(wait) ? retry.minMs : Math.min(Math.max(wait, retry.minMs), Math.max(MAX_WAIT_MS, retry.minMs));
}

function failure(kind: ApiFailureKind, response: ApiResponse, errors: ApiErrors | undefined, reason: string, message?: unknown, code?: unknown): ApiFailure {
  const wait = retryAfter(errors, kind, response);
  return {
    ok: false,
    kind,
    status: response.status,
    errors: [typeof message === "string" ? message : reason],
    ...(code === undefined ? {} : { code: code as number }),
    ...(wait === undefined ? {} : { retryAfterMs: wait }),
  };
}

/**
 * This function reads the answer of one call of an operation into a success or a failure. It does not throw for
 * an answer. A document with a problem of its structure makes it throw.
 *
 * - A status outside the success range gives a failure of the kind of the first status rule that holds it.
 * - A body of a success that is not JSON, or does not fit the schema, gives a failure of the kind `server`.
 * - A field term that gives an error other than `#N/A` gives a failure of the kind `server`. The answer then has a
 *   value that the term cannot read, and the schema did not refuse it.
 */
export function extractApiResponse(operation: ApiOperation, response: ApiResponse): ApiRead {
  const c = compiled(operation);
  const spec = c.operation.response;
  const errors = c.operation.service.errors;
  const form = spec.body ?? "object";
  const body = parseBody(response.text, form);
  const names = { status: response.status, body };
  const [from, to] = spec.ok ?? [200, 299];
  if (response.status < from || response.status > to) {
    const rule = errors?.statuses?.find((each) => response.status >= each.from && response.status <= each.to) ?? errors?.otherwise;
    const kind = rule?.kind ?? "server";
    const reason = rule === undefined ? `The service gave HTTP ${response.status}.` : reasonOf(c, rule.reason, names);
    return failure(kind, response, errors, reason, optional(c, errors?.message, names, "text"), optional(c, errors?.code, names, "integer"));
  }
  const invalid = (): ApiFailure => failure("server", response, errors, spec.invalid === undefined ? "The answer does not fit the operation." : reasonOf(c, spec.invalid, names));
  if (form !== "none" && body === undefined) return invalid();
  if (c.body !== undefined && c.body(body).length > 0) return invalid();
  const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [name, doc, decoder] of spec.fields) {
    const value = evaluateTerm(c, doc, names);
    if (!value.ok) return failure("server", response, errors, `The field ${name} of the answer gives ${value.text}`);
    if ("absent" in value) continue;
    const decoded = decode(value.value, decoder ?? "any");
    if (decoded !== undefined) out[name] = decoded;
  }
  return { ok: true, ...out };
}
