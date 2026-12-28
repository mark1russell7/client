/**
 * The false network of the tests: an HTTP server on the loopback address, and a host of the tools that starts no program.
 * No test sends a packet to another computer.
 */

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { ToolHost, ToolOutput } from "@mark1russell7/netdiag/tools";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import { createNetdiagModule, type NetdiagOptions } from "../src/module.js";

/** The address of the server of the tests. */
export const SERVER = "127.0.0.1";
/** The scope of the tests: this computer. */
export const GRANTS = [{ kind: "range", cidr: "127.0.0.0/8", basis: "owned" }];

/** One step of a visit, with the fields that the tests read. */
export interface Step {
  readonly kind: "fact" | "problem";
  readonly role: string;
  readonly host: string;
  readonly fact?: { readonly kind: string; readonly value: Record<string, unknown> };
  readonly problem?: string;
}

const PING = [
  `PING ${SERVER} (${SERVER}) 56(84) bytes of data.`,
  `64 bytes from ${SERVER}: icmp_seq=1 ttl=64 time=0.045 ms`,
  "",
  `--- ${SERVER} ping statistics ---`,
  "1 packets transmitted, 1 received, 0% packet loss, time 0ms",
  "",
].join("\n");

/** This function gives a host of the tools that has only ping, and the commands that it got. */
export function fakeTools(): { readonly host: ToolHost; readonly commands: string[] } {
  const commands: string[] = [];
  const answer = (command: string, args: readonly string[]): ToolOutput => {
    if (command !== "ping") return { exitCode: 127, stdout: "", stderr: "", error: `spawn ${command} ENOENT` };
    return { exitCode: 0, stdout: args.includes("-V") ? "ping from iputils 20240117\n" : PING, stderr: "" };
  };
  return {
    commands,
    host: {
      platform: "linux",
      run: async (command, args) => {
        commands.push([command, ...args].join(" "));
        return answer(command, args);
      },
    },
  };
}

/** This function calls one procedure below `netdiag` in this process, with the tracing interceptor of the client. */
export async function call<T>(options: NetdiagOptions, path: readonly string[], input: unknown, signal?: AbortSignal): Promise<T> {
  const full = ["netdiag", ...path];
  const invoked = await invokePath(full, input, { registry: createRegistry(createNetdiagModule(options)), interceptors: [tracingInterceptor({ onSpan: () => undefined })], ...(signal === undefined ? {} : { signal }) });
  return (await outputValue(invoked, full)) as T;
}

/** This function starts the server on a free port of the loopback address. */
export async function listen(): Promise<{ readonly port: number; close(): Promise<void> }> {
  const server = createServer((_request, response) => response.end("shop"));
  await new Promise<void>((resolve) => server.listen(0, SERVER, resolve));
  return { port: (server.address() as AddressInfo).port, close: () => new Promise<void>((resolve) => void server.close(() => resolve())) };
}
