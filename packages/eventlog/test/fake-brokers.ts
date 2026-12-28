/**
 * Two servers for the tests: the parts of NATS JetStream and of Redis Streams that the adapters use, on the broker in
 * memory. They hold the adapters to the format of the protocols. The server of Kafka is in `fake-kafka.ts`. The real servers of NATS and Redis run in CI, in `event-brokers.yml`.
 */

import { createServer, type AddressInfo, type Socket } from "node:net";
import { createMemoryBroker, type BrokerTopic } from "../src/index.js";
import { LAST_SCRIPT, PUBLISH_SCRIPT, REMOVE_SCRIPT } from "../src/brokers/redis.js";

/** A server of a test. */
export interface FakeServer {
  readonly port: number;
  /** Each connection that is open. A test can destroy one or write to it. */
  readonly sockets: ReadonlySet<Socket>;
  close(): Promise<void>;
}

/** One frame of a protocol: its words, its body and the position after it. */
interface Frame {
  readonly words: readonly string[];
  readonly body: Buffer;
  readonly next: number;
}

/** This function starts a server. It reads each frame, and it answers the frames of all connections one after the other. */
export async function startServer(read: (buffer: Buffer) => Frame | undefined, open: (socket: Socket) => (frame: Frame) => Promise<void> | void): Promise<FakeServer> {
  const sockets = new Set<Socket>();
  let work: Promise<void> = Promise.resolve();
  const server = createServer({ noDelay: true }, (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => undefined);
    const answer = open(socket);
    let buffer = Buffer.alloc(0);
    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      for (let frame = read(buffer); frame !== undefined; frame = read(buffer)) {
        const one = frame;
        buffer = buffer.subarray(one.next);
        // A real server drops a connection that sends a bad frame.
        work = work.then(() => answer(one)).catch(() => void socket.destroy());
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    sockets,
    close: () =>
      new Promise((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };
}

/** This function gives a new empty topic. */
const newTopic = (latest: boolean): Promise<BrokerTopic> => createMemoryBroker().topic("events", { latest });

/** This function reads one operation of a NATS client. */
function readNats(buffer: Buffer): Frame | undefined {
  const end = buffer.indexOf("\r\n");
  if (end < 0) return undefined;
  const words = buffer.toString("utf8", 0, end).split(" ");
  const size = words[0] === "PUB" || words[0] === "HPUB" ? Number(words.at(-1)) + 2 : 0;
  return buffer.length < end + 2 + size ? undefined : { words, body: buffer.subarray(end + 2, end + size), next: end + 2 + size };
}

/** The changes of a fake NATS server. `answer` gives another answer of the API of JetStream for a subject. */
export interface FakeNatsOptions {
  readonly info?: Readonly<Record<string, unknown>>;
  readonly answer?: ((subject: string, body: string) => string | undefined) | undefined;
  readonly token?: string | undefined;
  readonly password?: string | undefined;
}

/** This function starts a NATS server with JetStream. */
export function startFakeNats(options: FakeNatsOptions = {}): Promise<FakeServer> {
  const streams = new Map<string, { readonly settings: string; readonly prefix: string; readonly topic: BrokerTopic }>();
  const rings = new Map<Socket, { readonly subject: string; readonly sid: string }>();
  return startServer(readNats, (socket) => {
    const line = (text: string): void => void socket.write(`${text}\r\n`);
    line(`INFO ${JSON.stringify({ server_id: "fake", version: "2.11.4", headers: true, jetstream: true, max_payload: 1_048_576, ...options.info })}`);
    socket.on("close", () => rings.delete(socket));
    let inbox = "";
    const send = (subject: string, body: string, headers?: string): void => {
      const head = headers === undefined ? "" : `${headers}\r\n\r\n`;
      const size = Buffer.byteLength(body) + head.length;
      line(`${headers === undefined ? "MSG" : "HMSG"} ${subject} 1 ${headers === undefined ? "" : `${String(head.length)} `}${String(size)}\r\n${head}${body}`);
    };
    const failure = (code: number, description: string): string => JSON.stringify({ error: { code: 400, err_code: code, description } });

    /** This function gives the answer of one call of the API. */
    const api = async (call: string, name: string, body: string, reply: string): Promise<string | undefined> => {
      const input = JSON.parse(body) as { subjects: string[]; max_msgs_per_subject: number; seq?: number; last_by_subj?: string; batch: number; next_by_subj: string };
      if (call === "STREAM.CREATE") {
        const before = streams.get(name);
        if (before !== undefined && before.settings !== body) return failure(10_058, "stream name already in use with a different configuration");
        if (before === undefined) streams.set(name, { settings: body, prefix: input.subjects[0]!.slice(0, -1), topic: await newTopic(input.max_msgs_per_subject === 1) });
        return JSON.stringify({ type: "create", config: input });
      }
      const topic = streams.get(name)!.topic;
      const at = async (seq: number): Promise<{ position: number; key: string; body: string } | undefined> => (await topic.read(seq - 1, 1)).find((record) => record.position === seq);
      if (call === "STREAM.INFO") return JSON.stringify({ state: { last_seq: await topic.head() } });
      if (call === "STREAM.MSG.GET") {
        const found = input.seq === undefined ? await topic.last(input.last_by_subj!) : await at(input.seq);
        return found === undefined ? failure(10_037, "no message found") : JSON.stringify({ message: { subject: found.key, seq: found.position, data: Buffer.from(found.body).toString("base64") } });
      }
      if (call === "STREAM.MSG.DELETE") {
        const found = await at(input.seq!);
        if (found === undefined) return failure(10_043, "sequence not found");
        await topic.remove([found]);
        return JSON.stringify({ success: true });
      }
      // The direct get: one message for each record, and a status at the end.
      const records = await topic.read(input.seq! - 1, input.batch);
      if (records.length === 0) return void send(reply, "", "NATS/1.0 404 Message Not Found");
      for (const record of records) send(reply, record.body, `NATS/1.0\r\nNats-Stream: ${name}\r\nNats-Subject: ${record.key}\r\nNats-Sequence: ${String(record.position)}`);
      return void send(reply, "", "NATS/1.0 204 EOB\r\nNats-Num-Pending: 0");
    };

    return async ({ words, body }) => {
      const [operation, subject = ""] = words;
      if (operation === "CONNECT") {
        const login = JSON.parse(words.slice(1).join(" ")) as { auth_token?: string; user?: string; pass?: string };
        if (login.auth_token !== options.token || login.pass !== options.password) return line("-ERR 'Authorization Violation'");
      } else if (operation === "PING") line("PONG");
      else if (operation === "SUB") {
        if (subject.startsWith("_INBOX.")) inbox = subject.slice(0, -1);
        else rings.set(socket, { subject, sid: words[2]! });
      } else if (operation === "PUB" || operation === "HPUB") {
        const head = operation === "HPUB" ? Number(words.at(-2)) : 0;
        const reply = words[2]!;
        const text = body.toString("utf8", head);
        if (reply.startsWith("_INBOX.") && !reply.startsWith(inbox)) throw new Error("a reply of another client");
        const called = /^\$JS\.API\.(STREAM\.CREATE|STREAM\.INFO|STREAM\.MSG\.GET|STREAM\.MSG\.DELETE|DIRECT\.GET)\.(.+)$/u.exec(subject);
        const changed = options.answer?.(subject, text);
        if (changed !== undefined) return changed.startsWith("NATS/1.0") ? send(reply, "", changed) : send(reply, changed);
        if (called !== null) {
          const answer = await api(called[1]!, called[2]!, text, reply);
          if (answer !== undefined) send(reply, answer);
          return;
        }
        const stream = [...streams].find(([, one]) => subject.startsWith(one.prefix));
        if (stream === undefined) {
          // A message that no stream keeps goes to the other connections with its subject.
          for (const [other, ring] of rings) if (other !== socket && ring.subject === subject) other.write(`MSG ${subject} ${ring.sid} 0\r\n\r\n`);
          return;
        }
        const expected = Number(/Nats-Expected-Last-Subject-Sequence: (\d+)/u.exec(body.toString("utf8", 0, head))![1]);
        const result = await stream[1].topic.publish(subject, text, expected);
        send(reply, result.kind === "published" ? JSON.stringify({ stream: stream[0], seq: result.position }) : failure(10_071, "wrong last sequence"));
      } else if (operation !== "PONG") line("-ERR 'Unknown Protocol Operation'");
    };
  });
}

/** This function reads one command of a Redis client: a list of texts. */
function readRedis(buffer: Buffer): Frame | undefined {
  const words: string[] = [];
  let end = buffer.indexOf("\r\n");
  if (end < 0) return undefined;
  const count = Number(buffer.toString("utf8", 1, end));
  let at = end + 2;
  while (words.length < count) {
    end = buffer.indexOf("\r\n", at);
    if (end < 0) return undefined;
    const size = Number(buffer.toString("utf8", at + 1, end));
    if (buffer.length < end + 2 + size + 2) return undefined;
    words.push(buffer.toString("utf8", end + 2, end + 2 + size));
    at = end + 2 + size + 2;
  }
  return { words, body: buffer.subarray(0, 0), next: at };
}

/** The changes of a fake Redis server. `answer` gives another answer of a command, in the format of RESP3. */
export interface FakeRedisOptions {
  readonly settings?: Readonly<Record<string, string>> | undefined;
  readonly password?: string | undefined;
  readonly answer?: ((words: readonly string[]) => string | undefined) | undefined;
}

/** This function starts a Redis server. Its scripts are the functions of the topic in memory, because a test has no Lua. */
export function startFakeRedis(options: FakeRedisOptions = {}): Promise<FakeServer> {
  const topics = new Map<string, BrokerTopic>();
  const channels = new Map<Socket, string>();
  const bulk = (text: string): string => `$${String(Buffer.byteLength(text))}\r\n${text}\r\n`;
  const list = (...items: readonly string[]): string => `*${String(items.length)}\r\n${items.join("")}`;
  const topicOf = async (key: string): Promise<BrokerTopic> => {
    const topic = topics.get(key) ?? (await newTopic(false));
    topics.set(key, topic);
    return topic;
  };

  return startServer(readRedis, (socket) => {
    socket.on("close", () => channels.delete(socket));
    /** This function gives the answer of one command. */
    const answer = async (words: readonly string[]): Promise<string> => {
      const [name, first = "", second = ""] = words;
      switch (name) {
        case "HELLO":
          return options.password === words[4] ? `%2\r\n${bulk("server")}${bulk("redis")}${bulk("proto")}:3\r\n` : "-WRONGPASS invalid username-password pair or user is disabled.\r\n";
        case "SUBSCRIBE":
          channels.set(socket, first);
          return `>3\r\n${bulk("subscribe")}${bulk(first)}:1\r\n`;
        case "PUBLISH":
          for (const [other, channel] of channels) if (channel === first) other.write(`>3\r\n${bulk("message")}${bulk(first)}${bulk(second)}`);
          return ":1\r\n";
        case "CONFIG":
          return options.settings === undefined ? "-NOPERM this user has no permissions to run the 'config|get' command\r\n" : `%1\r\n${bulk(second)}${bulk(options.settings[second] ?? "no")}`;
        case "GET": {
          const head = await topics.get(first.replace(/:head$/u, ""))?.head();
          return head === undefined || head === 0 ? "_\r\n" : bulk(String(head));
        }
        case "XRANGE": {
          const records = (await topics.get(first)?.read(Number.parseInt(second, 10) - 1, Number(words[5]))) ?? [];
          return list(...records.map((record) => list(bulk(`${String(record.position)}-0`), list(bulk("key"), bulk(record.key), bulk("body"), bulk(record.body)))));
        }
        case "EVAL": {
          const keys = Number(second);
          const input = words.slice(3 + keys);
          const topic = await topicOf(words[3]!);
          if (first === PUBLISH_SCRIPT) {
            const result = await topic.publish(input[0]!, input[1]!, Number(input[2]));
            // As in the script, each publish says that the topic keeps only the last record of a key.
            if (result.kind === "published" && input[3] === "1") await topic.remove([{ key: input[0]!, position: Number(input[2]) }]);
            if (result.kind === "published") return list(":1\r\n", `:${String(result.position)}\r\n`);
            return result.record === undefined ? list(":0\r\n") : list(":0\r\n", `:${String(result.record.position)}\r\n`, bulk(result.record.body));
          }
          if (first === LAST_SCRIPT) {
            const record = await topic.last(input[0]!);
            return record === undefined ? list() : list(`:${String(record.position)}\r\n`, bulk(record.body));
          }
          if (first !== REMOVE_SCRIPT) return "-ERR unknown script\r\n";
          await topic.remove(Array.from({ length: input.length / 2 }, (_, index) => ({ position: Number(input[index * 2]), key: input[index * 2 + 1]! })));
          return ":0\r\n";
        }
        default:
          return `-ERR unknown command '${String(name)}', with args beginning with: '${first}'\r\n`;
      }
    };
    return async ({ words }) => void socket.write(options.answer?.(words) ?? (await answer(words)));
  });
}
