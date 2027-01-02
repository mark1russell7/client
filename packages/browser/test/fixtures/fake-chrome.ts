// A fake Chrome for the telemetry tests. Node.js starts this file as a child process. The file answers
// the messages of the protocol as the fake browser of `fake-cdp.ts` does, on the file descriptors 3 and 4.

import { Socket } from "node:net";
// @ts-expect-error Node.js runs this file as it is, so the import has the extension .ts
import { FakeBrowser } from "../fake-cdp.ts";

const input = new Socket({ fd: 3, readable: true, writable: false });
const output = new Socket({ fd: 4, readable: false, writable: true });
const fake = new FakeBrowser();
fake.onMessage((message) => void output.write(`${message}\0`));
fake.onClose(() => output.end(() => process.exit(0)));

let pending = "";
input.setEncoding("utf8");
input.on("data", (chunk: string) => {
  const parts = (pending + chunk).split("\0");
  pending = parts.pop()!;
  for (const part of parts) fake.send(part);
});
input.on("end", () => process.exit(0));
