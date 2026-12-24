// A false network for the connections of a call. A fault plan of rigor-chaos cuts its path, as a change of the network does.
import type { Clock } from "@mark1russell7/algebra/clock";
import type { FaultPlan } from "@mark1russell7/rigor-chaos";
import { FakeConnection } from "./fake-call.js";

/** The time from the cut to the state `disconnected`, in milliseconds. */
export const DISCONNECTED_AFTER = 5_000;

/** The time from the cut, or from the start of a check with no path, to the state `failed`, in milliseconds. */
export const FAILED_AFTER = 15_000;

/**
 * The network between the two sides. Each window of the plan is one cut. The old path never comes back: a new path is there from the end of
 * the window, and only a connection with new ICE names finds it.
 */
export class FakeNetwork {
  readonly clock: Clock;
  readonly cuts: readonly { readonly from: number; readonly to: number }[];

  constructor(clock: Clock, plan: FaultPlan) {
    this.clock = clock;
    this.cuts = (plan.windows ?? []).filter((fault) => fault.kind === "cut").map((fault) => fault.window);
  }

  /** The number of the path that is there now, or `undefined` in a cut. */
  path(): number | undefined {
    const now = this.clock.now();
    if (this.cuts.some((cut) => now >= cut.from && now < cut.to)) return undefined;
    return this.cuts.filter((cut) => now >= cut.to).length;
  }
}

/** A connection on the false network. Without `notices`, this side stays `connected` after a cut, as a side that only sends. */
export class RoutedConnection extends FakeConnection {
  readonly #network: FakeNetwork;
  readonly #notices: boolean;
  #path: number | undefined;
  /** The ICE names of the last check of the path. */
  #checked = "";
  #checks = 0;

  constructor(owner: string, network: FakeNetwork, notices = true) {
    super(owner);
    this.#network = network;
    this.#notices = notices;
    const { clock } = network;
    for (const cut of network.cuts) {
      clock.after(cut.from - clock.now(), () => {
        const checks = this.#checks;
        for (const [ms, state] of [[DISCONNECTED_AFTER, "disconnected"], [FAILED_AFTER, "failed"]] as const) {
          clock.after(ms, () => {
            if (this.#notices && !this.closed && this.#checks === checks) this.become(state);
          });
        }
      });
    }
  }

  /** True when sound can go through the connection now. */
  get hasSound(): boolean {
    return !this.closed && this.#path !== undefined && this.#path === this.#network.path();
  }

  /** An offer and its answer are set. New ICE names start a check of the path. The same names keep the path of before. */
  protected override negotiated(): void {
    const names = `${this.localIce} ${String(this.remoteIce)}`;
    if (names === this.#checked) return;
    this.#checked = names;
    this.#checks += 1;
    const checks = this.#checks;
    this.#path = this.#network.path();
    if (this.#path !== undefined) return super.negotiated();
    this.become("connecting");
    this.#network.clock.after(FAILED_AFTER, () => {
      if (!this.closed && this.#checks === checks) this.become("failed");
    });
  }
}
