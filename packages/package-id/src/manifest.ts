// The manifest of @mark1russell7/package-id 0.1.4, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/package-id",
  "version": "0.1.4",
  "entry": ".",
  "namespace": [
    "packageId"
  ],
  "$defs": {
    "Cpe": {
      "type": "object",
      "properties": {
        "part": {
          "$ref": "#/$defs/CpePart"
        },
        "vendor": {
          "type": "string"
        },
        "product": {
          "type": "string"
        },
        "version": {
          "type": "string"
        },
        "update": {
          "type": "string"
        },
        "edition": {
          "type": "string"
        },
        "language": {
          "type": "string"
        },
        "swEdition": {
          "type": "string"
        },
        "targetSw": {
          "type": "string"
        },
        "targetHw": {
          "type": "string"
        },
        "other": {
          "type": "string"
        }
      },
      "required": [
        "part",
        "vendor",
        "product",
        "version",
        "update",
        "edition",
        "language",
        "swEdition",
        "targetSw",
        "targetHw",
        "other"
      ]
    },
    "CpePart": {
      "enum": [
        "*",
        "a",
        "h",
        "o"
      ]
    },
    "OsvEvent": {
      "type": "object",
      "properties": {
        "introduced": {
          "type": "string"
        },
        "fixed": {
          "type": "string"
        },
        "last_affected": {
          "type": "string"
        },
        "limit": {
          "type": "string"
        }
      }
    },
    "OsvRange": {
      "type": "object",
      "properties": {
        "type": {
          "type": "string"
        },
        "events": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OsvEvent"
          }
        }
      },
      "required": [
        "type",
        "events"
      ]
    },
    "Purl": {
      "type": "object",
      "properties": {
        "type": {
          "type": "string",
          "description": "The type of the package, in lower case, for example `npm` or `pypi`."
        },
        "namespace": {
          "type": "string",
          "description": "The namespace, with `/` between its segments, or `undefined` when the purl has no namespace."
        },
        "name": {
          "type": "string",
          "description": "The name of the package."
        },
        "version": {
          "type": "string",
          "description": "The version, or `undefined` when the purl has no version."
        },
        "qualifiers": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The qualifiers, with lower-case keys. A qualifier with an empty value is not in the record."
        },
        "subpath": {
          "type": "string",
          "description": "The subpath, with `/` between its segments, or `undefined` when the purl has no subpath."
        }
      },
      "required": [
        "type",
        "name"
      ]
    },
    "Vers": {
      "type": "object",
      "properties": {
        "scheme": {
          "type": "string",
          "description": "The version scheme, for example `npm`, `pypi` or `deb`."
        },
        "all": {
          "type": "boolean",
          "description": "True: the range is `*`, so it holds each version."
        },
        "constraints": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VersConstraint"
          }
        }
      },
      "required": [
        "scheme",
        "all",
        "constraints"
      ]
    },
    "VersComparator": {
      "enum": [
        "!=",
        "<",
        "<=",
        "=",
        ">",
        ">="
      ]
    },
    "VersConstraint": {
      "type": "object",
      "properties": {
        "comparator": {
          "$ref": "#/$defs/VersComparator"
        },
        "version": {
          "type": "string"
        }
      },
      "required": [
        "comparator",
        "version"
      ]
    }
  },
  "procedures": [
    {
      "name": "compareDebian",
      "path": [
        "packageId",
        "compareDebian"
      ],
      "description": "This function compares two Debian versions (`[epoch:]upstream[-revision]`) with the order of dpkg.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareGeneric",
      "path": [
        "packageId",
        "compareGeneric"
      ],
      "description": "This function compares two versions of the `vers` scheme `generic`, the versions of vendors, for example `V6.80` or `2.9.1.0_FR`. A version starts with a digit, after one optional `v`. The segments are the runs of digits and of letters. The other characters separate the segments.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareGo",
      "path": [
        "packageId",
        "compareGo"
      ],
      "description": "This function compares two versions of Go modules. A Go version starts with `v` and follows SemVer. A pseudo-version is a pre-release, so it has its place in the order of SemVer. The suffix `+incompatible` is build metadata.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareIntdot",
      "path": [
        "packageId",
        "compareIntdot"
      ],
      "description": "This function compares two versions of the `vers` scheme `intdot`: integers with a `.` between them. The integers compare from left to right. A missing integer is 0, so `1.0` equals `1.0.0`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "comparePep440",
      "path": [
        "packageId",
        "comparePep440"
      ],
      "description": "This function compares two PEP 440 versions, with the order of the Python packaging specification.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareRpm",
      "path": [
        "packageId",
        "compareRpm"
      ],
      "description": "This function compares two RPM versions (`[epoch:]version[-release]`) with the order of `rpmvercmp`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareSemver",
      "path": [
        "packageId",
        "compareSemver"
      ],
      "description": "This function compares two SemVer 2.0.0 versions. It accepts a leading `v` or `=`, as npm does.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareVersions",
      "path": [
        "packageId",
        "compareVersions"
      ],
      "description": "This function compares two versions of one scheme. The result is below 0 when `a` comes before `b`, 0 when they are equal and above 0 when `a` comes after `b`. When a text is not a version of the scheme, the result is `undefined`.",
      "params": [
        "scheme",
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "scheme": {
            "type": "string"
          },
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "scheme",
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cpeProductOf",
      "path": [
        "packageId",
        "cpeProductOf"
      ],
      "description": "This function gives the product of a CPE name: the formatted string with the part, the vendor and the product. Each other attribute is `*`. A name with no vendor or no product, or with a wildcard in them, gives `undefined`.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cpeVersionOf",
      "path": [
        "packageId",
        "cpeVersionOf"
      ],
      "description": "This function gives the version of a CPE name with no backslashes, for example `2.4.62`. A name with any version, no version or a wildcard in its version gives `undefined`.",
      "params": [
        "cpe"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cpe": {
            "$ref": "#/$defs/Cpe"
          }
        },
        "required": [
          "cpe"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "formatCpe",
      "path": [
        "packageId",
        "formatCpe"
      ],
      "description": "This function writes a name as a formatted string of CPE 2.3, with each of its eleven attributes.",
      "params": [
        "cpe"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cpe": {
            "$ref": "#/$defs/Cpe"
          }
        },
        "required": [
          "cpe"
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
      "name": "formatPurl",
      "path": [
        "packageId",
        "formatPurl"
      ],
      "description": "This function writes the canonical text of a purl: the parts normalized, each part percent-encoded and the qualifiers in the order of their keys. It gives `undefined` when a part breaks a rule of the specification.",
      "params": [
        "purl"
      ],
      "input": {
        "type": "object",
        "properties": {
          "purl": {
            "$ref": "#/$defs/Purl"
          }
        },
        "required": [
          "purl"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "formatVers",
      "path": [
        "packageId",
        "formatVers"
      ],
      "description": "This function gives the `vers` text of a range. The constraints come in the order of the versions, when the scheme has a known order. The comparator `=` has no sign, as the specification tells.",
      "params": [
        "vers"
      ],
      "input": {
        "type": "object",
        "properties": {
          "vers": {
            "$ref": "#/$defs/Vers"
          }
        },
        "required": [
          "vers"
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
      "name": "modelNumberMatches",
      "path": [
        "packageId",
        "modelNumberMatches"
      ],
      "description": "This function tells if a model number or a SKU matches a pattern of a CSAF advisory. An empty pattern matches nothing. The match keeps the last `*` and its place, so its time is at most the product of the two lengths.",
      "params": [
        "pattern",
        "model"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pattern": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        },
        "required": [
          "pattern",
          "model"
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
      "name": "normalizePurl",
      "path": [
        "packageId",
        "normalizePurl"
      ],
      "description": "This function gives the canonical parts of a purl. The type and the qualifier keys are in lower case. The parts follow the case rules of the type, and no part is empty. It gives `undefined` when a part breaks a rule of the specification.",
      "params": [
        "purl"
      ],
      "input": {
        "type": "object",
        "properties": {
          "purl": {
            "$ref": "#/$defs/Purl"
          }
        },
        "required": [
          "purl"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Purl"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "osvPackagePurl",
      "path": [
        "packageId",
        "osvPackagePurl"
      ],
      "description": "This function gives the purl of a package of an OSV record, with no version, qualifiers or subpath. A valid purl of the record wins. Else the function builds the purl from the ecosystem and the name.",
      "params": [
        "pkg"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pkg": {
            "type": "object",
            "properties": {
              "ecosystem": {
                "type": "string"
              },
              "name": {
                "type": "string"
              },
              "purl": {
                "type": "string"
              }
            },
            "required": [
              "ecosystem",
              "name"
            ]
          }
        },
        "required": [
          "pkg"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "osvPurl",
      "path": [
        "packageId",
        "osvPurl"
      ],
      "description": "This function gives the canonical purl of an OSV package, with no version. For an ecosystem with no purl type, or a bad name, it gives `undefined`.",
      "params": [
        "ecosystem",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ecosystem": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "ecosystem",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "osvRangeVers",
      "path": [
        "packageId",
        "osvRangeVers"
      ],
      "description": "This function gives the `vers` range of an OSV range. A range of the type `SEMVER` has the scheme `semver`. A range of the type `ECOSYSTEM` has the purl type of its ecosystem as its scheme. A `GIT` range, an ecosystem with no purl type or an event with no version gives `undefined`.",
      "params": [
        "ecosystem",
        "range"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ecosystem": {
            "type": "string"
          },
          "range": {
            "$ref": "#/$defs/OsvRange"
          }
        },
        "required": [
          "ecosystem",
          "range"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Vers"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packageKeyOf",
      "path": [
        "packageId",
        "packageKeyOf"
      ],
      "description": "This function gives the match key of a package: the purl of {@link packagePurlOf}, with the name that its registry compares. Two purls with one key name one package, for example `pkg:pypi/zope.interface` and `pkg:pypi/Zope_Interface`. The key is a valid purl text. It gives `undefined` when the text is not a valid purl.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packagePurlOf",
      "path": [
        "packageId",
        "packagePurlOf"
      ],
      "description": "This function gives the canonical purl of the package with no version, no qualifiers and no subpath. A person who names a package with this text names each version of it. It gives `undefined` when the text is not a valid purl.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseCpe",
      "path": [
        "packageId",
        "parseCpe"
      ],
      "description": "This function reads a CPE name: a formatted string of CPE 2.3 or a URI of CPE 2.2. A formatted string with fewer than eleven attributes gets `*` for each missing attribute. A text that is not a CPE name gives `undefined`.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Cpe"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parsePurl",
      "path": [
        "packageId",
        "parsePurl"
      ],
      "description": "This function reads a purl text into its parts, as the parse steps of the specification tell, and normalizes them. It gives `undefined` when the text is not a valid purl.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Purl"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseVers",
      "path": [
        "packageId",
        "parseVers"
      ],
      "description": "This function reads a `vers` text. A text that is not a range gives `undefined`.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Vers"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "versContains",
      "path": [
        "packageId",
        "versContains"
      ],
      "description": "This function tells if a version is in a range, with the algorithm of the `vers` specification. The result is `undefined` when the scheme has no known order, or when a version is not a version of the scheme. Thus a caller does not take an unknown result as a match or as no match.",
      "params": [
        "vers",
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "vers": {
            "$ref": "#/$defs/Vers"
          },
          "version": {
            "type": "string"
          }
        },
        "required": [
          "vers",
          "version"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "boolean"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "versEnd",
      "path": [
        "packageId",
        "versEnd"
      ],
      "description": "This function gives the end of the part of a range that holds a version, when that end is a constraint `<`. For the range of an advisory, it is the first fixed version above the version. The result is `undefined` for a version out of the range, or for an unknown order. It is also `undefined` for a part with no such end: `<=`, an open end or `=`.",
      "params": [
        "vers",
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "vers": {
            "$ref": "#/$defs/Vers"
          },
          "version": {
            "type": "string"
          }
        },
        "required": [
          "vers",
          "version"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "versionScheme",
      "path": [
        "packageId",
        "versionScheme"
      ],
      "description": "This function gives the version scheme of a purl type, or `undefined` for a type whose order this module does not know.",
      "params": [
        "type"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string"
          }
        },
        "required": [
          "type"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "deb",
          "generic",
          "golang",
          "intdot",
          "pypi",
          "rpm",
          "semver",
          null
        ]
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
    "types": 9
  }
};
