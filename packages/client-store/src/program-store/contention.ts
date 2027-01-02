/** The file operations that Windows refuses for a moment, while another process deletes or renames the file. */

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** True for an error of a file that Windows holds for a moment: EPERM, EACCES or EBUSY. */
function isHeld(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return process.platform === "win32" && (code === "EPERM" || code === "EACCES" || code === "EBUSY");
}

/**
 * This function runs a file operation again while Windows holds the file for a moment. `FileProgramStore` and
 * `FileQueueStore` use it.
 */
export async function retryOnContention<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= 20 || !isHeld(error)) throw error;
      await pause(10 * attempt);
    }
  }
}
