/** The cases of the work test: the four slower cases of `core.bench.ts`. */
export const CALL_WORK_CASES = ["exec-one-call", "exec-chain-50", "exec-map-100", "hydrate-200-refs"] as const;
export type CallWorkCase = (typeof CALL_WORK_CASES)[number];

/** The flags of the arm. They turn the optimizing compilers off, because compiled code can leave out an allocation. */
export const CALL_WORK_FLAGS = ["--expose-gc", "--no-opt", "--no-maglev", "--no-sparkplug", "--import", "tsx"] as const;

/** The least major version of Node.js for the gate. An older version has no measured count. */
export const CALL_WORK_NODE = 26;

/** The work of one call of a case. */
export interface CallWork {
  readonly case: CallWorkCase;
  /** The JavaScript function calls. The functions of Node.js and of the engine do not count. */
  readonly functionCalls: number;
  /** The bytes that the heap allocates, or null for a Node.js that does not count them. No gate reads them: they have noise. */
  readonly bytes: number | null;
  /** The functions with the most calls: the file, the name and its place in the file. */
  readonly top: ReadonlyArray<{ readonly name: string; readonly calls: number }>;
}

/**
 * The most function calls of one call of each case. The count has no noise: two runs of one tree give the same number.
 * Each limit is the count of this tree (246, 12,785, 16,060 and 11,447), plus 5 to 6 % for a new version of a dependency.
 * The counts come from Node.js 26, so the gate runs only there (`CALL_WORK_NODE`).
 * Before the shared plan of the chains (`SHARED_CHAIN` of `program.ts`), the counts were 264, 16,636, 16,411 and 12,047.
 * Before the fill plans, they were 262, 20,503, 19,060 and 31,930.
 */
export const CALL_WORK_LIMITS: Readonly<Record<CallWorkCase, number>> = {
  "exec-one-call": 260,
  "exec-chain-50": 13_500,
  "exec-map-100": 16_900,
  "hydrate-200-refs": 12_100,
};
