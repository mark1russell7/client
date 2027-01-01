/**
 * The forms of the places of the passes that `bench/slow-clock.ts` compares. The form `limited` is the form of the package. The other
 * forms are here only, for the comparison and for the tests that show the fault.
 */

import { semaphore } from "@mark1russell7/collections";
import { PassSlots, SLOW_RUN_MS, type NextView } from "../src/storage/pass-slots.js";
import type { Clock } from "@procedures/client";

/** The methods of the places that the materializer calls. */
export type Places = Pick<PassSlots, "run" | "note" | "forget">;

const NO_NEXT: NextView = async () => undefined;

/** All passes wait in one queue. With `givesBack`, a pass that held its place for too long goes to the end of the queue before its next view. */
function oneQueue(places: number, clock: Clock, givesBack: boolean): Places {
  const all = semaphore(places);
  return {
    async run(_partition, pass) {
      let release = await all.acquire();
      let since = clock.now();
      const next: NextView = async () => {
        if (clock.now() - since > SLOW_RUN_MS) {
          release();
          release = await all.acquire();
          since = clock.now();
        }
        return undefined;
      };
      try {
        return await pass(givesBack ? next : NO_NEXT);
      } finally {
        release();
      }
    },
    note: () => false,
    forget: () => undefined,
  };
}

/** The slow places of the package, with no limit of a run. Without `givesBack`, no pass gives its place back. */
function slowPlaces(places: number, clock: Clock, givesBack: boolean): Places {
  const slots = new PassSlots(places, clock);
  return {
    run: (partition, pass, onPlace) => slots.run(partition, (next) => pass(givesBack ? async () => void (await next()) : NO_NEXT), onPlace),
    note: (partition, view, runMs) => slots.note(partition, view, runMs),
    forget: (partition, view) => slots.forget(partition, view),
  };
}

/** The forms, by name. */
export const PASS_ARMS = {
  "one-queue": (places: number, clock: Clock): Places => oneQueue(places, clock, false),
  "slow-places": (places: number, clock: Clock): Places => slowPlaces(places, clock, false),
  "give-back": (places: number, clock: Clock): Places => oneQueue(places, clock, true),
  both: (places: number, clock: Clock): Places => slowPlaces(places, clock, true),
  limited: (places: number, clock: Clock): Places => new PassSlots(places, clock),
} as const;

/** The name of a form. */
export type PassArm = keyof typeof PASS_ARMS;
