// The manifest of @mark1russell7/quantity 0.4.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/quantity",
  "version": "0.4.8",
  "entry": "./schema",
  "namespace": [
    "quantity",
    "schema"
  ],
  "$defs": {},
  "procedures": [],
  "exempt": [
    {
      "name": "extentSchema",
      "reason": "overlay",
      "detail": "The hand-written procedure quantity.schema.extentSchema of this package has this name. It gives the JSON Schema of the Zod schema."
    },
    {
      "name": "isQuantitySchema",
      "reason": "overlay",
      "detail": "Its input is a Zod schema, an object with methods. JSON cannot carry it."
    },
    {
      "name": "quantitySchema",
      "reason": "overlay",
      "detail": "The hand-written procedure quantity.schema.quantitySchema of this package has this name. It gives the JSON Schema of the Zod schema."
    },
    {
      "name": "unitSchema",
      "reason": "overlay",
      "detail": "The hand-written procedure quantity.schema.unitSchema of this package has this name. It gives the JSON Schema of the Zod schema."
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 2
  }
};
