/**
 * The powers of the platform that a manifest can name in its needs, and the rule of each power.
 *
 * A power follows a shape of data, not an app. Versions need a shape with a diff and an apply. Word search needs text.
 * So each power has a rule: the shapes that can have it. An app gets a power only when one of its shapes can have it.
 *
 * A power gets a line in the manifest when two real apps need it. Schedules, presence, and import and export have
 * fewer users, so they wait. They are in `WAITING_POWERS`, and a need of one of them is an unknown power.
 */

import type { AppShape, ShapeKind } from "./types.js";

/** A power of the platform. */
export interface Power {
  /** The name of the power in the needs of a manifest. */
  readonly name: string;
  /** The title that a person sees. */
  readonly title: string;
  /** What a shape must give for the power, in words. */
  readonly needs: string;
  /** This function tells if a shape can have the power. */
  readonly fits: (shape: AppShape) => boolean;
}

/** The kinds that only grow. They have no diff and no apply, so they cannot have versions. */
const ONLY_GROW: ReadonlySet<ShapeKind> = new Set<ShapeKind>(["stream", "event"]);

/** The kinds that hold events. */
const EVENTS: ReadonlySet<ShapeKind> = new Set<ShapeKind>(["stream", "event"]);

/** The kinds whose items have an id that a person can reply to. */
const WITH_ID: ReadonlySet<ShapeKind> = new Set<ShapeKind>(["record", "table", "tree", "graph", "document", "file"]);

/** This function tells if a shape has a field of a type. */
const hasField = (shape: AppShape, type: string): boolean => (shape.fields ?? []).some((field) => field.type === type);

/** The powers of the platform, in the order of the study. */
export const POWERS: readonly Power[] = Object.freeze<Power[]>([
  { name: "pages", title: "Pages", needs: "a viewer that accepts the shape", fits: () => true },
  { name: "versions", title: "Versions and proposals", needs: "a diff and an apply", fits: (shape) => !ONLY_GROW.has(shape.kind) },
  { name: "events", title: "Events to and from other apps", needs: "an event with a type", fits: (shape) => EVENTS.has(shape.kind) },
  { name: "sync", title: "Offline use and sync", needs: "a merge rule", fits: () => true },
  {
    name: "search",
    title: "Word search",
    needs: "text",
    fits: (shape) => shape.kind === "document" || hasField(shape, "text"),
  },
  { name: "notifications", title: "Notifications", needs: "an event, and a person who wants it", fits: (shape) => EVENTS.has(shape.kind) },
  { name: "files", title: "Files", needs: "bytes", fits: (shape) => shape.kind === "file" || hasField(shape, "bytes") },
  { name: "comments", title: "Comments and threads", needs: "an id to reply to", fits: (shape) => WITH_ID.has(shape.kind) },
]);

/** The powers that wait for a second app. A manifest cannot name them yet. */
export const WAITING_POWERS: readonly string[] = Object.freeze(["schedules", "presence", "exchange"]);

/** The names of the known powers. */
export const POWER_NAMES: readonly string[] = Object.freeze(POWERS.map((power) => power.name));

/** This function gives the power of a name, or undefined for an unknown name. */
export function powerOf(name: string): Power | undefined {
  return POWERS.find((power) => power.name === name);
}

/** This function gives the names of the powers that a shape can have, in the order of `POWERS`. */
export function powersOfShape(shape: AppShape): string[] {
  return POWERS.filter((power) => power.fits(shape)).map((power) => power.name);
}
