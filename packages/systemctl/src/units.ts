/**
 * The names that `systemctl` gets: units and properties. A name cannot start with `-`, so
 * `systemctl` cannot read it as an option. A unit name cannot have a glob, so one call cannot
 * change units that the caller does not name.
 */

import * as z from "zod";

/** The characters of a unit name of systemd, with the escape `\x2d`. A glob has other characters. */
export const UNIT_NAME: RegExp = /^(?!-)[A-Za-z0-9:_.@\\-]+$/;

/** A unit name, for example `nginx.service` or `backup@daily.timer` */
export const UnitSchema: z.ZodString = z.string().max(256).regex(UNIT_NAME, "a unit name has no glob, space or first -");

/** The name of a unit property, for example `ActiveState` or `MemoryMax` */
export const PROPERTY_NAME: RegExp = /^[A-Za-z][A-Za-z0-9]*$/;

/** A unit property name */
export const PropertySchema: z.ZodString = z.string().max(128).regex(PROPERTY_NAME, "a property name has only letters and digits");
