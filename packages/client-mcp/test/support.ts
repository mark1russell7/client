/**
 * The shared parts of the tests of this package: the clean-up after each test, a listener on a free
 * port of loopback, and a wait for a condition. No file of the package has them.
 */

import { afterEach } from "vitest";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/** A step of the clean-up of a test. */
export type Cleanup = () => unknown;

/**
 * This function gives the list of the clean-up steps of a test file. After each test, the steps run
 * from the last to the first. Each step runs, and an error of a step fails the test.
 */
export function cleanupAfterEach(): Cleanup[] {
  const cleanups: Cleanup[] = [];
  afterEach(async () => {
    const errors: unknown[] = [];
    for (const cleanup of cleanups.splice(0).reverse()) {
      try {
        await cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "The clean-up of the test failed");
  });
  return cleanups;
}

/** The handler of an HTTP face: true when it answers the request. */
export type Handle = (req: IncomingMessage, res: ServerResponse) => boolean;

/**
 * This function serves a handler on a listener of the test, on a free port of loopback, and gives
 * the URL of the endpoint `/mcp`. The face has no listener of its own. Another path gets 404.
 */
export async function serve(handle: Handle, cleanups: Cleanup[]): Promise<URL> {
  const listener = createServer((req, res) => {
    if (handle(req, res)) return;
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  cleanups.push(
    () =>
      new Promise<void>((resolve) => {
        listener.close(() => resolve());
        listener.closeAllConnections();
      }),
  );
  return new URL(`http://127.0.0.1:${(listener.address() as AddressInfo).port}/mcp`);
}

/** This function waits until the condition is true. It throws after the time limit. */
export async function until(check: () => boolean, timeoutMs = 5_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > end) throw new Error(`The condition is not true after ${timeoutMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
