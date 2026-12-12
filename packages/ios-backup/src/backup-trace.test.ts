/**
 * The spans of the reads of a backup. Each read opens SQLite with the trace of `@mark1russell7/sqlite/otel`, so each
 * statement gets a CLIENT span under the active span. The name of the database is a name, not the path of the file.
 */

import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry, type TelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { openDatabase } from "@mark1russell7/sqlite";
import { context, SpanKind, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { afterEach, describe, expect, it } from "vitest";
import { SMS_DOMAIN, SMS_RELATIVE_PATH, readMessages } from "./backup.js";

// All the data of this test is made up.

/** The file name of the messages database in the backup: a hash of 40 hexadecimal digits. */
const SMS_ID = "3d0d7e5fb2ce288813306e4d4636395e047a3d28";

const stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function starts the SDK of the test: the capture, its global providers and a context manager. */
function startSdk(): TelemetryCapture {
  const capture = captureTelemetry();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  const unregister = capture.register();
  stops.push(async () => {
    unregister();
    context.disable();
    await capture.shutdown();
  });
  return capture;
}

/**
 * This function makes a backup folder with a `Manifest.db` and a messages database with one message. The opens do not
 * set WAL, and they have no trace. The SDK starts after them.
 */
async function makeBackup(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "ios-backup-trace-"));
  stops.push(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const manifest = openDatabase(join(dir, "Manifest.db"), { wal: false });
  manifest.exec("CREATE TABLE Files (fileID TEXT PRIMARY KEY, domain TEXT, relativePath TEXT, flags INTEGER, file BLOB)");
  manifest.prepare("INSERT INTO Files VALUES (?, ?, ?, 1, NULL)").run(SMS_ID, SMS_DOMAIN, SMS_RELATIVE_PATH);
  manifest.close();
  await mkdir(join(dir, SMS_ID.slice(0, 2)));
  const sms = openDatabase(join(dir, SMS_ID.slice(0, 2), SMS_ID), { wal: false });
  sms.exec(`
    CREATE TABLE message (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT, text TEXT, attributedBody BLOB,
      date INTEGER, is_from_me INTEGER DEFAULT 0, handle_id INTEGER DEFAULT 0, service TEXT);
    CREATE TABLE handle (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT, service TEXT);
    CREATE TABLE chat (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, chat_identifier TEXT, display_name TEXT);
    CREATE TABLE chat_message_join (chat_id INTEGER, message_id INTEGER);
    INSERT INTO message (guid, text, date, service) VALUES ('G-1', 'A test message', 915148800000000000, 'SMS');
  `);
  sms.close();
  return dir;
}

/** This function gives the names of the parent spans of a span, the nearest first. */
function ancestors(span: ReadableSpan, all: readonly ReadableSpan[]): string[] {
  const names: string[] = [];
  let parent = span.parentSpanContext?.spanId;
  while (parent !== undefined) {
    const found = all.find((one) => one.spanContext().spanId === parent);
    if (found === undefined) break;
    names.push(found.name);
    parent = found.parentSpanContext?.spanId;
  }
  return names;
}

describe("the spans of the reads of a backup", () => {
  it("gives a span to the read of Manifest.db and to the read of the messages, under the request", async () => {
    const backup = await makeBackup();
    const capture = startSdk();

    const messages = await trace.getTracer("test").startActiveSpan("request", async (span) => {
      try {
        return await readMessages(backup);
      } finally {
        span.end();
      }
    });
    expect(messages.map((message) => message.text)).toEqual(["A test message"]);

    const spans = await capture.spans();
    const statements = spans.filter((span) => span.attributes["db.system.name"] === "sqlite");
    expect(statements.map((span) => span.attributes["db.namespace"])).toEqual(["Manifest.db", "messages"]);
    for (const statement of statements) {
      expect(statement.kind).toBe(SpanKind.CLIENT);
      expect(statement.attributes["db.operation.name"]).toBe("SELECT");
      // A span holds no SQL text and no path of a file
      expect(statement.attributes["db.query.text"]).toBeUndefined();
      expect(JSON.stringify(statement.attributes)).not.toContain(backup.replaceAll("\\", "\\\\"));
      expect(ancestors(statement, spans)).toEqual(["request"]);
    }
  });
});
