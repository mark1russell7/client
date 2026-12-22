/**
 * Importing this file registers the procedures of @procedures/room-view in the global registry:
 * `import "@procedures/room-view/register"`. The package root registers nothing.
 */

import { registerRoomViewProcedures } from "./module.js";

export * from "./module.js";

registerRoomViewProcedures();
