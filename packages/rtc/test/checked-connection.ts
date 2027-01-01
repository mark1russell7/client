// A fake connection that looks at the two sides, as ICE does. It is `connected` only when each side has the last ICE name and a candidate of the other.
import type { Clock } from "@mark1russell7/algebra/clock";
import { FakeConnection } from "./fake-call.js";
import { FAILED_AFTER } from "./fake-network.js";
import type { IceCandidate, SessionDescription } from "../src/signal.js";

/** The two connections of a call of two people. */
export type Pair = CheckedConnection[];

/** A connection of a pair. It stays `new` until it has a description and a candidate of the other side. */
export class CheckedConnection extends FakeConnection {
  readonly #pair: Pair;
  readonly #clock: Clock;
  #checks = "";

  constructor(owner: string, pair: Pair, clock: Clock) {
    super(owner);
    this.#pair = pair;
    this.#clock = clock;
    pair.push(this);
  }

  /** True when this side has the last ICE name of the other side, with a candidate of that name. */
  knows(other: CheckedConnection): boolean {
    return this.remoteIce === other.localIce && this.#hasCandidate();
  }

  #hasCandidate(): boolean {
    return this.candidates.some((candidate) => candidate?.usernameFragment === this.remoteIce);
  }

  override async setRemoteDescription(description: SessionDescription): Promise<void> {
    await super.setRemoteDescription(description);
    this.#look();
  }

  override async addIceCandidate(candidate: IceCandidate | null): Promise<void> {
    if (candidate !== null && this.remote !== null && candidate.usernameFragment !== this.remoteIce) throw new Error("unknown ufrag");
    await super.addIceCandidate(candidate);
    this.#look();
  }

  protected override negotiated(): void {
    this.#look();
  }

  #look(): void {
    if (this.closed || this.signalingState !== "stable" || !this.#hasCandidate()) return;
    const names = `${this.localIce} ${String(this.remoteIce)}`;
    const other = this.#pair.find((side) => side !== this && !side.closed);
    if (other !== undefined && other.signalingState === "stable" && this.knows(other) && other.knows(this)) {
      for (const side of [this, other]) if (side.connectionState !== "connected") side.become("connected");
      return;
    }
    if (this.#checks === names) return;
    this.#checks = names;
    this.become("connecting");
    this.#clock.after(FAILED_AFTER, () => {
      if (!this.closed && this.#checks === names && this.connectionState === "connecting") this.become("failed");
    });
  }
}
