/**
 * The driver of a store with a server: a pool of connections, transactions with new tries, and the change of the definitions
 * behind a lock. An adapter gives the function that takes one connection of its product.
 */

import { storeFaultCode } from "../contract/faults.js";
import type { SqlDriver } from "./adapter.js";
import { followPlan, undoPlan } from "./definitions.js";
import { frameFrom, type SqlDialect, type SqlFrame } from "./dialect.js";
import { native, runLater, type SqlAnswer, type SqlCell, type SqlProgram, type SqlStatement } from "./program.js";
import type { SqlSchema } from "./tables.js";
import { sqlRetried } from "../telemetry.js";

/** One connection of a pool. */
export interface SqlConnection {
  readonly run: (statement: SqlStatement) => Promise<SqlAnswer>;
  /** This function gives the connection back. The pool must not use a broken connection again. */
  readonly release: (isBroken: boolean) => void;
}

/** The most tries of a transaction that has a conflict with a different transaction. */
export const TRANSACTION_TRIES = 8;

/** The transaction of a text that writes. It does not have the writer of the feed, so the feed tells its rows. */
const TEXT_WRITES = frameFrom("BEGIN");

/** The name of the cell that tells if a statement of a frame has its lock. */
const LOCKED = "locked";

/**
 * This function tells if a connection cannot have more work after an error. It is cut, or the answer to an old statement can still
 * come. After an error of a statement, the connection is good.
 */
export function isLostBy(error: unknown): boolean {
  const code = storeFaultCode(error);
  return code !== undefined && code !== "STORE_BUSY";
}

/** This function makes the driver of a store with a server. */
export function serverDriver(dialect: SqlDialect, connect: () => Promise<SqlConnection>): Omit<SqlDriver, "watch" | "close"> {
  /** The dialect with the schemas of the current catalog. A text of a person can name each table with no schema. */
  let placed = dialect;
  /** This function does a piece of work in a frame on one connection. With `isOnce`, no other work gets the connection after it. */
  const framed = async <T,>({ begin, end, fail }: SqlFrame, work: (connection: SqlConnection) => Promise<T>, isOnce = false): Promise<T> => {
    const connection = await connect();
    let isLost = false;
    try {
      for (const statement of begin) {
        const { rows } = await connection.run(statement);
        if (rows[0]?.[LOCKED] !== undefined && Number(rows[0][LOCKED]) !== 1) throw Object.assign(new Error("A different program holds the lock of the definitions. Start the change again"), { code: "STORE_BUSY" });
      }
      const result = await work(connection);
      for (const statement of end) await connection.run(statement);
      return result;
    } catch (error) {
      // The end of a lost connection ends its transaction and its lock in the store, so it gets no more statements.
      isLost = isLostBy(error);
      try {
        for (const statement of isLost ? [] : fail) await connection.run(statement);
      } catch {
        // The state of the connection is not known, so no other work gets it. The first error goes to the caller.
        isLost = true;
      }
      throw error;
    } finally {
      connection.release(isLost || isOnce);
    }
  };

  const write = async <T,>(program: () => SqlProgram<T>): Promise<T> => {
    for (let tries = 1; ; tries++) {
      try {
        return await framed(dialect.writes, (connection) => runLater(program(), connection.run));
      } catch (error) {
        if (tries >= TRANSACTION_TRIES || dialect.faultOf(error) !== "retry") throw error;
        sqlRetried(dialect.system);
      }
    }
  };

  const follow = async (next: SqlSchema, before: SqlSchema): Promise<void> => {
    await framed(dialect.definitions, async ({ run }) => {
      const runAll = async (steps: readonly SqlStatement[]): Promise<void> => {
        for (const step of steps) await run(step);
      };
      const plan = await runLater(followPlan(next.dialect, next), run);
      try {
        await runAll(plan.steps);
      } catch (error) {
        // Without a rollback, the first steps stay. The old tables come back as far as the store lets them, and the first error goes
        // to the caller. The lock stays until then, so no other program uses a new table before it goes. A lost connection gets no
        // undo, because its last statement can still run. The next open continues the change.
        if (!dialect.rollsBack && before !== next && !isLostBy(error)) await runLater(undoPlan(dialect, next, before, plan), run).then(runAll).catch(() => undefined);
        throw error;
      }
    });
    placed = next.dialect;
  };

  /** This function does a text in a session of its own. The text can change the settings of the session, so the connection closes after it. */
  const text = (mode: "read" | "write", sql: string, values: readonly SqlCell[], most: number): Promise<SqlAnswer> => {
    const frame = mode === "read" ? placed.native!.reads : { ...TEXT_WRITES, begin: [...TEXT_WRITES.begin, ...(placed.features?.place ?? [])] };
    return framed(
      frame,
      async ({ run }) => {
        let answer: SqlAnswer = { rows: [], changes: 0 };
        for (const statement of mode === "read" ? dialect.native!.read(sql, values, most) : [native(sql, values)]) answer = await run(statement);
        return answer;
      },
      true,
    );
  };

  return {
    ...(dialect.native !== undefined && { text }),
    read: async (program) => {
      const connection = await connect();
      let isBroken = false;
      try {
        return await runLater(program(), connection.run);
      } catch (error) {
        isBroken = isLostBy(error);
        throw error;
      } finally {
        connection.release(isBroken);
      }
    },
    write,
    follow,
  };
}
