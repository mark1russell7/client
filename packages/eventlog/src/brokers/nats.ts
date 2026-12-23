/**
 * The broker NATS JetStream, on the text protocol of NATS over TCP. The server is 2.11 or later with `-js`.
 *
 * - A topic is one stream `<log>-<topic>` with a file, no limit and one replica. A record has the subject
 *   `<log>.<topic>.<key>`, with the key in base64url.
 * - `Nats-Expected-Last-Subject-Sequence` makes a publish conditional. It has no time window, unlike `Nats-Msg-Id`.
 * - A read asks for a batch with the direct get. Thus a reader leaves no consumer on the server.
 * - A ring is an empty message on `<log>.ring`. The server does not keep it.
 * - The server writes a record to its file before the answer, and it syncs the disk later. Thus the durability is `file`.
 *
 * TLS and a stream with more than one replica are not in this version.
 */

import { randomBytes } from "node:crypto";
import { isRecord } from "@mark1russell7/optional/read";
import { type Broker, type BrokerRecord, type BrokerTopic } from "../broker.js";
import { BrokerError, logName, openWire, type BrokerAddress, type WireSession } from "./wire.js";

/** The port of a NATS server. */
export const NATS_PORT: number = 4222;

/** The oldest version of the server that has the batch of the direct get. */
const OLDEST: readonly [number, number] = [2, 11];

/** The codes of JetStream that are an answer, not a failure. */
const NO_MESSAGE = 10_037;
const WRONG_SEQUENCE: readonly unknown[] = [10_071, 10_164];

/** One message to this client. A status message of the server has a `status`. */
interface Reply {
  readonly status: string | undefined;
  readonly headers: ReadonlyMap<string, string>;
  readonly data: Buffer;
}

/** The protocol of one connection. */
interface NatsSession extends WireSession {
  /** This function sends an empty message with no reply. */
  send(subject: string): void;
  /** This function sends a request, and gives its replies up to the one that `last` accepts. */
  request(subject: string, body: string, options?: { readonly headers?: string; readonly last?: (reply: Reply) => boolean }): Promise<readonly Reply[]>;
}

/** This function reads the headers of a message. The first line has the version, and the status of a status message. */
function readHeaders(text: string): Pick<Reply, "status" | "headers"> {
  const [first = "", ...lines] = text.split("\r\n");
  const headers = new Map(lines.filter((line) => line !== "").map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()] as const));
  return { status: /^NATS\/1\.0 (\d{3})/u.exec(first)?.[1], headers };
}

/** This function makes the protocol of one connection. */
function natsSession(write: (data: string) => void, address: BrokerAddress, ring: () => void): NatsSession {
  const inbox = `_INBOX.${randomBytes(12).toString("hex")}`;
  const waiting = new Map<string, { readonly replies: Reply[]; readonly last: (reply: Reply) => boolean; resolve(replies: readonly Reply[]): void; reject(error: BrokerError): void }>();
  let buffer: Buffer = Buffer.alloc(0);
  let sent = 0;
  let largest = 0;
  let started!: { resolve(): void; reject(error: BrokerError): void };

  const info = (text: string): void => {
    const server: unknown = JSON.parse(text);
    if (!isRecord(server)) throw new BrokerError("PROTOCOL", "The server gave no good INFO.");
    // path-check: the parts of a version number (`2.11.4`), not a path or a topic
    const [major = 0, minor = 0] = String(server["version"]).split(".").map(Number);
    if (server["tls_required"] === true) throw new BrokerError("REFUSED", "The server asks for TLS, and this version has no TLS.");
    if (server["jetstream"] !== true || !(major > OLDEST[0] || (major === OLDEST[0] && minor >= OLDEST[1]))) throw new BrokerError("REFUSED", "The server is not NATS 2.11 or later with JetStream.");
    largest = Number(server["max_payload"]);
    const { user, password } = address;
    const login = user === undefined ? {} : password === undefined ? { auth_token: user } : { user, pass: password };
    write(`CONNECT ${JSON.stringify({ verbose: false, pedantic: false, headers: true, no_responders: true, echo: false, protocol: 1, lang: "node", version: "1", name: "eventlog", ...login })}\r\n`);
    write(`SUB ${inbox}.* 1\r\nSUB ${address.log}.ring 2\r\nPING\r\n`);
  };

  const message = (subject: string, reply: Reply): void => {
    if (subject === `${address.log}.ring`) return ring();
    const id = subject.slice(inbox.length + 1);
    const one = waiting.get(id);
    if (one === undefined) return;
    one.replies.push(reply);
    if (!one.last(reply)) return;
    waiting.delete(id);
    one.resolve(one.replies);
  };

  return {
    start: () => new Promise((resolve, reject) => (started = { resolve, reject })),
    end(error) {
      started.reject(error);
      for (const one of waiting.values()) one.reject(error);
      waiting.clear();
    },
    receive(chunk) {
      buffer = Buffer.concat([buffer, chunk]);
      for (let at = 0; ; ) {
        const end = buffer.indexOf("\r\n", at);
        const words = end < 0 ? [] : buffer.toString("utf8", at, end).split(" ");
        const operation = words[0];
        const sized = operation === "MSG" || operation === "HMSG";
        const start = end + 2;
        const size = sized ? Number(words.at(-1)) : 0;
        // An operation with a body waits for its whole body.
        if (operation === undefined || (sized && buffer.length < start + size + 2)) {
          buffer = buffer.subarray(at);
          return;
        }
        at = sized ? start + size + 2 : start;
        if (sized) {
          const head = operation === "HMSG" ? Number(words.at(-2)) : 0;
          message(words[1]!, { ...readHeaders(buffer.toString("utf8", start, start + head)), data: buffer.subarray(start + head, start + size) });
        } else if (operation === "INFO") {
          // A server sends INFO again when its cluster changes. Only the first one starts the login.
          if (largest === 0) info(words.slice(1).join(" "));
        } else if (operation === "PING") write("PONG\r\n");
        else if (operation === "PONG") started.resolve();
        else if (operation === "-ERR") throw new BrokerError("REFUSED", `The server refused: ${words.slice(1).join(" ")}`);
        else throw new BrokerError("PROTOCOL", "The server gave an unknown operation.");
      }
    },
    send: (subject) => write(`PUB ${subject} 0\r\n\r\n`),
    request(subject, body, { headers = "", last = () => true } = {}) {
      const size = Buffer.byteLength(body);
      if (size > largest) return Promise.reject(new BrokerError("REFUSED", `The record has ${String(size)} bytes, and the server accepts ${String(largest)}.`));
      sent += 1;
      const id = String(sent);
      const head = headers === "" ? "" : `NATS/1.0\r\n${headers}\r\n\r\n`;
      write(`${head === "" ? "PUB" : "HPUB"} ${subject} ${inbox}.${id} ${head === "" ? "" : `${String(head.length)} `}${String(head.length + size)}\r\n${head}${body}\r\n`);
      return new Promise((resolve, reject) => void waiting.set(id, { replies: [], last, resolve, reject }));
    },
  };
}

/** The answer of the API of JetStream: a value, or the code and the text of an error. */
type ApiAnswer = { readonly value: Readonly<Record<string, unknown>> } | { readonly code: unknown; readonly text: string };

/** This function reads the answer of the API. */
function readAnswer(replies: readonly Reply[]): ApiAnswer {
  const [reply] = replies;
  if (reply!.status !== undefined) throw new BrokerError("REFUSED", `JetStream gave the status ${reply!.status}.`);
  const value: unknown = JSON.parse(reply!.data.toString("utf8"));
  if (!isRecord(value)) throw new BrokerError("PROTOCOL", "JetStream gave an answer that is not a record.");
  const { error } = value;
  return isRecord(error) ? { code: error["err_code"], text: String(error["description"]) } : { value };
}

/** This function opens a log on NATS JetStream. It does the login, so a bad address or a bad password is an error here. */
export async function connectNats(address: BrokerAddress): Promise<Broker> {
  const log = logName(address.log);
  const listeners = new Set<() => void>();
  const ring = (): void => {
    for (const listener of listeners) listener();
  };
  const wire = openWire({ host: address.host, port: address.port ?? NATS_PORT, timeoutMs: address.timeoutMs, session: (write) => natsSession(write, address, ring) });

  const ask = (call: string, input: object): Promise<ApiAnswer> => wire.use(async (session) => readAnswer(await session.request(`$JS.API.${call}`, JSON.stringify(input))));
  /** This function gives the value of an answer. It throws for an error. */
  const good = (answer: ApiAnswer): Readonly<Record<string, unknown>> => {
    if ("code" in answer) throw new BrokerError("REFUSED", `JetStream refused with the code ${String(answer.code)}: ${answer.text}`);
    return answer.value;
  };

  try {
    await wire.use(() => Promise.resolve());
  } catch (error) {
    wire.close();
    throw error;
  }

  return {
    name: "nats",
    durability: ["memory", "file"],
    async topic(name, { latest }): Promise<BrokerTopic> {
      const stream = `${log}-${name}`;
      const prefix = `${log}.${name}.`;
      const subjectOf = (key: string): string => `${prefix}${Buffer.from(key).toString("base64url")}`;
      const keyOf = (subject: string): string => Buffer.from(subject.slice(prefix.length), "base64url").toString("utf8");
      // The same settings again change nothing. Different settings are an error, because a limit can lose an event.
      good(await ask(`STREAM.CREATE.${stream}`, { name: stream, subjects: [`${prefix}*`], retention: "limits", storage: "file", discard: "old", num_replicas: 1, max_consumers: -1, max_msgs: -1, max_bytes: -1, max_age: 0, max_msg_size: -1, max_msgs_per_subject: latest ? 1 : -1, allow_direct: true }));

      /** This function gives one message, or `undefined` for no message. */
      const messageOf = async (query: object): Promise<BrokerRecord | undefined> => {
        const answer = await ask(`STREAM.MSG.GET.${stream}`, query);
        if ("code" in answer && answer.code === NO_MESSAGE) return undefined;
        const { message } = good(answer);
        if (!isRecord(message)) throw new BrokerError("PROTOCOL", "JetStream gave no message.");
        return { position: Number(message["seq"]), key: keyOf(String(message["subject"])), body: Buffer.from(String(message["data"]), "base64").toString("utf8") };
      };
      const last = (key: string): Promise<BrokerRecord | undefined> => messageOf({ last_by_subj: subjectOf(key) });

      return {
        last,
        async publish(key, body, expected) {
          const headers = `Nats-Expected-Last-Subject-Sequence: ${String(expected)}`;
          const answer = await wire.use(async (session) => readAnswer(await session.request(subjectOf(key), body, { headers })));
          if ("code" in answer && WRONG_SEQUENCE.includes(answer.code)) return { kind: "held", record: await last(key) };
          return { kind: "published", position: Number(good(answer)["seq"]) };
        },
        async read(after, limit) {
          const query = JSON.stringify({ seq: after + 1, next_by_subj: `${prefix}*`, batch: limit });
          const replies = await wire.use((session) => session.request(`$JS.API.DIRECT.GET.${stream}`, query, { last: (reply) => reply.status !== undefined }));
          // The status 204 ends a batch, and 404 is a batch with no message.
          const status = replies.at(-1)!.status!;
          if (status !== "204" && status !== "404") throw new BrokerError("REFUSED", `JetStream gave the status ${status}.`);
          return replies.slice(0, -1).map(({ headers, data }) => ({ position: Number(headers.get("Nats-Sequence")), key: keyOf(headers.get("Nats-Subject")!), body: data.toString("utf8") }));
        },
        async remove(gone) {
          await Promise.all(
            gone.map(async ({ position }) => {
              // With `no_erase` absent, the server writes random bytes over the body.
              const answer = await ask(`STREAM.MSG.DELETE.${stream}`, { seq: position });
              if ("code" in answer && (await messageOf({ seq: position })) !== undefined) good(answer);
            }),
          );
        },
        async head() {
          const { state } = good(await ask(`STREAM.INFO.${stream}`, {}));
          return Number(isRecord(state) ? state["last_seq"] : Number.NaN);
        },
      };
    },
    ring: () => wire.use((session) => Promise.resolve(session.send(`${log}.ring`))),
    onRing(listener) {
      listeners.add(listener);
      return Promise.resolve();
    },
    close() {
      wire.close();
      return Promise.resolve();
    },
  };
}
