// The manifest of @mark1russell7/conventions 0.69.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/conventions",
  "version": "0.69.1",
  "entry": "./workspace",
  "namespace": [
    "conventions",
    "workspace"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "reportFolders",
      "path": [
        "conventions",
        "workspace",
        "reportFolders"
      ],
      "description": "This function gives the folders of the reports when the command names no folder. With `globs`, these are the package folders of the globs. Without `globs`, these are the package folders of the workspace, and also the root when its package is public and the globs leave it out. A repository can publish its root and keep a private site in its workspace. The result has absolute paths, in the order of the code units.",
      "params": [
        "root",
        "globs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "globs": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "root"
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
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its globs can name a folder outside the root"
      }
    }
  ],
  "exempt": [
    {
      "name": "globFolders",
      "reason": "overlay",
      "detail": "The procedure conventions.globFolders of the root entry covers this function."
    },
    {
      "name": "globToRegExp",
      "reason": "output-not-json",
      "detail": "RegExp"
    },
    {
      "name": "isWorkspaceFolder",
      "reason": "overlay",
      "detail": "The procedure conventions.isWorkspaceFolder of the root entry covers this function."
    },
    {
      "name": "packageFolders",
      "reason": "overlay",
      "detail": "The procedure conventions.packageFolders of the root entry covers this function."
    },
    {
      "name": "parseWorkspaceGlobs",
      "reason": "overlay",
      "detail": "The procedure conventions.parseWorkspaceGlobs of the root entry covers this function."
    },
    {
      "name": "workspaceGlobs",
      "reason": "overlay",
      "detail": "The procedure conventions.workspaceGlobs of the root entry covers this function."
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 0
  }
};
