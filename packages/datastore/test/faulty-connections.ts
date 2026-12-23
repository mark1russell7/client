/**
 * A pool of connections behind the faults of a plan of rigor-chaos, for an adapter of the SQL layer. The engine is the SQLite of
 * `onePool`. One connection of the pool is one connection of the plan, and one statement is one frame.
 *
 * - The direction `up` is the statement. A fault there comes before the work of the engine.
 * - The direction `down` is the answer. A fault there comes after the work, so a commit is in the store.
 * - `cut` and `reset` end the connection. The engine undoes its open transaction, as a server does, and each later
 *   statement of the connection fails.
 * - A pool gives a connection to the next user after its release, until a user tells that it is broken. Thus a dead
 *   connection that comes back as a good one stops the next call too.
 */

import { checkFaultPlan, faultPlanOf, faultsOf, type Direction, type FaultPlan } from "@mark1russell7/rigor-chaos";
import type { SqlConnection } from "../src/sql/index.js";
import { STORE_SECRET } from "./faulty-adapter.js";
import type { OnePool } from "./second-dialect.js";

const wait = (ms: number): Promise<void> => new Promise((resolve) => void setTimeout(resolve, ms));

/** The state of one connection of the plan. */
interface Line {
  readonly number: number;
  frames: number;
  isDead: boolean;
}

/** A pool with faults. */
export interface FaultyPool {
  readonly connect: () => Promise<SqlConnection>;
  /** This function starts a plan. The connections of the plan count from 0 again, and the pool has no old connection. */
  readonly start: (plan: FaultPlan) => void;
  /** The text of each statement since the start of the plan, with a statement that a fault stopped. */
  readonly statements: string[];
  /** The number of the dead connections that a user gave back as good. */
  leaks: number;
}

/** This function gives a pool behind the faults of a plan. The first plan has no fault. */
export function faultyPool(pool: OnePool): FaultyPool {
  let plan = faultPlanOf([]);
  let opened = 0;
  let free: Line[] = [];
  const statements: string[] = [];
  const own: FaultyPool = {
    statements,
    leaks: 0,
    start: (next) => {
      const problems = checkFaultPlan(next);
      if (problems.length > 0) throw new RangeError(problems.join("; "));
      [plan, opened, free] = [next, 0, []];
      statements.length = 0;
    },
    connect: async () => {
      const connection = await pool.connect();
      const line = free.pop() ?? { number: opened++, frames: 0, isDead: false };
      /** This function ends the connection, and the engine undoes its open transaction. */
      const end = (message: string, code: string): never => {
        line.isDead = true;
        if (pool.db.isTransaction) pool.db.exec("ROLLBACK");
        throw Object.assign(new Error(`${message} ${STORE_SECRET}`), { code });
      };
      const apply = async (frame: number, direction: Direction): Promise<void> => {
        for (const fault of faultsOf(plan, line.number)) {
          if (fault.direction !== direction || !("frame" in fault.at) || fault.at.frame !== frame) continue;
          if (fault.kind === "delay") await wait(fault.ms);
          else if (fault.kind === "cut") end("Connection lost", "PROTOCOL_CONNECTION_LOST");
          else if (fault.kind === "reset") end("read ECONNRESET", "ECONNRESET");
          else throw new RangeError(`a statement has no fault of the kind ${fault.kind}`);
        }
      };
      return {
        run: async (statement) => {
          statements.push(statement.text);
          if (line.isDead) end("write EPIPE", "EPIPE");
          const frame = line.frames++;
          await apply(frame, "up");
          const answer = await connection.run(statement);
          await apply(frame, "down");
          return answer;
        },
        release: (isBroken) => {
          if (line.isDead && !isBroken) own.leaks++;
          if (!isBroken) free.push(line);
          connection.release(isBroken);
        },
      };
    },
  };
  return own;
}
