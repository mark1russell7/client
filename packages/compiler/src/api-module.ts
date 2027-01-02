/**
 * The procedures of an HTTP API operation (the format `api-operation/1`), as a module of their own:
 *
 * - `api.issues` checks a document.
 * - `api.build` makes the request of an operation.
 * - `api.read` reads the answer of an operation.
 *
 * No procedure makes a network call. The caller sends the request and gives the answer. A credential is a field of
 * the input of `api.build`, and it is in the headers of the output. No span, metric or log record holds it.
 */

import { z } from "zod";
import {
  PROCEDURE_REGISTRY,
  PURE_EFFECTS,
  createProcedure,
  registerModules,
  type AnyProcedure,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client/browser";
import {
  apiOperationIssues,
  apiOperationUnknownKeys,
  buildApiRequest,
  extractApiResponse,
  type ApiBuild,
  type ApiOperation,
  type ApiRead,
} from "./api.js";

/** The input of `api.issues`. */
export interface ApiIssuesInput {
  operation: unknown;
}

/** The output of `api.issues`. */
export interface ApiIssuesOutput {
  ok: boolean;
  issues: string[];
  unknownKeys: string[];
}

/** The input of `api.build`. */
export interface ApiBuildInput {
  operation: unknown;
  input?: unknown;
  credentials?: Record<string, unknown> | undefined;
}

/** The input of `api.read`. */
export interface ApiReadInput {
  operation: unknown;
  status: number;
  text: string;
  headers?: Record<string, string> | undefined;
}

const OperationField = z.record(z.string(), z.unknown()).describe("The document of the operation, in the format api-operation/1");

/** The schema of the input of `api.issues`. */
export const ApiIssuesInputSchema: z.ZodType<ApiIssuesInput> = z.object({
  operation: z.unknown().describe("The value that the check reads as a document of the format api-operation/1"),
}) as z.ZodType<ApiIssuesInput>;

/** The schema of the output of `api.issues`. */
export const ApiIssuesOutputSchema: z.ZodType<ApiIssuesOutput> = z.object({
  ok: z.boolean().describe("True when the document has no issue"),
  issues: z.array(z.string()).describe("Each issue as one text: the place and the rule"),
  unknownKeys: z.array(z.string()).describe("The place of each key that the format does not have. An unknown key is not an issue."),
});

/** The schema of the input of `api.build`. */
export const ApiBuildInputSchema: z.ZodType<ApiBuildInput> = z.object({
  operation: OperationField,
  input: z.unknown().optional().describe("The input of the operation. Its input schema checks it."),
  credentials: z.record(z.string(), z.unknown()).optional().describe("The credential records by the name of their binding. No signal shows them."),
}) as z.ZodType<ApiBuildInput>;

/** The schema of the output of `api.build`. */
export const ApiBuildOutputSchema: z.ZodType<ApiBuild> = z.union([
  z.object({
    ok: z.literal(true),
    request: z.object({
      url: z.string().describe("The full URL with its query"),
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
      headers: z.record(z.string(), z.string()).describe("The headers. They hold the credentials."),
      body: z.string().optional(),
    }),
  }),
  z.object({
    ok: z.literal(false),
    kind: z.enum(["input", "credential", "operation"]).describe("The part that gives the failure"),
    errors: z.array(z.string()),
  }),
]) as z.ZodType<ApiBuild>;

/** The schema of the input of `api.read`. */
export const ApiReadInputSchema: z.ZodType<ApiReadInput> = z.object({
  operation: OperationField,
  status: z.number().int().min(0).max(999).describe("The HTTP status of the answer"),
  text: z.string().describe("The body of the answer as text"),
  headers: z.record(z.string(), z.string()).optional().describe("The headers of the answer. The case of a name does not matter."),
}) as z.ZodType<ApiReadInput>;

/** The schema of the output of `api.read`. */
export const ApiReadOutputSchema: z.ZodType<ApiRead> = z.union([
  z.object({
    ok: z.literal(false),
    kind: z.enum(["network", "timeout", "server", "rate-limited", "auth", "refused"]).describe("The kind of the failure"),
    status: z.number(),
    errors: z.array(z.string()),
    code: z.number().optional(),
    retryAfterMs: z.number().optional().describe("The shortest wait before the same request goes again"),
  }),
  z.looseObject({ ok: z.literal(true) }),
]) as z.ZodType<ApiRead>;

/** This function gives the operation of an input. A document with an issue is not valid input. */
function operationOf(document: unknown): ApiOperation {
  const issues = apiOperationIssues(document);
  if (issues.length > 0) {
    throw Object.assign(new Error(`The document is not a correct api-operation/1 document: ${issues.join(" ")}`), { code: "VALIDATION_ERROR" });
  }
  return document as ApiOperation;
}

/** The headers of an answer, with names in any case. */
function headersOf(record: Readonly<Record<string, string>>): { get(name: string): string | null } {
  const values = new Map(Object.entries(record).map(([name, value]) => [name.toLowerCase(), value]));
  return { get: (name) => values.get(name.toLowerCase()) ?? null };
}

const TAGS = ["compiler", "api"];

const issuesProcedure = createProcedure()
  .path(["api", "issues"])
  .input(ApiIssuesInputSchema)
  .output(ApiIssuesOutputSchema)
  .meta({ description: "Check a document of an HTTP API operation (api-operation/1)", tags: TAGS, effects: PURE_EFFECTS, args: [], shorts: {}, output: "json" })
  .handler(async ({ operation }: ApiIssuesInput): Promise<ApiIssuesOutput> => {
    const issues = apiOperationIssues(operation);
    return { ok: issues.length === 0, issues, unknownKeys: issues.length === 0 ? apiOperationUnknownKeys(operation) : [] };
  })
  .build();

const buildProcedure = createProcedure()
  .path(["api", "build"])
  .input(ApiBuildInputSchema)
  .output(ApiBuildOutputSchema)
  .meta({ description: "Make the HTTP request of an API operation. No network call starts.", tags: TAGS, effects: PURE_EFFECTS, args: [], shorts: {}, output: "json" })
  .handler(async ({ operation, input, credentials }: ApiBuildInput): Promise<ApiBuild> => buildApiRequest(operationOf(operation), input, credentials))
  .build();

const readProcedure = createProcedure()
  .path(["api", "read"])
  .input(ApiReadInputSchema)
  .output(ApiReadOutputSchema)
  .meta({ description: "Read the HTTP answer of an API operation: its fields, or a failure with its kind", tags: TAGS, effects: PURE_EFFECTS, args: [], shorts: {}, output: "json" })
  .handler(
    async ({ operation, status, text, headers }: ApiReadInput): Promise<ApiRead> =>
      extractApiResponse(operationOf(operation), { status, text, ...(headers === undefined ? {} : { headers: headersOf(headers) }) }),
  )
  .build();

/** The module of the API operations, for `createRegistry()`: `api.issues`, `api.build` and `api.read`. */
export const apiModule: ProcedureModule = {
  name: "@procedures/compiler/api",
  procedures: [issuesProcedure as AnyProcedure, buildProcedure as AnyProcedure, readProcedure as AnyProcedure],
};

export default apiModule;

/** This function registers the procedures of the API operations in a registry. The default is the global registry. */
export function registerApiProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [apiModule]);
}
