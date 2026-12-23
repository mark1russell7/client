/**
 * The most growth of the objects of the program for each HTTP call, in bytes. One pointer takes 8 bytes, so a structure
 * that keeps one entry for each call is above the limit. Three runs of 10,000 calls gave -0.43 to 0.44 bytes.
 */
export const OBJECT_BYTES_PER_CALL = 4;
