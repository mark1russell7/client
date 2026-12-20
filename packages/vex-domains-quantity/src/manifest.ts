// The manifest of @mark1russell7/vex-domains 0.20.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/vex-domains",
  "version": "0.20.5",
  "entry": "./quantity",
  "namespace": [
    "vex",
    "domains",
    "quantity"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "isQuantityValue",
      "path": [
        "vex",
        "domains",
        "quantity",
        "isQuantityValue"
      ],
      "description": "This function tells if a value is a quantity of the domain. A quantity is a plain object with only the fields `value` and `unit`. Its value is a number, and its unit is canonical. The check `valid` of the domain refuses a number that is not finite.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 1,
    "types": 2
  }
};
