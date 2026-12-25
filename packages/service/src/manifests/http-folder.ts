// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./http-folder",
  "namespace": [
    "service",
    "httpFolder"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "contentTypeOf",
      "path": [
        "service",
        "httpFolder",
        "contentTypeOf"
      ],
      "description": "This function gives the content type of a file from the extension of its name. An extension that the table does not have gives `UNKNOWN_CONTENT_TYPE`.",
      "params": [
        "file",
        "types"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string",
            "description": "The name or the path of the file."
          },
          "types": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            },
            "description": "The table of the content types. The default is `WEB_CONTENT_TYPES`."
          }
        },
        "required": [
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "folderHandler",
      "reason": "output-not-json",
      "detail": "RequestHandler"
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 2
  }
};
