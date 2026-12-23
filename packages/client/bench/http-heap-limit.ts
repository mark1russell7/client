/**
 * The most growth of the objects of the program for each HTTP call, in bytes. One pointer takes 8 bytes, so a structure
 * that keeps one entry for each call is above the limit. Three runs of 10,000 calls gave -0.43 to 0.44 bytes.
 */
export const OBJECT_BYTES_PER_CALL = 4;

/** The calls of one window of the test, and of its warm-up. */
export const HEAP_WINDOW_CALLS = 8000;

/**
 * The windows of the run with no leak before its verdict. A table that doubles one time is not a leak, but in one window
 * it can go above the limit. One run on Node.js 22 gave 41,376 bytes in 8,000 calls, and 32,768 of them were one table.
 * More windows make the part of such a table small. A leak grows in each window, so its bytes for each call stay the same.
 */
export const HEAP_WINDOWS = 3;
