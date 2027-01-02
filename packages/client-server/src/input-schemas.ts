/**
 * Input schemas of the `server.*` and `manifest.*` procedures of the peer package.
 *
 * Before, these procedures used pass-through schemas: `mark server create --help` listed no
 * options, and a port such as "abc" reached the handler. Each schema now validates its input,
 * and the CLI help shows the fields. The schemas of `server.start`, `server.stop` and
 * `server.status` are in `@procedures/server`.
 *
 * Each schema is built at its first use, so the import of the peer builds none.
 */

import * as z from "zod";
import { lazySchema, type ZodLikeSchema } from "@procedures/client";
import type {
  HttpTransportConfig,
  LocalTransportConfig,
  ManifestGenerateInput,
  ServerConnectInput,
  ServerCreateInput,
  ServerDisconnectInput,
  WebSocketTransportConfig,
} from "./types.js";
import type { ServerCallInput } from "./procedures/server.call.js";
import type { ServerConnectionsInput } from "./procedures/server.connections.js";

/** The port 0 gives a free port. */
const port = () => z.number().int().min(0).max(65535);

/** One schema for each field of a type. A field that only the type has, or only the schema, is a type error. */
type FieldsOf<T> = Record<keyof T, z.ZodType>;

// The objects are strict: an unknown key is an error. Before, zod removed it, so `{ tokn: "x" }` started a peer with no token
const httpTransport = () => z.strictObject({
  type: z.literal("http"),
  port: port().optional(),
  host: z.string().min(1).optional(),
  basePath: z.string().optional(),
  cors: z.boolean().optional(),
  corsOrigins: z.array(z.string()).optional(),
  urlStrategy: z.enum(["rest", "rpc"]).optional(),
  token: z.string().min(1).optional(),
  bodyLimit: z.number().int().positive().optional(),
} satisfies FieldsOf<HttpTransportConfig>);

const webSocketTransport = () => z.strictObject({
  type: z.literal("websocket"),
  port: port().optional(),
  host: z.string().min(1).optional(),
  path: z.string().optional(),
  origins: z.array(z.string()).optional(),
  token: z.string().min(1).optional(),
} satisfies FieldsOf<WebSocketTransportConfig>);

const localTransport = () => z.strictObject({ type: z.literal("local") } satisfies FieldsOf<LocalTransportConfig>);

export const serverCreateInputSchema: ZodLikeSchema<ServerCreateInput> = lazySchema(() => z.strictObject({
    transports: z
      .array(z.discriminatedUnion("type", [httpTransport(), webSocketTransport(), localTransport()]))
      .optional()
      .describe("The transports to start (default: HTTP on port 3000). The port 0 gives a free port"),
    autoRegister: z.boolean().optional().describe("Serve every procedure of the registry (default: true)"),
    token: z.string().min(1).optional().describe("A secret that every request must send"),
    expose: z
      .array(z.string().min(1))
      .optional()
      .describe("The procedures to serve: exact keys (git.status) or prefixes (git.*). Default: every procedure"),
  } satisfies FieldsOf<ServerCreateInput>));

export const serverConnectInputSchema: ZodLikeSchema<ServerConnectInput> = lazySchema(() => z.strictObject({
    address: z.string().min(1).describe("The address of the remote peer"),
    transport: z.enum(["http", "websocket", "local"]).optional().describe("The transport to use"),
    timeout: z.number().int().positive().optional().describe("The connection timeout in milliseconds (default: 10 seconds)"),
    token: z.string().min(1).optional().describe("The secret of a peer with a token"),
  } satisfies FieldsOf<ServerConnectInput>));

export const serverDisconnectInputSchema: ZodLikeSchema<ServerDisconnectInput> = lazySchema(() => z.object({
    connectionId: z.string().min(1).describe("The connection id from server connect"),
  }));

export const serverCallInputSchema: ZodLikeSchema<ServerCallInput> = lazySchema(() => z
    .strictObject({
      connectionId: z.string().min(1).optional().describe("The connection id from server connect"),
      address: z.string().min(1).optional().describe("The address of a peer, for a one-time connection"),
      token: z.string().min(1).optional().describe("The secret of the peer at the address"),
      path: z
        .union([z.string().min(1), z.array(z.string().min(1)).min(1)])
        .describe("The procedure path on the peer: dot-separated text or a list"),
      input: z.unknown().optional().describe("The input of the remote procedure"),
    } satisfies FieldsOf<ServerCallInput>)
    .refine((input) => input.connectionId !== undefined || input.address !== undefined, {
      message: "Give connectionId or address",
    })
    // The token of a connection is the token that server.connect got
    .refine((input) => input.token === undefined || (input.address !== undefined && input.connectionId === undefined), {
      message: "Give token only with address",
      path: ["token"],
    }));

export const serverConnectionsInputSchema: ZodLikeSchema<ServerConnectionsInput> = lazySchema(() => z.object({}));

export const manifestGenerateInputSchema: ZodLikeSchema<ManifestGenerateInput> = lazySchema(() => z.object({
    formats: z.array(z.enum(["json", "typescript"])).optional().describe("The manifest formats (default: json)"),
    namespace: z.array(z.string()).optional().describe("Only the procedures under this path"),
    outputDir: z.string().optional().describe("The folder for the manifest files"),
  }));
