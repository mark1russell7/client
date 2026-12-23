/**
 * A program of SQL statements: a generator that gives each statement and gets its answer. The program has no driver, so one
 * program operates on a driver with promises and on a driver without them.
 */

/** One value of a parameter. A yes-no value is `1` or `0`. */
export type SqlCell = string | number | null;

/** One statement of SQL with its parameters. */
export interface SqlStatement {
  /**
   * A `read` gives rows. A `write` gives the count of its rows. A `define` changes a definition or a setting, and it has no parameters.
   * A `native` is one statement of a person: it gives rows and a count. The driver sends it in a way that takes no second statement.
   */
  readonly kind: "read" | "write" | "define" | "native";
  readonly text: string;
  readonly parameters: readonly SqlCell[];
}

/** One row of the answer of a statement, by the name of each column. */
export type SqlRecord = Readonly<Record<string, unknown>>;

/** The answer of a statement. */
export interface SqlAnswer {
  readonly rows: readonly SqlRecord[];
  /** The count of the rows that a write changed. */
  readonly changes: number;
}

/** A program: it gives statements, and its result comes at its end. */
export type SqlProgram<T> = Generator<SqlStatement, T, SqlAnswer>;

/** This function gives a statement that reads rows. */
export const read = (text: string, parameters: readonly SqlCell[] = []): SqlStatement => ({ kind: "read", text, parameters });

/** This function gives a statement that writes rows. */
export const write = (text: string, parameters: readonly SqlCell[] = []): SqlStatement => ({ kind: "write", text, parameters });

/** This function gives a statement that changes a definition or a setting. */
export const define = (text: string): SqlStatement => ({ kind: "define", text, parameters: [] });

/** This function gives one statement of a person. */
export const native = (text: string, parameters: readonly SqlCell[] = []): SqlStatement => ({ kind: "native", text, parameters });

/** This function does a program with a driver that answers at once. An error of a statement goes into the program, which can catch it. */
export function runNow<T>(program: SqlProgram<T>, run: (statement: SqlStatement) => SqlAnswer): T {
  let step = program.next();
  while (step.done !== true) {
    let answer: SqlAnswer;
    try {
      answer = run(step.value);
    } catch (error) {
      step = program.throw(error);
      continue;
    }
    step = program.next(answer);
  }
  return step.value;
}

/** This function does a program with a driver that answers with promises. It sends one statement at a time. */
export async function runLater<T>(program: SqlProgram<T>, run: (statement: SqlStatement) => Promise<SqlAnswer>): Promise<T> {
  let step = program.next();
  while (step.done !== true) {
    let answer: SqlAnswer;
    try {
      answer = await run(step.value);
    } catch (error) {
      step = program.throw(error);
      continue;
    }
    step = program.next(answer);
  }
  return step.value;
}
