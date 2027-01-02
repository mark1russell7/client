import { once } from "node:events";
import { Agent, createServer, request, type ClientRequest, type IncomingMessage, type RequestListener, type Server } from "node:http";
import { createServer as createTcpServer, Socket, type AddressInfo, type Server as TcpServer } from "node:net";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it } from "vitest";
import { keepBody, keepStage, limitConnect, readBody, readBytes, sendJson, staleCheck, stageOf } from "./index.js";

const stops: (() => Promise<unknown> | void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function starts a server on a free loopback port and gives the port. */
async function listen(server: Server | TcpServer): Promise<number> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  stops.push(() => new Promise((resolve) => server.close(resolve)));
  return (server.address() as AddressInfo).port;
}

/** This function sends one body to a handler and gives the status and the text of the answer. */
async function send(handler: RequestListener, body: string | Buffer): Promise<{ readonly status: number; readonly text: string; readonly cache: string | null }> {
  const port = await listen(createServer(handler));
  const answer = await fetch(`http://127.0.0.1:${String(port)}/`, { method: "POST", body, headers: { connection: "close" } });
  return { status: answer.status, text: await answer.text(), cache: answer.headers.get("cache-control") };
}

/** A request whose body the test writes. */
const bodyOf = (): PassThrough & IncomingMessage => new PassThrough() as unknown as PassThrough & IncomingMessage;

describe("the body of a request", () => {
  it("gives the exact bytes up to the limit, and the text", async () => {
    const bytes = Buffer.from([0, 255, 10]);
    let seen: unknown;
    await send(async (req, res) => sendJson(res, 200, void (seen = await readBytes(req, 3))), bytes);
    expect(seen).toEqual({ bytes });
    const answer = await send(async (req, res) => sendJson(res, 201, await readBody(req, 10)), "héllo");
    expect(answer).toEqual({ status: 201, text: JSON.stringify({ text: "héllo" }), cache: "no-store" });
  });

  it("refuses a body over the limit, and the client still gets the answer", async () => {
    const answer = await send(async (req, res) => {
      const read = await readBody(req, 1000);
      sendJson(res, "tooLarge" in read ? 413 : 200, read);
      // The second answer does nothing.
      sendJson(res, 500, {});
    }, "x".repeat(2_000_000));
    expect(answer.status).toBe(413);
    expect(JSON.parse(answer.text)).toEqual({ error: "the body has more than 1000 bytes", tooLarge: true });
  });

  it("gives an error for a request that closes before its end, and for a body that was read before", async () => {
    const cut = bodyOf();
    const read = readBytes(cut, 10);
    cut.write("abc");
    cut.destroy();
    expect(await read).toEqual({ error: "the request closed before its end" });
    expect(await readBytes(cut, 10)).toEqual({ error: "the body was read before" });
    const broken = bodyOf();
    const failed = readBody(broken, 10);
    broken.destroy(new Error("aborted"));
    expect(await failed).toEqual({ error: "aborted" });
  });
});

describe("the stage of a wrapper", () => {
  const staged = (until: string): (() => boolean) => Object.assign(() => true, { until });

  it("takes the latest stage of the handlers, in each order", () => {
    expect(stageOf([() => true, undefined, null, staged("close transports"), staged("stop intake")])).toBe("close transports");
    expect(stageOf([staged("stop intake"), staged("close transports")])).toBe("close transports");
    expect(stageOf([staged("stop intake"), () => true])).toBe("stop intake");
    expect(stageOf([])).toBeUndefined();
  });

  it("sets the stage on the wrapper, and sets no property when no handler has a stage", () => {
    const wrapper = (): boolean => true;
    expect(keepStage(wrapper, () => true)).toBe(wrapper);
    expect(wrapper).not.toHaveProperty("until");
    expect(keepStage(wrapper, staged("close transports"))).toHaveProperty("until", "close transports");
  });
});

describe("the kept body of a forward", () => {
  it("gives the chunks after the end, also when the first send paused the request", async () => {
    const req = bodyOf();
    const kept = keepBody(req);
    req.write("ab");
    req.pause();
    const whole = kept.whole();
    req.end("cd");
    expect(Buffer.concat([...((await whole) ?? [])]).toString()).toBe("abcd");
  });

  it("gives nothing for a body that is too large, that did not end, or that the caller dropped", async () => {
    const large = bodyOf();
    const kept = keepBody(large, 3);
    large.end("abcd");
    await once(large, "end");
    expect(await kept.whole()).toBeUndefined();
    const cut = bodyOf();
    const part = keepBody(cut).whole();
    cut.write("ab");
    cut.destroy();
    expect(await part).toBeUndefined();
    const dropped = bodyOf();
    const none = keepBody(dropped);
    dropped.end("ab");
    none.drop();
    expect(await none.whole()).toBeUndefined();
  });
});

describe("a request whose body is not there", () => {
  it("gives nothing for a body to keep when the request ended or closed before", async () => {
    const ended = bodyOf();
    ended.end("ab");
    ended.resume();
    await once(ended, "end");
    expect(await keepBody(ended).whole()).toBeUndefined();
    const closed = bodyOf();
    closed.destroy();
    await once(closed, "close");
    expect(await keepBody(closed).whole()).toBeUndefined();
  });

  it("throws for a limit that is not a number of 0 or more", async () => {
    for (const max of [Number.NaN, -1, undefined, "10"]) {
      expect(() => readBytes(bodyOf(), max as number), String(max)).toThrow(RangeError);
      await expect(readBody(bodyOf(), max as number), String(max)).rejects.toThrow(RangeError);
    }
    const empty = bodyOf();
    const read = readBytes(empty, 0);
    empty.end();
    expect(await read).toEqual({ bytes: Buffer.alloc(0) });
  });
});

describe("the check of a stale connection", () => {
  /** This function sends one request and gives its error, or `undefined` for an answer, and the result of the check. */
  async function ask(port: number, agent: Agent): Promise<{ readonly error: Error | undefined; readonly stale: boolean }> {
    const upstream = request({ port, host: "127.0.0.1", agent });
    const check = staleCheck(upstream);
    const error = await new Promise<Error | undefined>((resolve) => {
      upstream.once("error", resolve);
      upstream.once("response", (answer) => {
        answer.resume();
        answer.once("error", resolve);
        answer.once("end", () => resolve(undefined));
      });
      upstream.end();
    });
    // The agent takes the connection back after the end of the answer.
    await new Promise((resolve) => setImmediate(resolve));
    return { error, stale: error !== undefined && check(error) };
  }

  /** This function starts a TCP server: the text at the place `n` answers request `n` of a connection. An empty text closes the connection. */
  async function scripted(...answers: readonly string[]): Promise<{ readonly port: number; readonly agent: Agent }> {
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    const server = createTcpServer((socket) => {
      let count = 0;
      socket.on("error", () => undefined);
      socket.on("data", () => {
        const answer = answers[count++] ?? "";
        if (answer.endsWith("\r\nok")) socket.write(answer);
        else socket.end(answer);
      });
    });
    const port = await listen(server);
    stops.push(() => agent.destroy());
    return { port, agent };
  }
  const OK = "HTTP/1.1 200 OK\r\ncontent-length: 2\r\nconnection: keep-alive\r\n\r\nok";

  it("is true for a kept connection that closes before a byte of the answer", async () => {
    const { port, agent } = await scripted(OK, "");
    expect(await ask(port, agent)).toEqual({ error: undefined, stale: false });
    expect(await ask(port, agent)).toMatchObject({ error: { code: "ECONNRESET" }, stale: true });
  });

  it("is false for a new connection, and for a close after a part of the answer", async () => {
    const first = await scripted("");
    expect(await ask(first.port, first.agent)).toMatchObject({ error: { code: "ECONNRESET" }, stale: false });
    const second = await scripted(OK, "HTTP/1.1 200 OK\r\n");
    await ask(second.port, second.agent);
    expect(await ask(second.port, second.agent)).toMatchObject({ error: { code: "ECONNRESET" }, stale: false });
  });
});

describe("the limit of the time to connect", () => {
  it("ends a send whose connection does not open", async () => {
    // A socket that nobody connects stays without its event `connect`.
    const socket = new Socket();
    Object.defineProperty(socket, "connecting", { value: true });
    const upstream: ClientRequest = request({ createConnection: () => socket });
    limitConnect(upstream, 5);
    const [error] = (await once(upstream, "error")) as [Error];
    expect(error.message).toBe("no connection in 5 ms");
  });

  it("does not end a send whose socket was there before the call, or that waits for a socket of its agent", async () => {
    const port = await listen(createServer((_req, res) => void setTimeout(() => res.end("ok"), 60)));
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    stops.push(() => agent.destroy());
    const first = request({ port, host: "127.0.0.1", agent });
    const second = request({ port, host: "127.0.0.1", agent });
    limitConnect(second, 20);
    const answers = [first, second].map((upstream) => once(upstream, "response") as Promise<[IncomingMessage]>);
    first.end();
    second.end();
    await once(first, "socket");
    if (first.socket!.connecting) await once(first.socket!, "connect");
    limitConnect(first, 20);
    for (const answer of answers) {
      const [message] = await answer;
      expect(message.statusCode).toBe(200);
      message.resume();
    }
  });

  it("does not end a slow answer of an open connection, new or kept", async () => {
    const port = await listen(createServer((_req, res) => void setTimeout(() => res.end("ok"), 60)));
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    stops.push(() => agent.destroy());
    const reused: boolean[] = [];
    for (let count = 0; count < 2; count++) {
      const upstream = request({ port, host: "127.0.0.1", agent });
      limitConnect(upstream, 30);
      upstream.end();
      const [answer] = (await once(upstream, "response")) as [IncomingMessage];
      answer.resume();
      await once(answer, "end");
      await new Promise((resolve) => setImmediate(resolve));
      reused.push(upstream.reusedSocket);
    }
    expect(reused).toEqual([false, true]);
  });
});
