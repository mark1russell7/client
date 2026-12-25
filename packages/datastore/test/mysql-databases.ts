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

/** The number of databases that the cleanup drops together. The server permits 151 connections, and the programs under test have their own. */
const DROPS_TOGETHER = 8;

/**
 * These statements stop the wait for the disk at each change of a table. A server of the CI job lives for one job, so its data needs
 * no safety after a crash. MySQL 8 waits for the disk several times for each new table, and its tests then need three times the time
 * of MariaDB. A server that does not know a statement, for example MariaDB with the last one, keeps its own way.
 */
const WITHOUT_DISK_WAITS = ["SET GLOBAL sync_binlog = 0", "SET GLOBAL innodb_flush_log_at_trx_commit = 0", "ALTER INSTANCE DISABLE INNODB REDO_LOG"];

/** This function gives the statements for the server of this run. Only a CI job has some: on another computer the server can hold the data of a person. */
const firstStatements = (): readonly string[] => (process.env["CI"] === "true" ? WITHOUT_DISK_WAITS : []);

/** This function makes databases on the server of a pool. The server gets the statements of `first` before its first database. */
export function mysqlDatabases(server: MysqlPool, first: readonly string[] = firstStatements()): MysqlDatabases {
  // The map keeps the work and not only the name, because the second program must wait for the same work.
  const made = new Map<string, Promise<unknown>>();
  const ask = async (sql: string): Promise<unknown> => {
    const connection = await server.getConnection();
    try {
      const [result] = await connection.query(sql);
      return result;
    } finally {
      connection.release();
    }
  };
  const ready = Promise.allSettled(first.map(ask));
  return {
    ask,
    make: (database) => {
      const work = made.get(database) ?? ready.then(() => ask(`CREATE DATABASE \`${database}\``));
      made.set(database, work);
      return work;
    },
    drop: async () => {
      // A drop waits for the disk of the server, so the drops go side by side.
      const left = [...made.keys()];
      const work = async (): Promise<void> => {
        for (let database = left.pop(); database !== undefined; database = left.pop()) await ask(`DROP DATABASE \`${database}\``);
      };
      await Promise.all(Array.from({ length: DROPS_TOGETHER }, work));
    },
  };
}
