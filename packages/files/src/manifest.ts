// The manifest of @mark1russell7/files 0.0.13, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/files",
  "version": "0.0.13",
  "entry": ".",
  "namespace": [
    "files"
  ],
  "$defs": {
    "FindOptions": {
      "type": "object",
      "properties": {
        "root": {
          "type": "string",
          "description": "The folder of the include patterns."
        },
        "include": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "ignore": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "ignoreRoot": {
          "type": "string",
          "description": "The folder of the ignore patterns. The default is `root`."
        },
        "skip": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the folders that the walk does not enter. The default is `SKIPPED_FOLDERS`."
        },
        "dot": {
          "type": "boolean",
          "description": "The value `false` keeps the dot entries out of the wildcards. The default is `true`."
        }
      },
      "required": [
        "root",
        "include"
      ]
    },
    "FoundEntry": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The absolute path."
        },
        "kind": {
          "enum": [
            "directory",
            "file",
            "other",
            "symlink"
          ],
          "description": "The kind from `lstat`: the value `other` is a socket, a device or a FIFO."
        }
      },
      "required": [
        "path",
        "kind"
      ]
    },
    "GlobOptions": {
      "type": "object",
      "properties": {
        "dot": {
          "type": "boolean",
          "description": "The value `true` (the default) lets `*`, `?`, `**` and a set match a `.` at the start of a segment. With `false`, a dot entry matches only a pattern segment that starts with `.`, as in a shell."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "expandHome",
      "path": [
        "files",
        "expandHome"
      ],
      "description": "This function replaces a leading `~` with the home folder: `~` becomes `home`, and `~/a` or `~\\a` becomes `home/a`. The function does not change other paths, for example `~user/a`.",
      "params": [
        "path",
        "home"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "home": {
            "type": "string"
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [
          "env"
        ],
        "writes": []
      }
    },
    {
      "name": "findEntries",
      "path": [
        "files",
        "findEntries"
      ],
      "description": "This function finds the entries of each kind that match an include pattern and no ignore pattern. A folder that an ignore pattern matches, alone or with a `/` after it, is not entered. Thus `x/**` gives the folder `x`, and an ignore `x/**` leaves out `x` and its contents. A pattern with no glob character is a path, and the ignore patterns do not apply to it. The walk does not follow a symbolic link. The result is sorted by path, with no duplicates.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/FindOptions"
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
          "$ref": "#/$defs/FoundEntry"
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
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "findEntriesAsync",
      "path": [
        "files",
        "findEntriesAsync"
      ],
      "description": "This function gives the result of `findEntries` with the functions of `node:fs/promises`. The walk does not block the event loop.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/FindOptions"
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
          "$ref": "#/$defs/FoundEntry"
        }
      },
      "async": true,
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "findFiles",
      "path": [
        "files",
        "findFiles"
      ],
      "description": "This function finds the files that match an include pattern and no ignore pattern. A pattern with no glob character is a file name, and the ignore patterns do not apply to it. The result has absolute paths, in sorted order, with no duplicates.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/FindOptions"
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
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "findFilesAsync",
      "path": [
        "files",
        "findFilesAsync"
      ],
      "description": "This function gives the result of `findFiles` with the functions of `node:fs/promises`. The walk does not block the event loop.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/FindOptions"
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
      "async": true,
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "findUp",
      "path": [
        "files",
        "findUp"
      ],
      "description": "This function gives the path of the nearest file or folder that has the name `name`. The search starts in `from` and goes up to the root. The result is `null` when no folder has the name.",
      "params": [
        "name",
        "from"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "from": {
            "type": "string"
          }
        },
        "required": [
          "name",
          "from"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "it searches the parent folders, which can be outside the root"
      }
    },
    {
      "name": "globBase",
      "path": [
        "files",
        "globBase"
      ],
      "description": "This function gives the part of a pattern before its first segment with a glob character. A walk for the pattern starts in that folder. The last segment is not a part of the base, because it names files.",
      "params": [
        "glob"
      ],
      "input": {
        "type": "object",
        "properties": {
          "glob": {
            "type": "string"
          }
        },
        "required": [
          "glob"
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
    },
    {
      "name": "isFileMode",
      "path": [
        "files",
        "isFileMode"
      ],
      "description": "This function tells if `mode` is a mode: 3 or 4 octal digits, for example `644` or `0755`.",
      "params": [
        "mode"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mode": {
            "type": "string"
          }
        },
        "required": [
          "mode"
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
    },
    {
      "name": "isGlob",
      "path": [
        "files",
        "isGlob"
      ],
      "description": "This function tells if `pattern` has a glob character.",
      "params": [
        "pattern"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pattern": {
            "type": "string"
          }
        },
        "required": [
          "pattern"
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
    },
    {
      "name": "isInside",
      "path": [
        "files",
        "isInside"
      ],
      "description": "This function tells if `path` is `folder` or a path in `folder`. The two paths are absolute. The rules of `platform` apply, also on a host of another system. The default is the system of the host, and posix outside Node.js. On Windows, the case of the letters, the separator (`\\` or `/`) and the long-path prefix `\\\\?\\` are not significant.",
      "params": [
        "folder",
        "path",
        "platform"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string"
          },
          "path": {
            "type": "string"
          },
          "platform": {
            "enum": [
              "aix",
              "android",
              "cygwin",
              "darwin",
              "freebsd",
              "haiku",
              "linux",
              "netbsd",
              "openbsd",
              "sunos",
              "win32"
            ]
          }
        },
        "required": [
          "folder",
          "path"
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
    },
    {
      "name": "isUnderBase",
      "path": [
        "files",
        "isUnderBase"
      ],
      "description": "This function tells if `path` is the base path `base` or a path under it. A path is under the base only at a slash. Thus `/docs2` is not under `/docs`.",
      "params": [
        "path",
        "base"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "base": {
            "type": "string"
          }
        },
        "required": [
          "path",
          "base"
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
    },
    {
      "name": "joinUrlPath",
      "path": [
        "files",
        "joinUrlPath"
      ],
      "description": "This function joins the parts of a URL path with exactly one slash between two parts.",
      "params": [],
      "rest": "parts",
      "input": {
        "type": "object",
        "properties": {
          "parts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lsMode",
      "path": [
        "files",
        "lsMode"
      ],
      "description": "This function gives the mode of a regular file as `ls -l` writes it, for example `-rw-r--r--` for `644`. The set-user-ID and set-group-ID bits give `s` or `S`, and the sticky bit gives `t` or `T`. The lower case letter tells that the `x` bit is also set. Thus `4755` gives `-rwsr-xr-x`, and `1776` gives `-rwxrwxrwT`.",
      "params": [
        "mode"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mode": {
            "type": "string"
          }
        },
        "required": [
          "mode"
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
    },
    {
      "name": "matchesGlob",
      "path": [
        "files",
        "matchesGlob"
      ],
      "description": "This function tells if the relative path `path` with `/` matches `glob`.",
      "params": [
        "path",
        "glob",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "glob": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/GlobOptions"
          }
        },
        "required": [
          "path",
          "glob"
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
    },
    {
      "name": "resolvePath",
      "path": [
        "files",
        "resolvePath"
      ],
      "description": "This function gives the absolute path of `path` against `base`, after `expandHome`.",
      "params": [
        "path",
        "base",
        "home"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "base": {
            "type": "string"
          },
          "home": {
            "type": "string"
          }
        },
        "required": [
          "path",
          "base"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [
          "env"
        ],
        "writes": []
      }
    },
    {
      "name": "samePath",
      "path": [
        "files",
        "samePath"
      ],
      "description": "This function tells if the two absolute paths name the same file or folder. A separator at the end is not significant. The rules of `platform` apply, as in `isInside`.",
      "params": [
        "left",
        "right",
        "platform"
      ],
      "input": {
        "type": "object",
        "properties": {
          "left": {
            "type": "string"
          },
          "right": {
            "type": "string"
          },
          "platform": {
            "enum": [
              "aix",
              "android",
              "cygwin",
              "darwin",
              "freebsd",
              "haiku",
              "linux",
              "netbsd",
              "openbsd",
              "sunos",
              "win32"
            ]
          }
        },
        "required": [
          "left",
          "right"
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
    },
    {
      "name": "statMode",
      "path": [
        "files",
        "statMode"
      ],
      "description": "This function gives the mode as `stat -c %a` writes it: the octal digits with no zero at the start. Thus `0644` gives `644`, `4755` gives `4755`, and `000` gives `0`.",
      "params": [
        "mode"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mode": {
            "type": "string"
          }
        },
        "required": [
          "mode"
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
    },
    {
      "name": "toPosix",
      "path": [
        "files",
        "toPosix"
      ],
      "description": "This function replaces each `separator` with `/`. The default is the separator of the system. On Windows, `a\\b` becomes `a/b`. On the other systems, a `\\` is a part of a name, and the path does not change.",
      "params": [
        "path",
        "separator"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "separator": {
            "type": "string"
          }
        },
        "required": [
          "path"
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
    },
    {
      "name": "withEndSlash",
      "path": [
        "files",
        "withEndSlash"
      ],
      "description": "This function gives `path` with exactly one slash at its end. A run of slashes at the end becomes one slash. The empty text becomes `/`.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          }
        },
        "required": [
          "path"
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
    },
    {
      "name": "withoutEndSlash",
      "path": [
        "files",
        "withoutEndSlash"
      ],
      "description": "This function removes the slashes at the end of `path`. A path of slashes only becomes `/`. The empty text stays empty.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          }
        },
        "required": [
          "path"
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
      "name": "compileIgnore",
      "reason": "output-not-json",
      "detail": "regex: RegExp"
    },
    {
      "name": "globToRegExp",
      "reason": "output-not-json",
      "detail": "RegExp"
    },
    {
      "name": "isIgnored",
      "reason": "input-not-json",
      "detail": "rules.regex: RegExp"
    },
    {
      "name": "isIgnoredPath",
      "reason": "input-not-json",
      "detail": "rules.regex: RegExp"
    },
    {
      "name": "walk",
      "reason": "output-not-json",
      "detail": "stats: an instance of the class Stats"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 6
  }
};
