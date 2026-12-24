/**
 * The part that the runner of the service gives to a transport. The host wraps the parts of its faces
 * and its listeners, and each wrapper gives the part on: a face then has the name of its part, the
 * instruments of the loops and the call context of the runner.
 */

import { afterEach, describe, expect, it } from "vitest";
import { service, type Lifecycle, type TransportImpl } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { createRegistry, ms, seconds } from "@procedures/client";
import { createProcedureHost } from "./index.js";

const lives: Lifecycle[] = [];

afterEach(async () => {
  for (const life of lives.splice(0)) {
    await life.shutdown("the test ended");
    await life.done;
  }
});

describe("the parts of a face", () => {
  it("get the part of the runner, with its name, its kind and its call context", async () => {
    const parts: unknown[] = [];
    const impl: TransportImpl = {
      start: async (_signal, _life, part) => void parts.push(part),
      stopIntake: async () => undefined,
      drain: async () => undefined,
      inFlight: () => 0,
      close: async () => undefined,
    };
    const host = createProcedureHost({ name: "part", registry: createRegistry({ name: "part", procedures: [] }), faces: { own: () => ({ parts: impl }) } });
    const svc = service("part")
      .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
      .liveness({ type: "window", failAfter: seconds(45) })
      .startup(seconds(10))
      .phase("stop intake", ms(200))
      .phase("drain", ms(200))
      .phase("close transports", ms(200))
      .phase("stop the poller", ms(100))
      .cooperativeWindow(ms(1000))
      .cooperativeFloor("none")
      .onRepeatSignal("ignore");
    lives.push(await host.declare(svc).run({ process: fakeProcess() }));
    expect(parts).toEqual([expect.objectContaining({ name: "part.own", kind: "server" })]);
    expect(parts[0]).toHaveProperty("callContext");
  });
});
