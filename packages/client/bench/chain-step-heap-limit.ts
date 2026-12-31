/** The flags of the arm. They turn the optimizing compilers off, because compiled code can leave out an allocation. */
export const CHAIN_HEAP_FLAGS = ["--expose-gc", "--no-opt", "--no-maglev", "--no-sparkplug", "--import", "tsx"] as const;

/** The least major version of Node.js for the gate. An older version does not count the allocated bytes. */
export const CHAIN_HEAP_NODE = 26;

/** The steps of the two chains that the arm compares. */
export const CHAIN_HEAP_STEPS = { many: 200, few: 1 } as const;

/**
 * The most bytes of one more step. The limit comes from ten processes of this tree, on Node.js 26.15.0: they gave 30,517 to
 * 30,666 bytes. The limit is the most of them plus ten times their spread (149 bytes), rounded up.
 *
 * The chain without its shared plan (`SHARED_CHAIN` of `program.ts`) gave 35,028 to 35,122 bytes, thus the gate sees it.
 * The tree before the shared plan gave 46,083 to 46,244 bytes.
 */
export const CHAIN_HEAP_LIMIT = 32_200;

/** The bytes that one process measured. */
export interface ChainStepHeap {
  /** The bytes that one call of the long chain allocates. */
  readonly many: number;
  /** The bytes that one call of the short chain allocates. */
  readonly few: number;
  /** The bytes of one more step: the excess of the long chain, divided by its extra steps. */
  readonly step: number;
}
