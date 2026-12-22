/**
 * Importing this file registers the procedures of @procedures/electrical in the global registry, and adds the electrical
 * layer to the procedures `room.*`: `import "@procedures/electrical/register"`. The package root registers nothing.
 */

import { registerRoomAddOn } from "@procedures/room-view";
import { electricalRoomAddOn, registerElectricalProcedures } from "./module.js";

export * from "./module.js";

registerElectricalProcedures();
registerRoomAddOn(electricalRoomAddOn());
