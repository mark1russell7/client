/**
 * The service of the host tests: short stages, so a stop ends in a moment. A test that needs another
 * stage gives it, for example `serviceOf("t", { drain: ms(50) })`.
 */

import { service, type ServiceBuilder } from "@mark1russell7/service";
import { ms, seconds } from "@procedures/client";

type Stage = Parameters<ServiceBuilder["phase"]>[1];

/** The stages that a test can set. */
export interface TestStages {
  readonly failReadiness?: Stage;
  readonly drain?: Stage;
  readonly closeTransports?: Stage;
  /** The time between the start of the drain and the cooperative abort, counted from the end of the drain. */
  readonly window?: Stage;
}

/** This function gives a new service with the health policies and the short stages of the tests. */
export function serviceOf(name: string, stages: TestStages = {}): ServiceBuilder {
  return service(name)
    .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
    .liveness({ type: "window", failAfter: seconds(45) })
    .startup(seconds(10))
    .phase("fail readiness", stages.failReadiness ?? ms(10))
    .phase("stop intake", ms(500))
    .phase("drain", stages.drain ?? ms(1000))
    .phase("close transports", stages.closeTransports ?? ms(500))
    .phase("stop the poller", ms(100))
    .phase("tear down dependencies", ms(500))
    .phase("close the health server", ms(100))
    .cooperativeWindow(stages.window ?? ms(500))
    .onRepeatSignal("ignore");
}

/** This function gives the service of `serviceOf()` with the abort at the start of the drain, as the profile `ephemeral` has. */
export function abortingServiceOf(name: string): ServiceBuilder {
  return serviceOf(name, { window: ms(1000) }).cooperativeFloor("none");
}
