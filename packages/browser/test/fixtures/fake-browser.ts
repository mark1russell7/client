// A fake browser for the tests of pipeLauncher. Node.js starts this file as a child process.
// The file reads the messages on the file descriptor 3, and writes the answers on the file
// descriptor 4. A NUL byte ends each message, as with the flag --remote-debugging-pipe.
//
// The methods:
// - "Echo" gives the parameters as the result.
// - "Split" writes the answer in two parts, 50 ms apart.
// - "Pair" writes an event and the answer in one write.
// - "Pid" gives the process id of this program.
// - "Child" starts a child process that ignores SIGHUP and the end of the pipe, and gives its process id.
// - "Noise" writes the text "first" and the count "bytes" of characters to the standard error, then gives the count.
// - "Trace" gives the trace context of its environment.
// - "Exit" writes the text "stderr" to the standard error, and exits with the code "code".
//
// At the end of the pipe, the program exits with the code 0. With the flag --stay, the program
// does not stop at the end of the pipe. Then only a kill stops it. With the flag --deaf, it also
// ignores SIGTERM, and only SIGKILL stops it.

import { spawn } from "node:child_process";
import { Socket } from "node:net";

const input = new Socket({ fd: 3, readable: true, writable: false });
const output = new Socket({ fd: 4, readable: false, writable: true });
const deaf = process.argv.includes("--deaf");
const stay = deaf || process.argv.includes("--stay");
if (deaf) process.on("SIGTERM", () => {});

const frame = (value: unknown): Buffer => Buffer.from(`${JSON.stringify(value)}\0`, "utf8");

interface Message {
  readonly id: number;
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

function answer(message: Message): unknown {
  const { id, method, params = {} } = message;
  if (method === "Echo") return output.write(frame({ id, result: params }));
  if (method === "Split") {
    const bytes = frame({ id, result: { split: true } });
    output.write(bytes.subarray(0, 5));
    return setTimeout(() => output.write(bytes.subarray(5)), 50);
  }
  if (method === "Pair") return output.write(Buffer.concat([frame({ method: "Fake.event", params: { n: 1 } }), frame({ id, result: { pair: true } })]));
  if (method === "Pid") return output.write(frame({ id, result: { pid: process.pid } }));
  if (method === "Child") {
    const child = spawn(process.execPath, ["-e", "process.on('SIGHUP', () => {}); setInterval(() => {}, 1000)"], { stdio: "ignore" });
    return output.write(frame({ id, result: { pid: child.pid } }));
  }
  if (method === "Noise") {
    const bytes = Number(params["bytes"]);
    return process.stderr.write(String(params["first"] ?? "") + "x".repeat(bytes), () => output.write(frame({ id, result: { bytes } })));
  }
  if (method === "Trace") return output.write(frame({ id, result: { traceparent: process.env["TRACEPARENT"] ?? null } }));
  if (method === "Exit") {
    process.stderr.write(String(params["stderr"] ?? ""), () => process.exit(Number(params["code"] ?? 0)));
    return undefined;
  }
  return output.write(frame({ id, error: { code: -32601, message: `${method} was not found` } }));
}

let pending = Buffer.alloc(0);
input.on("data", (chunk: Buffer) => {
  pending = Buffer.concat([pending, chunk]);
  let index = pending.indexOf(0);
  while (index !== -1) {
    answer(JSON.parse(pending.subarray(0, index).toString("utf8")) as Message);
    pending = pending.subarray(index + 1);
    index = pending.indexOf(0);
  }
});
input.on("end", () => {
  if (!stay) process.exit(0);
});
if (stay) setInterval(() => {}, 1000);
