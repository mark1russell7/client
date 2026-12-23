/** The databases of the tests with a real MySQL or MariaDB server. The package does not ship this file. */

import type { MysqlPool } from "../src/mysql/index.js";

/** The databases that the tests make on one server. */
export interface MysqlDatabases {
  /** This method does one statement on the server. */
  ask(sql: string): Promise<unknown>;
  /** This method makes a database one time. Two programs can ask for it together, and each one waits until the server has it. */
  make(database: string): Promise<unknown>;
  /** This method drops each database that `make` made. */
  drop(): Promise<void>;
}

/** This function makes databases on the server of a pool. */
export function mysqlDatabases(server: MysqlPool): MysqlDatabases {
  // The map keeps the work and not only the name, because the second program must wait for the same work.
  const made = new Map<string, Promise<unknown>>();
  const ask = async (sql: string): Promise<unknown> => {
    const connection = await server.getConnection();
    const [result] = await connection.query(sql);
    connection.release();
    return result;
  };
  return {
    ask,
    make: (database) => {
      const work = made.get(database) ?? ask(`CREATE DATABASE \`${database}\``);
      made.set(database, work);
      return work;
    },
    drop: async () => {
      for (const database of made.keys()) await ask(`DROP DATABASE \`${database}\``);
    },
  };
}
