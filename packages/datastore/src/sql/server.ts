/**
 * The driver of a store with a server: a pool of connections, transactions with new tries, and the change of the definitions
 * behind a lock. An adapter gives the function that takes one connection of its product.
 */

import type { SqlDriver } from "./adapter.js";
import { definitionPlan, readState, undoSteps, type SqlState } from "./definitions.js";
import type { SqlDialect, SqlFrame } from "./dialect.js";
import { runLater, type SqlAnswer, type SqlProgram, type SqlStatement } from "./program.js";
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

/** The name of the cell that tells if a statement of a frame has its lock. */
const LOCKED = "locked";

/** This function makes the driver of a store with a server. */
export function serverDriver(dialect: SqlDialect, connect: () => Promise<SqlConnection>): Omit<SqlDriver, "watch" | "close"> {
  /** This function does a piece of work in a frame on one connection. */
  const framed = async <T,>({ begin, end, fail }: SqlFrame, work: (connection: SqlConnection) => Promise<T>): Promise<T> => {
    const connection = await connect();
    let isBroken = false;
    try {
      for (const statement of begin) {
        const { rows } = await connection.run(statement);
        if (rows[0]?.[LOCKED] !== undefined && Number(rows[0][LOCKED]) !== 1) throw new Error("A different program holds the lock of the definitions. Start the change again");
      }
      const result = await work(connection);
      for (const statement of end) await connection.run(statement);
      return result;
    } catch (error) {
      try {
        for (const statement of fail) await connection.run(statement);
      } catch {
        // The state of the connection is not known, so no other work gets it. The first error goes to the caller.
        isBroken = true;
      }
      throw error;
    } finally {
      connection.release(isBroken);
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

  const follow = (next: SqlSchema, before: SqlSchema): Promise<void> =>
    framed(dialect.definitions, async ({ run }) => {
      const stateNow = (): Promise<SqlState> => runLater(readState(dialect), run);
      const runAll = async (steps: readonly SqlStatement[]): Promise<void> => {
        for (const step of steps) await run(step);
      };
      const first = await stateNow();
      try {
        await runAll(definitionPlan(dialect, next, first).steps);
      } catch (error) {
        // Without a rollback, the first steps stay. The old tables come back as far as the store lets them, and the first error goes
        // to the caller. The lock stays until then, so no other program uses a new table before it goes.
        if (!dialect.rollsBack && before !== next) await stateNow().then((now) => runAll(undoSteps(dialect, { next, before, first, now }))).catch(() => undefined);
        throw error;
      }
    });

  return {
    read: async (program) => {
      const connection = await connect();
      try {
        return await runLater(program(), connection.run);
      } finally {
        connection.release(false);
      }
    },
    write,
    follow,
  };
}
