/**
 * The powers of the platform that a manifest can name in its needs, and the rule of each power.
 *
 * A power follows a shape of data, not an app. Versions need a shape with a diff and an apply. Word search needs text.
 * So each power has a rule: the shapes that can have it. The line of a power names its shapes, and each one must fit.
 * The line of the schedules names operations, because a schedule starts an operation.
 *
 * A power gets a line in the manifest when one real app needs it. Import and export has no user, so it waits. It is in
 * `WAITING_POWERS`, and a line with its name is an unknown power.
 */

import type { AppShape, PowerName, ShapeKind } from "./types.js";

/** A power of the platform. */
export interface Power {
  /** The name of the power, and of its line in the needs of a manifest. */
  readonly name: PowerName;
  /** The title that a person sees. */
  readonly title: string;
  /** What a shape must give for the power, in words. */
  readonly needs: string;
  /** What the line of the power names: shapes or operations. */
  readonly names: "shapes" | "operations";
  /** This function tells if a shape can have the power. No shape can have a power whose line names operations. */
  readonly fits: (shape: AppShape) => boolean;
}

/** The kinds that only grow. They have no diff and no apply, so they cannot have versions. */
const ONLY_GROW: ReadonlySet<ShapeKind> = new Set<ShapeKind>(["stream", "event"]);

/** The kinds that hold events. */
const EVENTS: ReadonlySet<ShapeKind> = new Set<ShapeKind>(["stream", "event"]);

/** The kinds whose items have an id. A person can reply to an id, and two persons can have it open. */
const WITH_ID: ReadonlySet<ShapeKind> = new Set<ShapeKind>(["record", "table", "tree", "graph", "document", "file"]);

/** This function tells if a shape has a field of a type. */
const hasField = (shape: AppShape, type: string): boolean => (shape.fields ?? []).some((field) => field.type === type);

/** The powers of the platform, in the order of the study. */
export const POWERS: readonly Power[] = Object.freeze<Power[]>([
  { name: "pages", title: "Pages", needs: "a viewer that accepts the shape", names: "shapes", fits: () => true },
  { name: "versions", title: "Versions and proposals", needs: "a diff and an apply", names: "shapes", fits: (shape) => !ONLY_GROW.has(shape.kind) },
  { name: "events", title: "Events to and from other apps", needs: "an event with a type", names: "shapes", fits: (shape) => EVENTS.has(shape.kind) },
  { name: "sync", title: "Offline use and sync", needs: "a merge rule", names: "shapes", fits: () => true },
  {
    name: "search",
    title: "Word search",
    needs: "text",
    names: "shapes",
    fits: (shape) => shape.kind === "document" || hasField(shape, "text"),
  },
  { name: "notifications", title: "Notifications", needs: "an event, and a person who wants it", names: "shapes", fits: (shape) => EVENTS.has(shape.kind) },
  { name: "files", title: "Files", needs: "bytes", names: "shapes", fits: (shape) => shape.kind === "file" || hasField(shape, "bytes") },
  { name: "comments", title: "Comments and threads", needs: "an id to reply to", names: "shapes", fits: (shape) => WITH_ID.has(shape.kind) },
  { name: "schedules", title: "Clocks and schedules", needs: "an operation", names: "operations", fits: () => false },
  { name: "presence", title: "Presence", needs: "an id that two persons can have open", names: "shapes", fits: (shape) => WITH_ID.has(shape.kind) },
]);

/** The powers that wait for their first app. A manifest cannot name them yet. */
export const WAITING_POWERS: readonly string[] = Object.freeze(["exchange"]);

/** The names of the known powers. */
export const POWER_NAMES: readonly PowerName[] = Object.freeze(POWERS.map((power) => power.name));

/** This function gives the power of a name, or undefined for an unknown name. */
export function powerOf(name: string): Power | undefined {
  return POWERS.find((power) => power.name === name);
}

/** This function gives the names of the powers that a shape can have, in the order of `POWERS`. */
export function powersOfShape(shape: AppShape): PowerName[] {
  return POWERS.filter((power) => power.fits(shape)).map((power) => power.name);
}
