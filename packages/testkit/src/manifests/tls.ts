// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./tls",
  "namespace": [
    "testkit",
    "tls"
  ],
  "$defs": {
    "TestCertificateOptions": {
      "type": "object",
      "properties": {
        "names": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The DNS names and the IP addresses of the server, one or more. The first name is also the common name."
        },
        "from": {
          "type": "number",
          "description": "The time in ms of the start of the validity. The default is the time of the call, less one hour."
        },
        "days": {
          "type": "number",
          "description": "The days of the validity. The default is 1."
        }
      },
      "required": [
        "names"
      ]
    }
  },
  "procedures": [
    {
      "name": "checkTestCertificateOptions",
      "path": [
        "testkit",
        "tls",
        "checkTestCertificateOptions"
      ],
      "description": "This function gives each problem of the options of `testCertificates`. An empty list means that the options are valid.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/TestCertificateOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "testCertificates",
      "reason": "overlay",
      "detail": "The result holds private keys. A key is not an output of a procedure."
    },
    {
      "name": "trustCertificate",
      "reason": "overlay",
      "detail": "It changes the authorities of its own process, and it gives a function that puts them back."
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 2
  }
};
