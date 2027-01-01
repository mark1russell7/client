// The manifest of @mark1russell7/files 0.2.0, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/files",
  "version": "0.2.0",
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
          "description": "The path in the archive, with `/` separators. Join it to a folder only after a check of the entries with `findEscapes`."
        },
        "kind": {
          "$ref": "#/$defs/ArchiveEntryKind",
          "description": "The kind. The bytes of a symbolic link are its target: do not write them as a file."
        },
        "mode": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The permission bits, or `null` when the archive has no Unix mode for the entry."
        },
        "linkTarget": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The target of a symbolic link, as the archive has it. `null` for the other kinds."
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
        "kind",
        "mode",
        "linkTarget",
        "bytes",
        "modified"
      ]
    },
    "ArchiveEntryKind": {
      "enum": [
        "directory",
        "file",
        "other",
        "symlink"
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
    "ArchiveEscape_Entry": {
      "type": "object",
      "properties": {
        "entry": {
          "$ref": "#/$defs/EscapeEntry"
        },
        "reason": {
          "enum": [
            "absolute",
            "base",
            "no-target",
            "parent",
            "target",
            "through-link",
            "zero-byte"
          ]
        },
        "message": {
          "type": "string",
          "description": "The cause, in one sentence."
        }
      },
      "required": [
        "entry",
        "reason",
        "message"
      ]
    },
    "ArchiveOptions": {
      "type": "object",
      "properties": {
        "folders": {
          "type": "boolean",
          "description": "The value `true` also gives the folder entries: the kind `directory` and no bytes. The default is `false`."
        },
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
    "EscapeEntry": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "kind": {
          "$ref": "#/$defs/TarEntryKind"
        },
        "linkTarget": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The target of a symbolic link or a hard link. The check reports a link with no target."
        }
      },
      "required": [
        "name",
        "kind"
      ]
    },
    "TarEntryInfo": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The path as the archive has it. It can be absolute or have `..`. Join it to a folder only after a check of the entries with `findEscapes`."
        },
        "kind": {
          "$ref": "#/$defs/TarEntryKind"
        },
        "size": {
          "type": "number",
          "description": "The size of the body."
        },
        "mode": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The permission bits, or `null` when the header has no valid mode."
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
          "description": "The time of the last change, or `null` when the header has no valid time."
        },
        "linkTarget": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The target of a symbolic link or a hard link, as the archive has it. `null` for the other kinds."
        }
      },
      "required": [
        "name",
        "kind",
        "size",
        "mode",
        "modified",
        "linkTarget"
      ]
    },
    "TarEntryKind": {
      "enum": [
        "directory",
        "file",
        "hardlink",
        "other",
        "symlink"
      ]
    },
    "TarError": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "bad-record",
            "gunzip",
            "limit",
            "not-tar",
            "truncated"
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
    "TarLimits": {
      "type": "object",
      "properties": {
        "entries": {
          "type": "number",
          "description": "The largest count of entries. The default is `DEFAULT_TAR_LIMITS.entries`. It also limits the headers that are not entries: the reader reads at most four headers for each permitted entry, and 1,024 more."
        },
        "totalBytes": {
          "type": "number",
          "description": "The largest sum of the sizes of all entries. The default is `DEFAULT_TAR_LIMITS.totalBytes`."
        }
      }
    },
    "TarListResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/TarError"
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
                "$ref": "#/$defs/TarEntryInfo"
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
          "description": "The path in the archive, with `/` separators. Join it to a folder only after a check of the entries with `findEscapes`."
        },
        "kind": {
          "$ref": "#/$defs/ArchiveEntryKind",
          "description": "The kind. The target of a symbolic link is in its bytes, so this record does not have it."
        },
        "mode": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The permission bits, or `null` when the archive has no Unix mode for the entry."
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
        "kind",
        "mode",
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
        "name": {
          "type": "string",
          "description": "The path in the archive, with `/` separators. The writer writes it in UTF-8 with the UTF-8 flag."
        },
        "kind": {
          "enum": [
            "directory",
            "file",
            "other",
            "symlink"
          ],
          "description": "The kind. The bytes of a symbolic link are its target. The name of a folder ends with `/`. Default: `directory` for such a name with no bytes, else `file`."
        },
        "mode": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The permission bits. Default: `null`, and the archive has no Unix mode for a file or a folder."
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
        "bytes",
        "name"
      ]
    },
    "ZipWriteOptions": {
      "type": "object",
      "properties": {
        "zip64": {
          "enum": [
            "always",
            "auto"
          ],
          "description": "The value `auto` writes the ZIP64 records only when a size, an offset or the count of the entries needs them. A stream has no size before its end, so its local header and its descriptor always have the ZIP64 form. The value `always` writes the records in each case, for a test of a program that reads them. The default is `auto`."
        }
      }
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
      "name": "findEscapes",
      "path": [
        "files",
        "archive",
        "findEscapes"
      ],
      "description": "This function decides if a set of entries stays inside the folder of an extraction. It gives each entry that does not stay inside, in the order of the entries, with the reason. An empty list tells that the set stays inside.",
      "params": [
        "entries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/EscapeEntry"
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
          "$ref": "#/$defs/ArchiveEscape_Entry"
        }
      },
      "generics": [
        "Entry"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "listTarEntries",
      "path": [
        "files",
        "archive",
        "listTarEntries"
      ],
      "description": "This function gives the entries of the tar or tar.gz archive in `source`, in the order of the archive. A read stream of `node:fs` is a source, and `[bytes]` is a source with one chunk. The gzip magic selects the inflater.",
      "params": [
        "source",
        "limits"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "integer",
                "minimum": 0,
                "maximum": 255
              },
              "x-procedures-codec": "typed-array",
              "x-procedures-typed-array": "Uint8Array"
            },
            "x-procedures-codec": "iterable",
            "description": "The procedure does not take the members of the type that are not JSON: AsyncIterable."
          },
          "limits": {
            "$ref": "#/$defs/TarLimits"
          }
        },
        "required": [
          "source"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TarListResult"
      },
      "async": true,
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
      "description": "This function gives the record of each entry of the ZIP archive in `bytes`, in the order of the central directory. It inflates no data and reads no local header. It gives the folder entries only with the option `folders`.",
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
              },
              "folders": {
                "type": "boolean",
                "description": "The value `true` also gives the folder entries: the kind `directory` and no bytes. The default is `false`."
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
      "description": "This function reads the entries of the ZIP archive in `bytes`. It gives each entry in the order of the central directory. It gives the entries of folders only with the option `folders`: the kind `directory` and no bytes.",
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
            "$ref": "#/$defs/ArchiveOptions"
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
      "description": "This function writes a ZIP archive of the entries, in their order. `readZipEntries` reads each entry back with its name, its kind, its mode and its bytes. A time of change has an extended timestamp field, thus the reader gives it to the second. The same entries give the same bytes with the same version of zlib.",
      "params": [
        "entries",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ZipWriteEntry"
            }
          },
          "options": {
            "$ref": "#/$defs/ZipWriteOptions"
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
      "name": "listZipEntriesFrom",
      "reason": "overlay",
      "detail": "Its source is an object with a function that reads bytes, and no procedure opens one. The procedure files.archive.listZipEntries takes the bytes of the archive."
    },
    {
      "name": "streamZipEntry",
      "reason": "output-not-json",
      "detail": "chunks: AsyncIterable"
    },
    {
      "name": "streamZipEntryFrom",
      "reason": "output-not-json",
      "detail": "chunks: AsyncIterable"
    },
    {
      "name": "writeZipChunks",
      "reason": "input-not-json",
      "detail": "entries: AsyncIterable"
    },
    {
      "name": "zipFileSource",
      "reason": "input-not-json",
      "detail": "handle: an object with the method appendFile"
    }
  ],
  "others": {
    "classes": [
      "ArchiveStreamError"
    ],
    "values": 6,
    "types": 26
  }
};
