/**
 * Requests over https against a local server. The test makes its own certificate, so the repository
 * holds no key. The policy resolves the name of the server to 127.0.0.1.
 */

import { createServer as createPlainServer, type IncomingHttpHeaders } from "node:http";
import { createServer, type Server } from "node:https";
import { createServer as createSocketServer, type AddressInfo, type Server as SocketServer, type Socket } from "node:net";
import { generateKeyPairSync, sign } from "node:crypto";
import { getCACertificates, setDefaultCACertificates, type TLSSocket } from "node:tls";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { exchange } from "./exchange.js";
import { createHostPolicy, type ResolvedAddress } from "./policy.js";
import { httpRequest } from "./procedures/http/request.js";
import { CallScope } from "./scope.js";

// =============================================================================
// A certificate (RFC 5280) in DER
// =============================================================================

function der(tag: number, ...parts: readonly Uint8Array[]): Buffer {
  const content = Buffer.concat(parts);
  const size = content.length;
  const length = size < 0x80 ? [size] : size < 0x100 ? [0x81, size] : [0x82, size >> 8, size & 0xff];
  return Buffer.concat([Buffer.from([tag, ...length]), content]);
}
const sequence = (...parts: readonly Uint8Array[]): Buffer => der(0x30, ...parts);
const oid = (hex: string): Buffer => der(0x06, Buffer.from(hex, "hex"));
const ECDSA_SHA256 = sequence(oid("2a8648ce3d040302"));
const COMMON_NAME = oid("550403");
const ALT_NAME = oid("551d11");

/** This function makes a certificate that signs itself, for one host name, with its key. */
function certificateFor(hostname: string): { readonly key: string; readonly cert: string } {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const name = sequence(der(0x31, sequence(COMMON_NAME, der(0x0c, Buffer.from(hostname)))));
  const altName = sequence(ALT_NAME, der(0x04, sequence(der(0x82, Buffer.from(hostname)))));
  const validity = sequence(der(0x17, Buffer.from("200101000000Z")), der(0x18, Buffer.from("99991231235959Z")));
  const body = sequence(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, Buffer.from([1])),
    ECDSA_SHA256,
    name,
    validity,
    name,
    publicKey.export({ type: "spki", format: "der" }),
    der(0xa3, sequence(altName)),
  );
  const signature = der(0x03, Buffer.from([0]), sign("sha256", body, privateKey));
  const text = sequence(body, ECDSA_SHA256, signature).toString("base64").replace(/.{64}/g, "$&\n");
  return { key: privateKey.export({ type: "pkcs8", format: "pem" }) as string, cert: `-----BEGIN CERTIFICATE-----\n${text}\n-----END CERTIFICATE-----\n` };
}

// =============================================================================
// The servers
// =============================================================================

interface Seen {
  readonly path: string;
  readonly headers: IncomingHttpHeaders;
  /** The server name of the TLS handshake (SNI), or undefined for a plain connection. */
  readonly servername?: string | false | null;
}

const trusted = certificateFor("secure.test");
const unknown = certificateFor("unknown.test");
let seen: Seen[] = [];
let plainPort = 0;

const secure: Server = createServer({ key: trusted.key, cert: trusted.cert }, (req, res) => {
  const socket = req.socket as TLSSocket & { servername?: string | false | null };
  seen.push({ path: req.url ?? "", headers: req.headers, ...(socket.encrypted ? { servername: socket.servername ?? null } : {}) });
  if (req.url === "/to-plain") res.writeHead(302, { location: `http://secure.test:${plainPort}/plain` }).end();
  else if (req.url === "/slow") setTimeout(() => res.end("late"), 300);
  else res.end("private");
});
const untrusted: Server = createServer({ key: unknown.key, cert: unknown.cert }, (_req, res) => res.end("private"));
const plain = createPlainServer((req, res) => {
  seen.push({ path: req.url ?? "", headers: req.headers });
  res.end("plain");
});
/** A server that takes the connection and never answers the handshake. */
const silentSockets = new Set<Socket>();
const silent: SocketServer = createSocketServer((socket) => {
  silentSockets.add(socket);
  socket.on("error", () => undefined);
});

const portOf = (server: { address(): string | AddressInfo | null }): number => (server.address() as AddressInfo).port;
const resolve = async (): Promise<ResolvedAddress[]> => [{ address: "127.0.0.1", family: 4 }];
const policy = createHostPolicy({ allow: ["127.0.0.1"], resolve });
const settings = { policy, maxRequestBytes: 1000, maxResponseBytes: 1000 };
const before = getCACertificates("default");

beforeAll(async () => {
  setDefaultCACertificates([...before, trusted.cert]);
  for (const server of [secure, untrusted, plain, silent]) await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  plainPort = portOf(plain);
});
afterAll(async () => {
  setDefaultCACertificates(before);
  for (const socket of silentSockets) socket.destroy();
  for (const server of [secure, untrusted, plain, silent]) await new Promise<void>((done) => server.close(() => done()));
});
beforeEach(() => {
  seen = [];
});

describe("a request over https", () => {
  it("uses TLS with the name of the URL, and the address of the policy", async () => {
    const output = await httpRequest({ url: `https://secure.test:${portOf(secure)}/a?b=1` }, {}, settings);
    expect(output).toMatchObject({ status: 200, body: "private" });
    expect(seen).toMatchObject([{ path: "/a?b=1", servername: "secure.test", headers: { host: `secure.test:${portOf(secure)}` } }]);
  });

  it("refuses a certificate with another name", async () => {
    const wrong = httpRequest({ url: `https://other.test:${portOf(secure)}/` }, {}, settings);
    await expect(wrong).rejects.toMatchObject({ code: "CONNECTION", cause: { code: "ERR_TLS_CERT_ALTNAME_INVALID" } });
    expect(seen).toEqual([]);
  });

  it("refuses a certificate that no authority signed", async () => {
    const wrong = httpRequest({ url: `https://unknown.test:${portOf(untrusted)}/` }, {}, settings);
    await expect(wrong).rejects.toMatchObject({ code: "CONNECTION", cause: { code: "DEPTH_ZERO_SELF_SIGNED_CERT" } });
  });

  it("gives no credentials to http after a redirect", async () => {
    const headers = { authorization: "Bearer key", cookie: "a=1", "proxy-authorization": "Basic key", "x-kept": "1" };
    const output = await httpRequest({ url: `https://secure.test:${portOf(secure)}/to-plain`, headers }, {}, settings);
    expect(output).toMatchObject({ body: "plain", url: `http://secure.test:${plainPort}/plain` });
    expect(seen.map((one) => one.headers["x-kept"])).toEqual(["1", "1"]);
    expect(seen[0]!.headers).toMatchObject({ authorization: "Bearer key", cookie: "a=1" });
    for (const name of ["authorization", "cookie", "proxy-authorization"]) expect(seen[1]!.headers).not.toHaveProperty(name);
  });
});

describe("the limit of the time to open a connection over https", () => {
  const open = async (server: Server | SocketServer, path: string): Promise<number | undefined> => {
    const scope = new CallScope(["fetch"], {}, {});
    try {
      const opened = await exchange(
        { url: new URL(`https://secure.test:${portOf(server)}${path}`), method: "GET", headers: {}, redirect: "follow", maxRedirects: 0, checks: { connectTimeoutMs: 150, keepAliveMs: 1000 } },
        policy,
        scope,
      );
      opened.close();
      return opened.response.statusCode;
    } finally {
      scope.dispose();
    }
  };

  it("contains the handshake", async () => {
    await expect(open(silent, "/")).rejects.toMatchObject({ code: "CONNECTION", cause: { code: "ETIMEDOUT" } });
  });

  it("ends with the handshake, so a slow answer passes", async () => {
    expect(await open(secure, "/slow")).toBe(200);
  });
});
