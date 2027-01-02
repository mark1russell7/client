/**
 * MCP Server Transport
 *
 * Implements ServerTransport interface for MCP protocol.
 * Maps PROCEDURE_REGISTRY to MCP tools.
 */

import { Server as McpServer } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
  type CallToolResult,
  type Request,
  type ServerNotification,
  type Task,
} from "@modelcontextprotocol/sdk/types.js";
import type { RequestTaskStore } from "@modelcontextprotocol/sdk/shared/protocol.js";
import type { Transport as SdkTransport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  ServerTransport,
  ProcedureRegistry,
  RequestHandler,
  Credentials,
  Elicit,
  ElicitMode,
  ElicitRequest,
  ElicitResult,
  ElicitOptions,
  Principal,
  ReportProgress,
  Logger,
} from "@procedures/client";
import { HIDDEN_ERROR_MESSAGE, HandleScope, LOCAL_CREDENTIALS, NARROWING_METADATA_KEY, PROCEDURE_REGISTRY, addNarrowing, isUnboundedStream, pathToKey, pathToMethod, createElicit, elicitWithPolicy, hasPrivateMessage, lastResortError, PRIVATE_MESSAGE_METADATA_KEY, requestCredentials, retryableOf, telemetryErrorOf, writeLog, type UntrustedText } from "@procedures/client";
import { toToolDefinition, type McpTool } from "@procedures/mcp";
import { errorMessage } from "@mark1russell7/text";
import { truncate } from "@mark1russell7/text/length";
import { jsonText, toText } from "../json.js";
import { limitOf } from "../limits.js";
import { log, warnOf } from "../log.js";
import type { McpServerTransportOptions, McpServerTransportState, McpTextBlock, McpToolContent } from "../types.js";
import { createStdioTransport } from "./stdio.js";
import { createSseTransport } from "./sse.js";
import { DEFAULT_SERVER_NAME, DEFAULT_SERVER_VERSION } from "../server-config.js";
import { createHttpTransport, requestCredentialsOf, type McpHttpTransport } from "./http.js";
import { optionalMs } from "@procedures/client";
import { createPrinter } from "@mark1russell7/text/print";
import { createUntrustedEnvelopes, untrustedTagOf, type UntrustedEnvelopes } from "../untrusted.js";
import { separateUntrusted } from "./untrusted-sites.js";
import { taskStoreOf, taskSupportOn, withTaskSupport, type McpTaskStore } from "../tasks.js";
import { SEARCH_LISTING_NAMES, callTarget, describeToolResult, searchListingTools, searchToolsResult, toolNotFound } from "./search-listing.js";
import { MAX_STREAM_BLOCKS, MAX_STREAM_BYTES, createStreamBlocks } from "./stream-blocks.js";
import { ToolList } from "./tool-list.js";

export { distinctTools, namedTools } from "./tool-list.js";

/** The time that the face waits for the answer of the person, when the question gives no time. */
export const DEFAULT_ELICIT_TIMEOUT_MS = 300_000;

/** The parts of the request handler context of the SDK that a tool call uses. */
interface CallExtra {
  signal: AbortSignal;
  requestId: string | number;
  /** The session of the request: undefined for a face without sessions (stdio, an SDK transport) */
  sessionId?: string | undefined;
  _meta?: { progressToken?: string | number | undefined; readonly [key: string]: unknown } | undefined;
  sendNotification: (notification: ServerNotification) => Promise<void>;
  /** The HTTP request of the message: present only for a network transport (Streamable HTTP) */
  requestInfo?: { headers: Record<string, string | string[] | undefined>; url?: URL | undefined } | undefined;
  /** The auth info of the HTTP request: the Streamable HTTP face puts the admitted credentials of the request in it (CLI-2b) */
  authInfo?: { readonly extra?: Record<string, unknown> | undefined } | undefined;
  /** The task store of the request, when the server has tasks (CLI-35) */
  taskStore?: RequestTaskStore | undefined;
  /** The time to keep the task that the client asked for */
  taskRequestedTtl?: number | null | undefined;
}

/** The capability of a server with tasks (MCP 2025-11-25): list, cancel, and tools/call as a task. */
const TASKS_CAPABILITY = { list: {}, cancel: {}, requests: { tools: { call: {} } } };

/** The status message of a task for a progress: only counts, so no text of the work leaves its envelopes. */
function progressMessage(progress: number, total: number | undefined): string {
  return `${String(progress)}${total === undefined ? "" : ` of ${String(total)}`} done`;
}

/**
 * The credentials of a tool call. A call that came over the network has the bearer token, the
 * cookies, the headers and the query of its HTTP request (CLI-10). A call of the Streamable HTTP
 * endpoint of this package also has the connection of its socket (CLI-71). A call of an SDK
 * transport of the application has no connection, for example a call of the legacy SSE transport
 * of the SDK. The SDK gives only the headers and the URL of its request.
 *
 * A call of a local face without an HTTP request has the local marker (CLI-1). The local faces
 * are stdio, whose peer is the parent process, and a given SDK transport, for example the
 * in-memory transport. A session of Streamable HTTP is never local: without its HTTP request, the
 * call presents no credentials. The face admitted the HTTP request of a call one time (CLI-2b):
 * then the call has the admitted credentials of that request, and the server does not run its
 * checks again.
 */
function callCredentials(extra: CallExtra, localFace: boolean): Credentials {
  const fromRequest = requestCredentialsOf(extra.authInfo);
  if (fromRequest) return fromRequest;
  const info = extra.requestInfo;
  if (info) return requestCredentials({ headers: info.headers, url: info.url ? `${info.url.pathname}${info.url.search}` : undefined });
  return localFace ? LOCAL_CREDENTIALS : {};
}

/**
 * The narrowing key of a tool call (CLI-30): the key `procedure-narrowing` of the `_meta` of the
 * request, and the `Procedure-Narrowing` header of a call over Streamable HTTP. They are two
 * sources, and no source replaces the other. The server applies each one, so each one can only
 * make the capability of the call narrower.
 */
function callNarrowing(extra: CallExtra): unknown {
  const meta = extra._meta;
  const fromMeta = meta !== undefined && Object.hasOwn(meta, NARROWING_METADATA_KEY) ? meta[NARROWING_METADATA_KEY] : undefined;
  return addNarrowing(fromMeta, extra.requestInfo?.headers[NARROWING_METADATA_KEY]);
}

/** The most characters of the message of a progress notification. */
const MAX_PROGRESS_MESSAGE = 1_000;

/** The message of a progress notification, cut between two characters. */
function shortMessage(message: string): string {
  return truncate(message, MAX_PROGRESS_MESSAGE, { boundary: "code-point" });
}

/**
 * The trace context of a tool call (roadmap item C10 of otel-ts): the keys `traceparent`,
 * `tracestate` and `baggage` of the `_meta` of the request, as the MCP specification gives
 * them, or else the headers of a call over Streamable HTTP. The `tracestate` belongs to its
 * `traceparent`, so the two come from one source. The server makes the remote span of
 * the trace the parent of the call. It uses the baggage only from a trusted caller.
 */
function callTraceContext(extra: CallExtra): Record<string, string> {
  const meta = extra._meta;
  const headers = extra.requestInfo?.headers;
  const fromMeta = (key: string): unknown => (meta !== undefined && Object.hasOwn(meta, key) ? meta[key] : undefined);
  const trace = typeof fromMeta("traceparent") === "string" ? fromMeta : (key: string): unknown => headers?.[key];
  const baggage = fromMeta("baggage");
  const found = {
    traceparent: trace("traceparent"),
    tracestate: trace("tracestate"),
    baggage: typeof baggage === "string" ? baggage : headers?.["baggage"],
  };
  return Object.fromEntries(Object.entries(found).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/**
 * The `_meta` of the error of a stream: its code and its retryable flag, as the error line of
 * NDJSON and the error frame of WebSocket give them (CLI-48). A code that is not a string gives `HANDLER_ERROR`.
 * `items` is the count of the items before the error. An error without a flag gets the flag of its
 * code before the first item (CLI-68). After the first item, it gets false: a retry can send the
 * items again (CLI-58, `retryableOf`, `WIRE-PROTOCOL.md`, section "Error codes").
 */
function streamErrorMeta(error: unknown, items: number): { code: string; retryable: boolean; privateMessage?: true } {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return { code: typeof code === "string" ? code : "HANDLER_ERROR", retryable: retryableOf(error, items), ...(hasPrivateMessage(error) ? { privateMessage: true } : {}) };
}

/**
 * The structured content of a result: the result as JSON, when it is an object. JSON drops
 * what JSON cannot show (a function, `undefined`) and turns a class instance into its JSON form
 * (an ObjectId into its hex text), as the text block does.
 */
function structuredContentOf(value: unknown): Record<string, unknown> | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  try {
    const json = JSON.parse(jsonText(value, "compact") ?? "null") as unknown;
    return json !== null && typeof json === "object" && !Array.isArray(json) ? (json as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** The result of a tool whose work is done, but whose value has no JSON form (a cycle, for example). */
const NO_JSON_RESULT: CallToolResult = {
  content: [{ type: "text", text: "The tool did its work, but the server cannot write its result as JSON. A second call does the work again." }],
  isError: true,
  _meta: { code: "INTERNAL_ERROR", retryable: false },
};

/** This function generates a unique request id. */
function generateRequestId(): string {
  return `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * The Streamable HTTP endpoint of each started transport. The stop parts of `mcpFace()` read it,
 * for the stop of the intake (CLI-72). The root of the package does not export it.
 */
const httpEndpoints = new WeakMap<McpServerTransport, McpHttpTransport>();

/** This function gives the Streamable HTTP endpoint of a started transport, else undefined. Only the face of this package uses it. */
export function httpEndpointOf(transport: McpServerTransport): McpHttpTransport | undefined {
  return httpEndpoints.get(transport);
}

/**
 * MCP Server Transport
 *
 * Implements the ServerTransport interface for MCP (Model Context Protocol).
 * Maps procedures from PROCEDURE_REGISTRY to MCP tools, handling:
 * - ListToolsRequest: Returns all registered procedures as tools
 * - CallToolRequest: Executes the corresponding procedure
 *
 * @example
 * ```typescript
 * const server = new ProcedureServer({ autoRegister: true });
 * const mcpTransport = new McpServerTransport(server, {
 *   transport: "stdio",
 *   serverInfo: { name: "my-server", version: "1.0.0" }
 * });
 * server.addTransport(mcpTransport);
 * await server.start();
 * ```
 */
export class McpServerTransport implements ServerTransport {
  readonly name = "mcp";

  private mcpServer: McpServer;
  /** The handler of the calls: a server, or the handler of a face of a procedures host (CLI-7). */
  private server: RequestHandler;
  private registry: ProcedureRegistry;
  private options: Required<Pick<McpServerTransportOptions, "transport" | "serverInfo">> &
    McpServerTransportOptions;
  private running = false;
  /** The tools by their names. The list follows the registry while the transport runs. */
  private readonly tools: ToolList;
  /** The tool list that the clients know: another list sends list_changed */
  private announced = "";
  /** The start or the stop in progress: a second caller gets the same promise */
  private starting: Promise<void> | undefined;
  private stopping: Promise<void> | undefined;
  private registerListener: ((procedure: unknown) => void) | undefined;
  private unregisterListener: ((procedure: unknown) => void) | undefined;
  /** The Streamable HTTP transport and its URL, when the transport is "http" (R26) */
  private http: McpHttpTransport | undefined;
  /** The MCP servers of the sessions of the Streamable HTTP transport */
  private readonly sessionServers = new Set<McpServer>();
  /** The handle scope of each SDK server: the local face, and each session of Streamable HTTP. */
  private readonly handleScopes = new Map<McpServer, HandleScope>();
  /** The ends of handle scopes in progress: the stop waits for them */
  private readonly handleEnds = new Set<Promise<void>>();
  /** The tasks of the local face whose work runs: the close of its client cancels them */
  private readonly localTasks = new Set<string>();
  private httpUrl: string | undefined;
  /** A pending list_changed notification: a burst of registrations sends one */
  private listChangedTimer: ReturnType<typeof setTimeout> | undefined;
  /** The limits of a stream that can run without an end, the time in milliseconds (R15) */
  private readonly streamLimits: { items: number; timeMs: number; bytes: number };
  /** This function removes the listener of the end of the stdio input */
  private stdinEnd: (() => void) | undefined;
  /** The store of the tasks (CLI-35), and true when this transport made it (then its stop closes it) */
  private taskStore: McpTaskStore | undefined;
  private readonly ownsTaskStore: boolean;
  /** True after a stop closed the store of this transport: the next start makes a new one */
  private taskStoreClosed = false;
  /** The logger of the lines of the transport: the option, or the logger of the server (CLI-87) */
  private readonly logger: Logger | undefined;

  constructor(server: RequestHandler, options: McpServerTransportOptions = {}) {
    this.server = server;
    this.logger = options.logger ?? server.logger;
    // The defaults come last: an option with the value undefined does not replace its default
    this.options = {
      ...options,
      transport: options.transport ?? "stdio",
      serverInfo: options.serverInfo ?? {
        name: DEFAULT_SERVER_NAME,
        version: DEFAULT_SERVER_VERSION,
      },
    };
    this.streamLimits = {
      items: limitOf("streamLimits.items", options.streamLimits?.items ?? MAX_STREAM_BLOCKS),
      timeMs: optionalMs(options.streamLimits?.time, "streamLimits.time") ?? 30_000,
      bytes: limitOf("streamLimits.bytes", options.streamLimits?.bytes ?? MAX_STREAM_BYTES),
    };
    // A wrong tag is an error of the start, not of the first result with an untrusted text
    untrustedTagOf(options.untrusted ?? {});
    const tasks = taskStoreOf(options.tasks);
    this.taskStore = tasks?.store;
    this.ownsTaskStore = tasks?.owned ?? false;
    // The registry of the server, when it has one (a ProcedureServer with an explicit registry):
    // before, the tools came from the global registry, also when the server served another one
    this.registry =
      options.registry ??
      (server as { getRegistry?: () => ProcedureRegistry }).getRegistry?.() ??
      PROCEDURE_REGISTRY;
    this.tools = new ToolList(this.registry, {
      toolFilter: options.toolFilter,
      toolName: options.toolName,
      // A tool name names one procedure: the transport leaves out each name of two procedures (CLI-28)
      onCollision: (name, paths) =>
        this.reportToolName(name, paths, "Procedures have the same tool name: the transport leaves them out", (keys) => `The procedures ${keys} have the tool name "${name}": the transport leaves them out`),
      ...(options.listing === "search"
        ? {
            reserved: new Set<string>(Object.values(SEARCH_LISTING_NAMES)),
            onReserved: (name: string, paths: readonly (readonly string[])[]) =>
              this.reportToolName(name, paths, "A procedure has the name of a search tool: only call_tool can call it", (keys) => `The procedure ${keys} has the name of the search tool "${name}": only call_tool can call it`),
          }
        : {}),
    });

    // Create MCP server with capabilities. The tool list follows the registry: when it changes,
    // the server sends notifications/tools/list_changed (deep dive roadmap 0.4)
    this.mcpServer = this.createSdkServer();

    // The registry listeners are attached in start() and removed in stop(): attaching them here
    // leaked them for a transport that never started or failed to start (BUGS-2026-07 L28)
  }

  /**
   * An MCP server of the SDK with the handlers of this transport. The stdio transport has one, and
   * each session of the Streamable HTTP transport has one of its own (roadmap R26).
   */
  private createSdkServer(): McpServer {
    const server = new McpServer(this.options.serverInfo, {
      capabilities: {
        tools: { listChanged: true },
        // MCP tasks (CLI-35): a long tool call can run as a task
        ...(this.taskStore ? { tasks: TASKS_CAPABILITY } : {}),
      },
      // The instructions of the server: the client gives them to the model (CLI-10)
      ...(this.options.instructions !== undefined ? { instructions: this.options.instructions } : {}),
      // The SDK answers tasks/get, tasks/result, tasks/list and tasks/cancel from the store
      ...(this.taskStore ? { taskStore: this.taskStore } : {}),
    });
    this.setupHandlers(server);
    return server;
  }

  /**
   * Setup MCP request handlers.
   */
  private setupHandlers(server: McpServer): void {
    // ListToolsRequestSchema -> List all procedures as tools
    server.setRequestHandler(ListToolsRequestSchema, async () => {
      this.log("ListToolsRequest received");

      // The search listing gives three tools, and the model finds the others by a search
      if (this.options.listing === "search") return { tools: searchListingTools(this.taskStore !== undefined) };

      // Without a task store, no tool runs as a task: the list does not say that it can
      const tools = Array.from(this.tools.current().values(), (tool) => withTaskSupport(toToolDefinition(tool), taskSupportOn(tool, this.options.tasks)));

      this.log(`Returning ${tools.length} tools`);

      return { tools };
    });

    // CallToolRequestSchema -> Execute procedure
    server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
      const { name, task } = request.params;
      let args = request.params.arguments;

      this.log(`CallToolRequest: ${name}`);

      // The three tools of the search listing. call_tool calls its tool as a direct call does.
      const tools = this.tools.current();
      let tool = tools.get(name);
      if (this.options.listing === "search") {
        if (name === SEARCH_LISTING_NAMES.search) return searchToolsResult(tools.values(), args, this.options.json);
        if (name === SEARCH_LISTING_NAMES.describe) return describeToolResult(tools, args, { tasks: this.options.tasks, json: this.options.json });
        if (name === SEARCH_LISTING_NAMES.call) {
          const target = callTarget(tools, args);
          if ("refused" in target) return target.refused;
          tool = target.tool;
          args = target.input;
        }
      }

      // Find tool
      if (!tool) {
        this.log(`Tool not found: ${name}`);
        return toolNotFound(name);
      }
      const toolName = tool.name;

      // MCP tasks (CLI-35): a call as a task needs a tool that can run as one, and a call of a
      // tool that runs only as a task needs a task. Without a task store each call is a request.
      const support = taskSupportOn(tool, this.options.tasks);
      const callExtra = extra as CallExtra;
      if (task !== undefined) {
        if (!this.taskStore || (support !== "optional" && support !== "required")) {
          throw new McpError(ErrorCode.MethodNotFound, `The tool ${toolName} does not run as a task`);
        }
        return this.startTask(server, this.taskStore, tool, args, callExtra, { method: request.method, params: request.params });
      }
      if (support === "required") {
        throw new McpError(ErrorCode.MethodNotFound, `The tool ${toolName} runs only as a task: call it with a task`);
      }
      return this.callTool(server, tool, args, callExtra);
    });
  }

  /**
   * This method starts a tool call as a task (CLI-35). The client gets the task at once, and the
   * call goes on. A progress of the procedure becomes the status message of the task, and a
   * progress notification when the client sent a progress token. A cancel of the task aborts the
   * call. A task above the limit of the store fails at once with the reason. The call of a task
   * cannot ask the person: its request already has its answer. The store gets the principal of
   * the request before the call, for the fair share of its tasks (CLI-69).
   */
  private async startTask(
    server: McpServer,
    store: McpTaskStore,
    tool: McpTool,
    args: Record<string, unknown> | undefined,
    extra: CallExtra,
    request: Request,
  ): Promise<{ task: Task }> {
    const taskStore = extra.taskStore;
    if (!taskStore) throw new McpError(ErrorCode.InternalError, "The server has no task store for this request");
    const ttl = extra.taskRequestedTtl;
    const principal = await this.callPrincipal(server, extra);
    // The store directly, not the task store of the request: only the store takes the caller
    const task = await store.createTask(typeof ttl === "number" ? { ttl } : {}, extra.requestId, request, extra.sessionId, principal ? { principal } : {});
    const id = task.taskId;
    const finish = async (result: CallToolResult): Promise<void> => {
      // A cancelled task keeps its status: the store refuses a result after a cancel
      await taskStore.storeTaskResult(id, result.isError === true ? "failed" : "completed", result).catch(() => undefined);
    };
    const refused = store.refusal(id);
    if (refused !== undefined) {
      // The refusal of a limit is RATE_LIMITED and retryable, as on the other faces (CLI-40)
      await finish({ content: [{ type: "text", text: refused }], isError: true, _meta: { code: "RATE_LIMITED", retryable: true } });
      return { task: await taskStore.getTask(id) };
    }
    const local = server === this.mcpServer;
    if (local) this.localTasks.add(id);
    const token = extra._meta?.progressToken;
    const background: CallExtra = {
      ...extra,
      // The procedure reports its progress to the status of the task, also without a token of the client
      _meta: { ...extra._meta, progressToken: token ?? `task-${id}` },
      signal: store.signal(id),
      sendNotification: async (notification) => {
        if (notification.method === "notifications/progress") {
          const { progress, total } = notification.params;
          await taskStore.updateTaskStatus(id, "working", progressMessage(progress, total)).catch(() => undefined);
          if (token === undefined) return;
        }
        // The response of the request went: later messages go on the stream of the session
        await server.notification(notification).catch(() => undefined);
      },
    };
    // The slot of the task stays taken until the call settles, also after a cancel
    void this.callTool(server, tool, args, background, false)
      .then(finish)
      .catch(() => undefined)
      .finally(() => {
        this.localTasks.delete(id);
        store.settle(id);
        // After the stop of the intake, the GET stream of the session ends with the work of its last task (CLI-72)
        this.http?.endIdleStreams();
      });
    return { task };
  }

  /**
   * The principal of a call before the call (CLI-69): `identify` of the handler reads the
   * credentials of the call. A handler without `identify`, a refusal and an error give undefined.
   * Then the task store keys the task with its session.
   */
  private async callPrincipal(server: McpServer, extra: CallExtra): Promise<Principal | undefined> {
    const handler = this.server;
    if (!handler.identify) return undefined;
    try {
      return await handler.identify(callCredentials(extra, server === this.mcpServer));
    } catch {
      return undefined;
    }
  }

  /**
   * This method calls the procedure of a tool and gives the MCP result. `offerElicit` is false for
   * the call of a task: then the procedure gets no function to ask the person.
   */
  private async callTool(server: McpServer, tool: McpTool, args: Record<string, unknown> | undefined, extra: CallExtra, offerElicit = true): Promise<CallToolResult> {
    const name = tool.name;
    // The path of the procedure of the tool. The method is the core mapping of every host
    // (deep dive architecture review 3.3). A tool name of the toolName option does not decode,
    // and a sanitized segment does not decode to the segment of the procedure.
    const path = tool.procedurePath;

    // Build ServerRequest. The main SDK server is the face of stdio or of a given SDK transport:
    // a local face. Each other SDK server is a session of Streamable HTTP (CLI-1).
    const credentials = callCredentials(extra, server === this.mcpServer);
    const narrowing = callNarrowing(extra);
    const traceContext = callTraceContext(extra);
    const serverRequest = {
      id: generateRequestId(),
      method: pathToMethod(path),
      payload: args ?? {},
      metadata: {
        // The trace context of the caller (C10 of otel-ts): the server reads it
        ...traceContext,
        transport: "mcp" as const,
        // The id that the client gave its request, for the logs of the two sides
        mcpRequestId: String(extra.requestId),
        // The narrowing key of the call: the server applies it (CLI-30)
        ...(narrowing !== undefined ? { [NARROWING_METADATA_KEY]: narrowing } : {}),
      },
      // A cancelled tool call (notifications/cancelled) aborts the procedure
      signal: extra.signal,
      // The face of the request, for the error policy of the server (CLI-80)
      transport: "mcp",
      // The credentials of a call over the network: the request hook (principalOf) and the
      // token check of the server apply to it (CLI-10). The local marker of a local face (CLI-1).
      credentials,
    };
    // What this face offers the procedure (CLI-12): the questions to the person, and the
    // progress for a caller that sent a progress token
    const elicit = offerElicit ? elicitWithPolicy(this.faceElicit(server, extra), this.options.elicitation) : undefined;
    const progress = this.callProgress(extra);
    const callRequest = {
      ...serverRequest,
      // The objects with a state of this session: its end closes them
      handles: this.handleScopeFor(server),
      ...(elicit ? { elicit } : {}),
      ...(progress ? { progress: progress.report } : {}),
    };

    try {
      // Process through universal server
      const response = await this.server.handle(callRequest);

      this.log(`Tool ${name} completed: ${response.status.type}`);

      // Convert to MCP result
      if (response.status.type === "success" && response.stream) {
        const unbounded = isUnboundedStream(response);
        // The items are the progress of a stream, unless the procedure reports its own
        return await this.streamResult(response.stream, extra, unbounded, tool, () => progress?.used() === true);
      }
      if (response.status.type === "success") {
        let rendered: McpToolContent;
        try {
          rendered = this.render(response.payload, tool);
        } catch (error) {
          // The procedure did its work, so this is not an error of its handler
          log.error("The result of a tool has no JSON form", error, { "mcp.tool.name": name });
          return NO_JSON_RESULT;
        }
        const hooked = this.options.content?.({ ...rendered, tool, value: response.payload });
        // MCP structured output: the result as an object, for a tool with an output schema. A client
        // refuses a result of such a tool without it, so a hook that gives none keeps the default.
        const structuredContent = hooked?.structuredContent ?? rendered.structuredContent;
        return {
          // The text block stays, for clients that do not read structured content.
          content: (hooked ?? rendered).content,
          ...(structuredContent ? { structuredContent } : {}),
        };
      } else {
        // The code, the retryable flag, the reason and the wait of the error travel on each face
        // (roadmap R25, CLI-48). The wait of a refusal of a limit is in milliseconds (CLI-40).
        const reason = typeof response.metadata?.["reason"] === "string" ? response.metadata["reason"] : undefined;
        const wait = response.metadata?.["retry-after"];
        const retryAfterMs = typeof wait === "number" && Number.isFinite(wait) && wait >= 0 ? wait : undefined;
        // The units and the capacity of a refusal for its size (roadmap CLI-122)
        const units = response.metadata?.["units"];
        const capacity = response.metadata?.["capacity"];
        const sized = typeof units === "number" && typeof capacity === "number" && Number.isFinite(units) && Number.isFinite(capacity);
        return {
          content: [
            {
              type: "text" as const,
              text: `${response.status.message ?? "Unknown error"}${reason ? ` (reason: ${reason})` : ""}`,
            },
          ],
          isError: true,
          _meta: {
            code: response.status.code,
            retryable: response.status.retryable === true,
            ...(reason ? { reason } : {}),
            ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
            ...(sized ? { units, capacity } : {}),
            // The message holds data of the caller, so a caller keeps it out of its telemetry
            ...(response.metadata?.[PRIVATE_MESSAGE_METADATA_KEY] === true ? { privateMessage: true } : {}),
          },
        };
      }
    } catch (error) {
      const message = errorMessage(error);
      this.log(`Tool ${name} error: ${errorMessage(telemetryErrorOf(error))}`);
      // The last resort: the error policy of the server applies here too (CLI-80)
      const exposed = lastResortError(this.server, error, serverRequest, { code: "INTERNAL_ERROR", message, retryable: false });
      // The wait of a map result goes out as on the usual error path (CLI-40, CLI-80)
      const wait = exposed.retryAfterMs;

      return {
        content: [{ type: "text" as const, text: exposed.message }],
        isError: true,
        _meta: { code: exposed.code, retryable: exposed.retryable === true, ...(typeof wait === "number" && Number.isFinite(wait) && wait >= 0 ? { retryAfterMs: wait } : {}), ...(hasPrivateMessage(error) ? { privateMessage: true } : {}) },
      };
    }
  }

  /**
   * The result of a streaming procedure. An MCP tool result is one message, so the transport
   * reads the whole stream. Each item becomes a text block (the last items of a long stream).
   * When the caller sent a progress token, each item is also a progress notification, so a client
   * can show the items while the stream runs.
   */
  private async streamResult(
    stream: AsyncIterable<unknown>,
    extra: {
      _meta?: { progressToken?: string | number | undefined } | undefined;
      sendNotification: (notification: ServerNotification) => Promise<void>;
    },
    unbounded = false,
    tool?: McpTool,
    ownProgress: () => boolean = () => false
  ): Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean; _meta?: { code: string; retryable: boolean; privateMessage?: true } }> {
    const progressToken = extra._meta?.progressToken;
    // A stream that can run without an end stops at the first limit (roadmap R15: before, a
    // docker.logs with follow ended only at the time limit of the tool call)
    const limits = this.streamLimits;
    // A host that permits more items of such a stream sees them all
    const blocks = createStreamBlocks(unbounded ? Math.max(MAX_STREAM_BLOCKS, limits.items) : MAX_STREAM_BLOCKS, limits.bytes);
    const started = Date.now();
    let stoppedBy: string | undefined;
    try {
      for await (const item of stream) {
        // An item with untrusted fields gives its data, then its envelopes (CLI-10)
        const rendered = this.render(item, tool, false).content;
        const text = rendered.map((block) => block.text).join("\n");
        blocks.add(text);
        if (progressToken !== undefined && !ownProgress()) {
          const message = rendered[0]!.text;
          await extra
            .sendNotification({
              method: "notifications/progress",
              params: { progressToken, progress: blocks.count, message: shortMessage(message) },
            })
            .catch(() => undefined);
        }
        // After the item, so the tool does not wait for an item that it does not show
        if (unbounded && (blocks.count >= limits.items || Date.now() - started > limits.timeMs)) {
          stoppedBy = blocks.count >= limits.items ? `${limits.items} items` : `${Math.round(limits.timeMs / 1000)} seconds`;
          break;
        }
      }
    } catch (error) {
      // The code and the retryable flag of the end travel on each face: a stream that the
      // shutdown cuts ends with UNAVAILABLE (CLI-48). Before the first item, an error without a
      // flag gets the flag of its code (CLI-68).
      return { content: blocks.result(errorMessage(error)), isError: true, _meta: streamErrorMeta(error, blocks.count) };
    }
    return {
      content: blocks.result(
        ...(stoppedBy !== undefined ? [`(The stream can run without an end, so the tool stopped it after ${stoppedBy}.)`] : []),
        ...(blocks.count === 0 ? ["(no items)"] : []),
      ),
    };
  }

  /**
   * The content of a successful value. The untrusted fields are the fields that the tool declares
   * (`metadata.untrusted`) and the fields of the marked objects at each depth (`markUntrusted()`).
   * With such a field, the first block has the data as JSON, and the second block has the texts in
   * envelopes. In the structured content, a declared field is the text of its envelopes, and each
   * text of another field is in its envelope, with the same shape.
   */
  private render(value: unknown, tool: McpTool | undefined, structuredOutput = true): McpToolContent {
    const name = tool?.name ?? "";
    const wrap = this.options.untrusted?.wrap;
    // One answer has one id for all of its envelopes
    let made: UntrustedEnvelopes | undefined;
    const envelopes = (): UntrustedEnvelopes => (made ??= createUntrustedEnvelopes(this.options.untrusted ?? {}));
    const seal = (texts: readonly UntrustedText[], field: string): string => (wrap ? wrap(texts, { tool: name, field }) : envelopes().text(texts));
    const { data, structured, sites } = separateUntrusted(value, tool?.untrusted ?? [], (text, label) => seal([text], label));
    const schema = structuredOutput && tool?.outputSchema !== undefined;
    if (sites.length === 0) {
      const plain = schema ? structuredContentOf(value) : undefined;
      return { content: [{ type: "text", text: toText(value, this.options.json) }], ...(plain ? { structuredContent: plain } : {}) };
    }
    const texts: Record<string, string> = {};
    const blocks: string[] = [];
    for (const site of sites) {
      // The structured content has each declared field alone, so each one has its notice
      const text = wrap !== undefined || site.declared ? seal(site.texts, site.label) : "";
      if (site.declared) texts[site.label] = text;
      if (wrap !== undefined && text !== "") blocks.push(text);
    }
    // The second block has the notice one time, before the envelopes of all the fields
    const all = sites.flatMap((site) => site.texts);
    if (wrap === undefined && all.length > 0) blocks.push(envelopes().text(all));
    const content: McpTextBlock[] = [{ type: "text", text: toText(data, this.options.json) }];
    if (blocks.length > 0) content.push({ type: "text", text: blocks.join("\n") });
    const object = schema ? structuredContentOf(structured) : undefined;
    return { content, ...(object ? { structuredContent: { ...object, ...texts } } : {}) };
  }

  /** The handle scope of an SDK server. The first call of its session makes it. */
  private handleScopeFor(server: McpServer): HandleScope {
    let scope = this.handleScopes.get(server);
    if (scope === undefined) {
      scope = new HandleScope(this.options.handles);
      this.handleScopes.set(server, scope);
    }
    return scope;
  }

  /** This method ends the handle scope of an SDK server: each object of its session closes. */
  private endHandles(server: McpServer): void {
    const scope = this.handleScopes.get(server);
    if (scope === undefined) return;
    this.handleScopes.delete(server);
    const end = scope
      .end()
      .then((report) => {
        for (const failure of report.failed) warnOf("A handle of a closed session did not close", failure.error, { "mcp.handle.kind": failure.kind });
      })
      .catch((error: unknown) => warnOf("The handles of a closed session did not close", error))
      .finally(() => this.handleEnds.delete(end));
    this.handleEnds.add(end);
  }

  /** This method ends the local face when its client leaves: its objects close, and its tasks are cancelled. */
  private endLocalFace(server: McpServer): void {
    this.endHandles(server);
    // No client can read a task of the local face after the close (the store binds it to no session)
    for (const id of this.localTasks) void this.taskStore?.updateTaskStatus(id, "cancelled", "The client of the task closed").catch(() => undefined);
    this.localTasks.clear();
  }

  /**
   * The function of this face that asks the person, or undefined when the client cannot ask
   * (it declares no elicitation). Each question goes with the tool call (`relatedRequestId`), so
   * the Streamable HTTP transport sends it on the stream of the call.
   */
  private faceElicit(server: McpServer, extra: CallExtra): Elicit | undefined {
    const capability = server.getClientCapabilities()?.elicitation as { form?: unknown; url?: unknown } | undefined;
    if (!capability) return undefined;
    const modes: ElicitMode[] = [];
    if (capability.form) modes.push("form");
    if (capability.url) modes.push("url");
    if (modes.length === 0) return undefined;
    return createElicit(modes, async (request: ElicitRequest, options: ElicitOptions): Promise<ElicitResult> => {
      const timeout = optionalMs(options.timeout, "timeout") ?? DEFAULT_ELICIT_TIMEOUT_MS;
      const signal = options.signal && options.signal !== extra.signal ? AbortSignal.any([extra.signal, options.signal]) : extra.signal;
      const params =
        request.mode === "url"
          ? { mode: "url" as const, message: request.message, url: request.url, elicitationId: request.id ?? globalThis.crypto.randomUUID() }
          : {
              mode: "form" as const,
              message: request.message,
              requestedSchema: {
                type: "object" as const,
                properties: request.fields,
                ...(request.required ? { required: [...request.required] } : {}),
              },
            };
      // The SDK types do not agree with exactOptionalPropertyTypes and readonly arrays
      const reply = await server.elicitInput(params as never, { relatedRequestId: extra.requestId, signal, timeout });
      return { action: reply.action, ...(reply.content ? { content: reply.content } : {}), by: "person" };
    });
  }

  /**
   * The progress function of a call, when the caller sent a progress token. `used()` tells if
   * the procedure reported its own progress.
   */
  private callProgress(extra: CallExtra): { report: ReportProgress; used: () => boolean } | undefined {
    const progressToken = extra._meta?.progressToken;
    if (progressToken === undefined) return undefined;
    let used = false;
    return {
      used: () => used,
      report: async (update) => {
        used = true;
        await extra
          .sendNotification({
            method: "notifications/progress",
            params: {
              progressToken,
              progress: update.progress,
              ...(update.total !== undefined ? { total: update.total } : {}),
              ...(update.message !== undefined ? { message: shortMessage(update.message) } : {}),
            },
          })
          .catch(() => undefined);
      },
    };
  }

  /** This method makes the tool list follow the registry. A burst of changes makes the list one time. */
  private setupRegistryListeners(): void {
    // Create listener functions that we can later remove
    this.registerListener = () => this.toolsChanged("registered");
    this.unregisterListener = () => this.toolsChanged("unregistered");

    // Refresh tools when procedures are registered/unregistered
    this.registry.on("register", this.registerListener);
    this.registry.on("unregister", this.unregisterListener);
  }

  /**
   * Remove the registry event listeners, if attached.
   */
  private removeRegistryListeners(): void {
    if (this.registerListener) {
      this.registry.off("register", this.registerListener);
      this.registerListener = undefined;
    }
    if (this.unregisterListener) {
      this.registry.off("unregister", this.unregisterListener);
      this.unregisterListener = undefined;
    }
  }

  /** A change of the registry: the next read makes the tool list again, and the timer tells the clients. */
  private toolsChanged(change: string): void {
    this.log(`Procedure ${change}, the tool list is old`);
    this.tools.invalidate();
    this.scheduleListChanged();
  }

  /** One line for a tool name that the transport cannot serve as the procedure declares it. */
  private reportToolName(name: string, paths: readonly (readonly string[])[], message: string, line: (keys: string) => string): void {
    const procedures = paths.map(pathToKey);
    // MUST be stderr: stdout carries the protocol of stdio
    writeLog(this.logger, "error", message, { transport: this.name, tool: name, procedures }, `[mcp] ${line(procedures.join(", "))}`);
  }

  /** Send one notifications/tools/list_changed for a burst of registry events, when the list changed. */
  private scheduleListChanged(): void {
    if (this.listChangedTimer) return;
    this.listChangedTimer = setTimeout(() => {
      this.listChangedTimer = undefined;
      // The read also reports a new collision of names, when no client reads the list
      const signature = this.tools.signature();
      const changed = signature !== this.announced;
      this.announced = signature;
      // The search listing does not change: its three tools find the new tools
      if (!this.running || !changed || this.options.listing === "search") return;
      // In the HTTP mode the main server has no connection: each session has its own server
      for (const server of [...this.sessionServers, ...(this.mcpServer.transport ? [this.mcpServer] : [])]) {
        server.sendToolListChanged().catch((error: unknown) => warnOf("A client did not get the change of the tool list", error));
      }
    }, 0);
    this.listChangedTimer.unref?.();
  }

  /**
   * Log a debug message if debug mode is enabled.
   */
  private log(message: string): void {
    if (this.options.debug) {
      // The logger gets the line at the level debug (CLI-87)
      if (this.logger) this.logger.log("debug", message, { transport: this.name });
      // MUST be stderr: the stdio MCP transport uses stdout for JSON-RPC framing, so any
      // stdout write here corrupts the protocol stream. See documentation/BUGS-2026-07.md (M39/Bug4).
      else createPrinter({ out: process.stderr }).line(`[${this.name}] ${message}`);
    }
  }

  /** This method starts the MCP transport. A second call during the start gets the same promise. */
  start(): Promise<void> {
    this.starting ??= this.open().finally(() => {
      this.starting = undefined;
    });
    return this.starting;
  }

  private async open(): Promise<void> {
    if (this.stopping) await this.stopping;
    if (this.running) {
      this.log("Already running");
      return;
    }
    if (this.taskStoreClosed) {
      // The stop closed the store of this transport, and a closed store takes no task
      this.taskStore = taskStoreOf(this.options.tasks)?.store;
      this.mcpServer = this.createSdkServer();
      this.taskStoreClosed = false;
    }

    // Read the tools before starting, and keep them current while running
    this.tools.invalidate();
    this.announced = this.tools.signature();
    this.setupRegistryListeners();

    try {
      // Create appropriate transport
      let transport: SdkTransport | undefined;
      if (this.options.sdkTransport) {
        transport = this.options.sdkTransport;
        this.log("Using the given transport");
      } else if (this.options.transport === "stdio") {
        const stdio = this.options.stdio;
        const stdin = stdio?.stdin ?? process.stdin;
        transport = createStdioTransport(stdin, stdio?.stdout);
        // The client closed the input: the host stops (CLI-10). The SDK does not watch the end.
        if (stdio?.onEnd) {
          const onEnd = stdio.onEnd;
          const listener = (): void => {
            this.stdinEnd?.();
            this.stdinEnd = undefined;
            this.log("The input of stdio ended");
            onEnd();
          };
          // An input that the client or an error destroys gives `close` without `end`
          stdin.once("end", listener);
          stdin.once("close", listener);
          this.stdinEnd = () => void stdin.off("end", listener).off("close", listener);
        }
        this.log("Using stdio transport");
      } else if (this.options.transport === "http") {
        // Streamable HTTP (roadmap R26): an MCP server of its own for each session
        // The face trusts cookies only as the server reads them (CSRF)
        const handler: Partial<RequestHandler> = this.server;
        const ambientCredentials = handler.ambientCredentials;
        const httpOptions = { ...this.options.httpOptions, ...(ambientCredentials ? { ambientCredentials } : {}) };
        const taskStore = this.taskStore;
        // The one admission of each HTTP request is the admission of the server (CLI-2b): its
        // request hook, its token check and its authenticate function
        const admission = handler.admission?.bind(handler);
        this.http = createHttpTransport(
          httpOptions,
          async (sessionTransport) => {
            const sessionServer = this.createSdkServer();
            this.sessionServers.add(sessionServer);
            sessionServer.onclose = () => {
              this.sessionServers.delete(sessionServer);
              // The end of a session closes its objects with a state
              this.endHandles(sessionServer);
              // The close of a session cancels its tasks: their work stops (CLI-35)
              if (taskStore && sessionTransport.sessionId) void taskStore.cancelSession(sessionTransport.sessionId);
            };
            await sessionServer.connect(sessionTransport as unknown as SdkTransport);
          },
          {
            // The session limit keeps each session with a task in progress open
            ...(taskStore ? { busySessions: () => taskStore.busySessions() } : {}),
            ...(admission ? { admission } : {}),
            // The last resort of a request: the error policy of the server applies here too (CLI-80)
            exposeError: (error) => lastResortError(this.server, error, undefined, { code: "INTERNAL_ERROR", message: HIDDEN_ERROR_MESSAGE, retryable: false }),
          },
        );
        transport = undefined;
      } else if (this.options.transport === "sse") {
        // It throws an error that names the HTTP transport
        transport = createSseTransport();
      } else {
        throw new Error(`Unknown MCP transport: ${this.options.transport}`);
      }

      // Connect MCP server to transport
      if (transport) {
        const local = this.mcpServer;
        // The client of an SDK transport can leave while the host runs
        local.onclose = () => this.endLocalFace(local);
        await local.connect(transport);
      }
      if (this.http) {
        // The endpoint has no listener (CLI-11): the owner of a listener mounts handleHttp
        httpEndpoints.set(this, this.http);
        this.httpUrl = this.http.path;
        this.log(`Using Streamable HTTP at the path ${this.httpUrl}`);
      }
    } catch (error) {
      this.removeRegistryListeners();
      this.stdinEnd?.();
      this.stdinEnd = undefined;
      httpEndpoints.delete(this);
      await this.http?.close().catch(() => undefined);
      this.http = undefined;
      throw error;
    }

    this.running = true;
    this.log(`MCP server started (${this.options.transport}), ${this.tools.current().size} tools available`);
  }

  /** This method stops the MCP transport. A second call during the stop gets the same promise. */
  stop(): Promise<void> {
    this.stopping ??= this.close().finally(() => {
      this.stopping = undefined;
    });
    return this.stopping;
  }

  private async close(): Promise<void> {
    // A stop during the start waits for it: the parts that it opens also close
    if (this.starting) await this.starting.catch(() => undefined);
    if (!this.running) {
      return;
    }

    // Cleanup registry listeners
    this.removeRegistryListeners();
    this.stdinEnd?.();
    this.stdinEnd = undefined;
    if (this.listChangedTimer) {
      clearTimeout(this.listChangedTimer);
      this.listChangedTimer = undefined;
    }

    await this.mcpServer.close();
    httpEndpoints.delete(this);
    await this.http?.close();
    for (const sessionServer of this.sessionServers) await sessionServer.close().catch((error: unknown) => warnOf("A session did not close at the stop", error));
    this.sessionServers.clear();
    // The objects with a state of each session and of the local face close
    for (const server of [...this.handleScopes.keys()]) this.endHandles(server);
    await Promise.all(this.handleEnds);
    // A store of this transport stops with it: its tasks are cancelled (CLI-35)
    if (this.ownsTaskStore) {
      await this.taskStore?.close();
      this.taskStoreClosed = true;
    }
    this.http = undefined;
    this.httpUrl = undefined;
    this.running = false;
    this.log("MCP server stopped");
  }

  /**
   * This method answers a request of the Streamable HTTP endpoint on a listener that another part
   * owns (CLI-7, CLI-11). It gives false for another path, and before `start()`.
   */
  handleHttp(req: IncomingMessage, res: ServerResponse): boolean {
    return this.http?.handle(req, res) ?? false;
  }

  /**
   * Check if the transport is running.
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Get current transport state.
   */
  getState(): McpServerTransportState {
    return {
      running: this.running,
      toolCount: this.tools.current().size,
      transport: this.options.transport,
      ...(this.httpUrl ? { url: this.httpUrl } : {}),
      ...(this.http ? { sessions: this.http.sessions } : {}),
    };
  }

  /** The store of the tasks (CLI-35), or undefined when the transport has no tasks. */
  getTaskStore(): McpTaskStore | undefined {
    return this.taskStore;
  }

  /**
   * Get the list of available tools.
   */
  getTools(): McpTool[] {
    return Array.from(this.tools.current().values());
  }
}
