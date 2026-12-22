/**
 * The add-ons of the procedures `room.*`: one topic each, for example electrical. The core names no topic.
 *
 * A host gives its add-ons to `createRoomViewModule`. The CLI and the MCP host have no such call: they import the
 * `./register` entry of each package. So the `./register` entry of an add-on package calls `registerRoomAddOn`, and the
 * default module reads the registered add-ons at each call.
 */

import type { AddOn } from "@mark1russell7/room-view";
import type { AddOnMarks } from "@mark1russell7/room-view/marks";

/** One add-on of the room model, as a package gives it to the procedures `room.*`. */
export interface RoomAddOn {
  /** The add-on that reads and checks the layer. Its `schema` is the name of the layer, for example `electrical/1`. */
  readonly addOn: AddOn<unknown>;
  /** The marks of the layer. An add-on with no marks has none, and `room.marks` names its layer in `unread`. */
  readonly marks?: AddOnMarks<unknown> | undefined;
}

/**
 * This function makes a `RoomAddOn` from a typed add-on and its marks.
 *
 * The core calls each function of an add-on only with a layer that `parse` of the same add-on gave. So the type of the
 * layer is not in the list of a host.
 *
 * @throws RangeError when the marks are for a different layer
 */
export function roomAddOn<Layer>(addOn: AddOn<Layer>, marks?: AddOnMarks<Layer>): RoomAddOn {
  if (marks !== undefined && marks.schema !== addOn.schema) throw new RangeError(`The marks of the layer "${marks.schema}" do not fit the add-on "${addOn.schema}".`);
  return { addOn: addOn as AddOn<unknown>, marks: marks as AddOnMarks<unknown> | undefined };
}

const registered = new Map<string, RoomAddOn>();

/** This function adds an add-on to the default module. A second add-on of one layer replaces the first one. */
export function registerRoomAddOn(addOn: RoomAddOn): void {
  registered.set(addOn.addOn.schema, addOn);
}

/** This function gives the registered add-ons, in the order of their registration. */
export function registeredRoomAddOns(): readonly RoomAddOn[] {
  return [...registered.values()];
}
