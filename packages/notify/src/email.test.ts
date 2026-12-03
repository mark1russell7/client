import { ProcedureRegistry, invokePath, outputValue } from "@procedures/client";
import * as fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  emailDate,
  emailFailure,
  emailProblem,
  emailRaw,
  encodeHeaderText,
  formatAddress,
  sendEmail,
  type EmailMessage,
  type EmailTransport,
} from "./email.js";
import { smtpTransport, type SmtpClientLike } from "./email-smtp.js";
import { emailProcedures, setSmtpClientFactory } from "./email-procedures.js";

const message: EmailMessage = {
  from: { address: "alerts@example.org", name: "Alerts" },
  to: [{ address: "one@example.org" }, { address: "two@example.net", name: "Two, Person" }],
  subject: "Check in",
  text: "Line one\nLine two",
  headers: { "X-Alert-Id": "inc-1" },
};

/** This function reads the encoded words of a header back into text (RFC 2047, B encoding only). */
const decodeWords = (value: string): string =>
  value
    .replace(/\?=\r\n =\?/g, "?==?")
    .replace(/=\?UTF-8\?B\?([^?]*)\?=/g, (_, data: string) => Buffer.from(data, "base64").toString("utf8"));

const split = (text: string): { headers: string; body: string } => {
  const at = text.indexOf("\r\n\r\n");
  return { headers: text.slice(0, at), body: text.slice(at + 4) };
};

describe("emailRaw", () => {
  it("writes the headers, the envelope and a base64 body", () => {
    const raw = emailRaw(message, { nowMs: Date.UTC(2026, 10, 30, 23, 41, 18), id: "fixed" });
    const { headers, body } = split(raw.text);
    expect(raw.envelope).toEqual({ from: "alerts@example.org", to: ["one@example.org", "two@example.net"] });
    expect(raw.id).toBe("<fixed@example.org>");
    expect(headers.split("\r\n")).toEqual([
      "From: Alerts <alerts@example.org>",
      "To: one@example.org,",
      ' "Two, Person" <two@example.net>',
      "Subject: Check in",
      "Date: Mon, 30 Nov 2026 23:41:18 +0000",
      "Message-ID: <fixed@example.org>",
      "X-Alert-Id: inc-1",
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: base64",
    ]);
    expect(Buffer.from(body, "base64").toString("utf8")).toBe("Line one\r\nLine two");
  });

  it("encodes a subject and a name that are not ASCII", () => {
    const raw = emailRaw({ ...message, from: { address: "a@example.org", name: "Zoë" }, subject: "Évacuation ⚠ now" }, { id: "x" });
    expect(raw.text).toContain("From: =?UTF-8?B?Wm/Dqw==?= <a@example.org>");
    const subject = /^Subject: (.*(?:\r\n .*)*)$/m.exec(split(raw.text).headers)?.[1] ?? "";
    expect(decodeWords(subject)).toBe("Évacuation ⚠ now");
  });

  it("refuses a line break in a header value and a header of the builder", () => {
    expect(emailProblem({ ...message, subject: "a\r\nBcc: x@example.org" })).toMatch(/line break/);
    expect(emailProblem({ ...message, headers: { Bcc: "x@example.org" } })).toMatch(/builder/);
    expect(emailProblem({ ...message, headers: { "X-A": "a\nb" } })).toMatch(/not valid/);
    expect(emailProblem({ ...message, from: { address: "a@example.org", name: "x\ny" } })).toMatch(/line break/);
    expect(emailProblem({ ...message, to: [{ address: "a b@example.org" }] })).toMatch(/not valid/);
    expect(emailProblem({ ...message, to: [] })).toMatch(/no recipient/);
    expect(() => emailRaw({ ...message, to: [{ address: "nope" }] })).toThrow(/not valid/);
  });

  it("keeps each header line short, ends lines with CRLF and keeps the text (property)", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 120 }), fc.string({ unit: "grapheme", maxLength: 2000 }), (subject, text) => {
        fc.pre(!/[\r\n\0]/.test(subject) && [...subject].length <= 300 && !text.includes("\0"));
        const raw = emailRaw({ ...message, subject, text }, { id: "p", nowMs: 0 });
        expect(raw.text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
        const { headers, body } = split(raw.text);
        for (const line of raw.text.split("\r\n")) expect(line.length).toBeLessThanOrEqual(998);
        for (const line of headers.split("\r\n")) expect(line.length).toBeLessThanOrEqual(100);
        const subjectText = /^Subject: (.*(?:\r\n .*)*)$/m.exec(headers)?.[1] ?? "";
        expect(decodeWords(subjectText)).toBe(subject);
        expect(Buffer.from(body, "base64").toString("utf8")).toBe(text.replace(/\r\n|\r|\n/g, "\r\n"));
      }),
    );
  });
});

describe("header text", () => {
  it("leaves printable ASCII as it is and quotes a name with special characters", () => {
    expect(encodeHeaderText("Plain text")).toBe("Plain text");
    expect(encodeHeaderText("a =?b")).toMatch(/^=\?UTF-8\?B\?/);
    expect(formatAddress({ address: "a@example.org" })).toBe("a@example.org");
    expect(formatAddress({ address: "a@example.org", name: 'Say "hi"' })).toBe('"Say \\"hi\\"" <a@example.org>');
  });
});

describe("emailFailure", () => {
  const error = (fields: object): Error => Object.assign(new Error("failed"), fields);
  it("sorts the errors of nodemailer", () => {
    expect(emailFailure(error({ code: "EAUTH", responseCode: 535 })).kind).toBe("auth");
    expect(emailFailure(error({ code: "ETIMEDOUT" })).kind).toBe("timeout");
    expect(emailFailure(error({ code: "EENVELOPE", responseCode: 451 }))).toMatchObject({ kind: "throttled", status: 451 });
    expect(emailFailure(error({ code: "EENVELOPE", responseCode: 550 }))).toMatchObject({ kind: "refused", status: 550 });
    expect(emailFailure(error({ code: "ECONNECTION" })).kind).toBe("connection");
    expect(emailFailure("text").kind).toBe("connection");
  });
});

describe("sendEmail", () => {
  it("gives the id and the recipients that the server accepted", async () => {
    const seen: string[] = [];
    const transport: EmailTransport = async (raw) => {
      seen.push(raw.text);
      return { accepted: ["one@example.org"], rejected: ["two@example.net"] };
    };
    const result = await sendEmail(transport, message, { id: "s" });
    expect(result).toEqual({ ok: true, id: "<s@example.org>", accepted: ["one@example.org"], rejected: ["two@example.net"] });
    expect(seen).toHaveLength(1);
  });

  it("gives a failure when the server accepts no recipient, when the message is not valid, and on a time limit", async () => {
    const none: EmailTransport = async () => ({ accepted: [], rejected: ["one@example.org"], response: "550 no" });
    expect(await sendEmail(none, message)).toMatchObject({ ok: false, kind: "refused", error: "550 no" });
    expect(await sendEmail(none, { ...message, to: [] })).toMatchObject({ ok: false, kind: "invalid" });
    const never: EmailTransport = () => new Promise(() => undefined);
    expect(await sendEmail(never, message, { timeoutMs: 20 })).toMatchObject({ ok: false, kind: "timeout" });
  });

  it("throws the reason of the caller's signal", async () => {
    const never: EmailTransport = () => new Promise(() => undefined);
    const controller = new AbortController();
    const sent = sendEmail(never, message, { signal: controller.signal });
    controller.abort(new Error("stop"));
    await expect(sent).rejects.toThrow("stop");
  });
});

/** A fake SMTP client that records its calls. */
function fakeClient(reply: () => Promise<{ accepted?: unknown[]; rejected?: unknown[]; response?: string }>): SmtpClientLike & {
  sent: Array<{ envelope: { from: string; to: string[] }; raw: string }>;
  closed: number;
} {
  const client = {
    sent: [] as Array<{ envelope: { from: string; to: string[] }; raw: string }>,
    closed: 0,
    async sendMail(mail: { envelope: { from: string; to: string[] }; raw: string }) {
      client.sent.push(mail);
      return reply();
    },
    close() {
      client.closed += 1;
    },
  };
  return client;
}

describe("smtpTransport", () => {
  it("sends the raw text with the envelope, reads the addresses and closes the connection", async () => {
    const client = fakeClient(async () => ({ accepted: ["one@example.org", { address: "two@example.net" }], rejected: [], response: "250 ok" }));
    const transport = smtpTransport({ host: "smtp.example.org", port: 465, secure: true, user: "u", password: "p" }, async () => client);
    const result = await sendEmail(transport, message, { id: "t" });
    expect(result).toMatchObject({ ok: true, accepted: ["one@example.org", "two@example.net"] });
    expect(client.sent[0]?.envelope).toEqual({ from: "alerts@example.org", to: ["one@example.org", "two@example.net"] });
    expect(client.sent[0]?.raw).toContain("Message-ID: <t@example.org>");
    expect(client.closed).toBeGreaterThanOrEqual(1);
  });

  it("closes the connection when the caller aborts", async () => {
    let closeConnection = (): void => undefined;
    const client: SmtpClientLike & { closed: number } = {
      closed: 0,
      sendMail: () =>
        new Promise<never>((_, reject) => {
          closeConnection = () => reject(new Error("closed"));
        }),
      close() {
        client.closed += 1;
        closeConnection();
      },
    };
    const transport = smtpTransport({ host: "smtp.example.org", port: 465, secure: true, user: "u", password: "p" }, async () => client);
    const controller = new AbortController();
    const sent = sendEmail(transport, message, { signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 10));
    controller.abort(new Error("stop"));
    await expect(sent).rejects.toThrow("stop");
    expect(client.closed).toBeGreaterThanOrEqual(1);
  });

  it("uses nodemailer when no factory is given, and sorts a refused connection", async () => {
    // Port 1 of the loopback address has no server, so the connection fails at once.
    const transport = smtpTransport({ host: "127.0.0.1", port: 1, secure: true, user: "u", password: "p" });
    const result = await sendEmail(transport, message, { timeoutMs: 10_000 });
    expect(result).toMatchObject({ ok: false, kind: "connection" });
  });
});

describe("notify.email.send", () => {
  afterEach(() => {
    setSmtpClientFactory(undefined);
    delete process.env["SMTP_TEST_PASSWORD"];
  });

  const input = {
    host: "smtp.example.org",
    user: "alerts@example.org",
    passwordEnv: "SMTP_TEST_PASSWORD",
    from: { address: "alerts@example.org" },
    to: [{ address: "one@example.org" }],
    subject: "Hi",
    text: "Body",
  };
  const registry = new ProcedureRegistry();
  for (const procedure of emailProcedures) registry.register(procedure);
  const path = ["notify", "email", "send"];
  const handler = async (value: unknown): Promise<{ ok: boolean }> =>
    (await outputValue(await invokePath(path, value, { registry }), path)) as { ok: boolean };

  it("reads the password from the environment and passes it only to the client", async () => {
    process.env["SMTP_TEST_PASSWORD"] = "secret-value";
    const client = fakeClient(async () => ({ accepted: ["one@example.org"], rejected: [] }));
    let password = "";
    setSmtpClientFactory(async (connection) => {
      password = connection.password;
      return client;
    });
    const result = await handler(input);
    expect(result.ok).toBe(true);
    expect(password).toBe("secret-value");
    expect(JSON.stringify(result)).not.toContain("secret-value");
  });

  it("refuses a missing password and a variable name of another prefix", async () => {
    await expect(handler(input)).rejects.toThrow(/Set the environment variable SMTP_TEST_PASSWORD/);
    let connected = false;
    setSmtpClientFactory(async () => {
      connected = true;
      return fakeClient(async () => ({ accepted: [] }));
    });
    for (const passwordEnv of ["GITHUB_TOKEN", "PATH", "smtp_password", "SMTP_", "XSMTP_PASSWORD"]) {
      await expect(handler({ ...input, passwordEnv }), passwordEnv).rejects.toThrow(/starts with SMTP_ or MAIL_/);
    }
    expect(connected).toBe(false);
  });
});

describe("emailDate", () => {
  const dated: EmailMessage = { from: { address: "a@example.com" }, to: [{ address: "b@example.com" }], subject: "s", text: "t" };

  it("gives the date of a header in UTC, with the zone +0000", () => {
    expect(emailDate(Date.UTC(2026, 10, 30, 23, 41, 18, 999))).toBe("Mon, 30 Nov 2026 23:41:18 +0000");
    expect(emailDate(Date.UTC(1900, 0, 1))).toBe("Mon, 01 Jan 1900 00:00:00 +0000");
  });

  it("throws for an instant with no date of a header, so no message gets the header Date: Invalid Date", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Date.UTC(1900, 0, 1) - 1, Date.UTC(10000, 0, 1)]) {
      expect(() => emailDate(bad)).toThrow(RangeError);
    }
    expect(() => emailRaw(dated, { id: "x", nowMs: Number.NaN })).toThrow(RangeError);
  });

  it("gives a bad instant to sendEmail as a failure of the kind invalid, and does not call the transport", async () => {
    let calls = 0;
    const transport: EmailTransport = async () => {
      calls += 1;
      return { accepted: [], rejected: [] };
    };
    const sent = await sendEmail(transport, dated, { nowMs: Number.NaN });
    expect(sent).toMatchObject({ ok: false, kind: "invalid" });
    expect(calls).toBe(0);
  });
});

