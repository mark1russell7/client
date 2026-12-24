/**
 * The close of the fault proxy after a reset that meets the end of the other side. Node.js refuses the reset of a socket
 * whose shutdown still runs, and that socket gives no `close`. Then `close()` of the proxy waited with no end, and each
 * fault suite that restarts a host could stop at its hook. The file `patches/@mark1russell7__rigor-proxy@0.5.3.patch`
 * holds the repair until a release of the proxy has it.
 */

import { once } from "node:events";
import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import { startFaultProxy, type ConnectionSummary, type ProxyOptions } from "@mark1russell7/rigor-proxy";
import { expect, it } from "vitest";

/** This plan resets the first connection at the second write of the client. */
const PLAN: ProxyOptions["plan"] = { format: "rigor-faults/1", seed: 1, faults: [{ connection: 0, direction: "up", kind: "reset", at: { frame: 1 } }] };

it("closes after a reset in the same turn of the loop as the end of the target", async () => {
  let client: Socket | undefined;
  // The client writes when the end of the target is out, so the proxy reads the end and the write in one turn
  const target = createServer((socket) => {
    socket.on("error", () => undefined);
    socket.once("data", () => socket.end(() => client?.write("b")));
  });
  target.listen(0, "127.0.0.1");
  await once(target, "listening");

  let fired = (): void => undefined;
  const reset = new Promise<void>((resolve) => (fired = resolve));
  const closed: ConnectionSummary[] = [];
  const proxy = await startFaultProxy({ target: { port: (target.address() as AddressInfo).port }, plan: PLAN, onFault: fired, onClose: (summary) => closed.push(summary) });
  client = connect({ port: proxy.port, host: "127.0.0.1", allowHalfOpen: true });
  client.on("error", () => undefined);
  client.write("a");
  await reset;

  // Without the repair, this close has no end
  await proxy.close();
  expect(closed).toMatchObject([{ connection: 0, end: "reset" }]);

  client.destroy();
  target.close();
});
