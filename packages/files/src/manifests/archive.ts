// The manifest of @mark1russell7/files 0.0.13, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/files",
  "version": "0.0.13",
  "entry": "./archive",
  "namespace": [
    "files",
    "archive"
  ],
  "$defs": {
    "ArchiveEntry": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The path of the file in the archive, with `/` separators. Join it to a folder only after a check with `isInside`."
        },
        "bytes": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0,
            "maximum": 255
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Uint8Array",
          "description": "The uncompressed bytes of the file."
        },
        "modified": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "format": "date-time",
              "x-procedures-codec": "date"
            }
          ],
          "description": "The time of the last change of the file, or `null` when the archive has no valid time."
        }
      },
      "required": [
        "name",
        "bytes",
        "modified"
      ]
    },
    "ArchiveError": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "bad-record",
            "crc",
            "encrypted",
            "inflate",
            "limit",
            "method",
            "multi-disk",
            "not-zip",
            "size",
            "truncated",
            "zip64"
          ]
        },
        "message": {
          "type": "string",
          "description": "The cause, in one sentence."
        },
        "entry": {
          "type": "string",
          "description": "The name of the entry with the error, when the error is in one entry."
        }
      },
      "required": [
        "kind",
        "message"
      ]
    },
    "ArchiveLimits": {
      "type": "object",
      "properties": {
        "entryBytes": {
          "type": "number",
          "description": "The largest uncompressed size of one entry. The default is `DEFAULT_ARCHIVE_LIMITS.entryBytes`."
        },
        "totalBytes": {
          "type": "number",
          "description": "The largest sum of the uncompressed sizes of all entries. The default is `DEFAULT_ARCHIVE_LIMITS.totalBytes`."
        },
        "entries": {
          "type": "number",
          "description": "The largest count of entries in the central directory. The default is `DEFAULT_ARCHIVE_LIMITS.entries`."
        }
      }
    },
    "ArchiveResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/ArchiveError"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "entries": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ArchiveEntry"
              }
            }
          },
          "required": [
            "ok",
            "entries"
          ]
        }
      ]
    },
    "ZipEntryInfo": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The path of the file in the archive, with `/` separators. Join it to a folder only after a check with `isInside`."
        },
        "method": {
          "enum": [
            0,
            8
          ],
          "description": "The method: 0 (stored) or 8 (deflate)."
        },
        "crc": {
          "type": "number",
          "description": "The CRC-32 of the uncompressed bytes."
        },
        "compressedSize": {
          "type": "number",
          "description": "The size of the data in the archive."
        },
        "size": {
          "type": "number",
          "description": "The uncompressed size."
        },
        "offset": {
          "type": "number",
          "description": "The offset of the local header of the entry in the archive."
        },
        "modified": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "format": "date-time",
              "x-procedures-codec": "date"
            }
          ],
          "description": "The time of the last change of the file, or `null` when the archive has no valid time."
        }
      },
      "required": [
        "name",
        "method",
        "crc",
        "compressedSize",
        "size",
        "offset",
        "modified"
      ]
    },
    "ZipListResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/ArchiveError"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "entries": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ZipEntryInfo"
              }
            }
          },
          "required": [
            "ok",
            "entries"
          ]
        }
      ]
    },
    "ZipWriteEntry": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The path of the file in the archive, with `/` separators. The writer writes it in UTF-8 with the UTF-8 flag."
        },
        "bytes": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0,
            "maximum": 255
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Uint8Array",
          "description": "The uncompressed bytes of the file."
        },
        "modified": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "format": "date-time",
              "x-procedures-codec": "date"
            }
          ],
          "description": "The time of the last change of the file. Default: `null`, and the reader gives `null` for the entry."
        },
        "method": {
          "enum": [
            0,
            8
          ],
          "description": "The method: 8 (deflate) or 0 (stored). Default: 8."
        }
      },
      "required": [
        "name",
        "bytes"
      ]
    }
  },
  "procedures": [
    {
      "name": "crc32",
      "path": [
        "files",
        "archive",
        "crc32"
      ],
      "description": "This function gives the CRC-32 of `bytes`, as ZIP, gzip and PNG use it.",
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
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "listZipEntries",
      "path": [
        "files",
        "archive",
        "listZipEntries"
      ],
      "description": "This function gives the record of each file of the ZIP archive in `bytes`, in the order of the central directory. It inflates no data and reads no local header. It does not give folder entries.",
      "params": [
        "bytes",
        "limits"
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
          },
          "limits": {
            "type": "object",
            "properties": {
              "entries": {
                "type": "number",
                "description": "The largest count of entries in the central directory. The default is `DEFAULT_ARCHIVE_LIMITS.entries`."
              }
            }
          }
        },
        "required": [
          "bytes"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ZipListResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readZipEntries",
      "path": [
        "files",
        "archive",
        "readZipEntries"
      ],
      "description": "This function reads the entries of the ZIP archive in `bytes`. It gives each file in the order of the central directory. It does not give the entries of folders: a name that ends with `/` and has no bytes.",
      "params": [
        "bytes",
        "limits"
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
          },
          "limits": {
            "$ref": "#/$defs/ArchiveLimits"
          }
        },
        "required": [
          "bytes"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ArchiveResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "writeZipEntries",
      "path": [
        "files",
        "archive",
        "writeZipEntries"
      ],
      "description": "This function writes a ZIP archive of the entries, in their order. `readZipEntries` reads each entry back with its name and its bytes. A time of change has an extended timestamp field, thus the reader gives it to the second. The same entries give the same bytes with the same version of zlib.",
      "params": [
        "entries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ZipWriteEntry"
            }
          }
        },
        "required": [
          "entries"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "integer",
          "minimum": 0,
          "maximum": 255
        },
        "x-procedures-codec": "typed-array",
        "x-procedures-typed-array": "Uint8Array"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "streamZipEntry",
      "reason": "output-not-json",
      "detail": "chunks: AsyncIterable"
    }
  ],
  "others": {
    "classes": [
      "ArchiveStreamError"
    ],
    "values": 3,
    "types": 11
  }
};
