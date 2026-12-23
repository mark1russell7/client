// The manifest of polite-crawler 0.7.14, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.7.14",
  "entry": "./pinned",
  "namespace": [
    "crawler",
    "pinned"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "sha256Of",
      "path": [
        "crawler",
        "pinned",
        "sha256Of"
      ],
      "description": "This function gives the SHA-256 of bytes in lowercase hexadecimal.",
      "params": [
        "bytes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bytes": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          }
        },
        "required": [
          "bytes"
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
      "name": "downloadPinned",
      "reason": "input-not-json",
      "detail": "client.pace.scheduler: an object with the method run"
    },
    {
      "name": "isNoRead",
      "reason": "overlay",
      "detail": "It tests for an instance of a class, and a JSON value is not such an instance."
    },
    {
      "name": "pinnedClient",
      "reason": "output-not-json",
      "detail": "pace.scheduler: an object with the method run"
    },
    {
      "name": "pinnedFile",
      "reason": "input-not-json",
      "detail": "client.pace.scheduler: an object with the method run"
    }
  ],
  "others": {
    "classes": [
      "NoRead"
    ],
    "values": 1,
    "types": 25
  }
};
