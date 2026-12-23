/** The feed of Postgres: one connection that listens to the messages of the triggers, and that opens again after a fault. */

import { isOk, tryCatch } from "@mark1russell7/optional";
import { backoffDelay, doublingBackoff } from "@mark1russell7/service/backoff";
import type { Clock } from "@procedures/client";
import type { SqlNote } from "../sql/adapter.js";
import { quotedName } from "../sql/dialect.js";
import { watchLogged } from "../telemetry.js";
import { POSTGRES_SYSTEM } from "./dialect.js";
import type { PostgresPool } from "./pool.js";

/** The delays before the tries to open the connection again. */
const RETRY = doublingBackoff(250, 10_000);

/** The options of `listenTo`. */
export interface ListenOptions {
  readonly pool: PostgresPool;
  readonly channel: string;
  /** The id of the adapter. The feed does not tell its messages, because the adapter told them after the commit. */
  readonly writer: string;
  readonly clock: Clock;
  readonly tell: (notes: readonly SqlNote[]) => void;
}

/** This function reads a message of the triggers: the list `[kind, writer, table, id]`. It gives nothing for a different text. */
function noteOf(payload: string | undefined, writer: string): SqlNote | undefined {
  const message = tryCatch(() => JSON.parse(payload ?? "") as unknown);
  const [kind, from, collection, id] = isOk(message) && Array.isArray(message.value) ? (message.value as unknown[]) : [];
  if (from === writer) return undefined;
  if ((kind === "set" || kind === "delete") && typeof collection === "string" && typeof id === "string") return { kind, collection, id };
  watchLogged(POSTGRES_SYSTEM, "warn", { operationType: kind === "long" ? "long" : "unknown" });
  return undefined;
}

/** This function listens to the messages of the triggers until the call of its result. */
export function listenTo({ pool, channel, writer, clock, tell }: ListenOptions): () => void {
  let isStopped = false;
  /** This function ends the current wait: the wait for the end of the connection, or for the next try. */
  let wake = (_error?: unknown): void => undefined;
  let attempt = 0;

  /** This function listens on one connection until its end. */
  const listen = async (): Promise<void> => {
    const client = await pool.connect();
    let notes: SqlNote[] = [];
    try {
      const ended = new Promise<unknown>((resolve) => {
        wake = resolve;
        client.on("error", resolve);
        client.on("end", () => resolve(new Error("The connection of the feed ended")));
      });
      client.on("notification", ({ payload }) => {
        const note = noteOf(payload, writer);
        if (note === undefined) return;
        notes.push(note);
        // The messages of one commit come together, so one call tells them.
        if (notes.length === 1) {
          void Promise.resolve().then(() => {
            const told = notes;
            notes = [];
            if (!isStopped) tell(told);
          });
        }
      });
      if (isStopped) return;
      await client.query({ text: `LISTEN ${quotedName({ quote: '"' }, channel)}` });
      // The changes between the two connections have no message, and the record tells it.
      if (attempt > 0) watchLogged(POSTGRES_SYSTEM, "warn", { attempt, operationType: "reset" });
      attempt = 0;
      const error = await ended;
      if (!isStopped) throw error;
    } finally {
      client.release(true);
    }
  };

  const loop = async (): Promise<void> => {
    while (!isStopped) {
      try {
        await listen();
      } catch (error) {
        attempt++;
        watchLogged(POSTGRES_SYSTEM, "warn", { attempt, error });
        if (isStopped) return;
        await new Promise<void>((resolve) => {
          const cancel = clock.after(backoffDelay(RETRY, attempt), resolve);
          wake = () => {
            cancel();
            resolve();
          };
        });
      }
    }
  };
  void loop();
  return () => {
    isStopped = true;
    wake();
  };
}
