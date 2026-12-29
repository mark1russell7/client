// The manifest of @mark1russell7/service 0.15.7, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.7",
  "entry": "./authority",
  "namespace": [
    "service",
    "authority"
  ],
  "$defs": {
    "Arbiter": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "dedicated"
            },
            "primary": {
              "type": "string"
            },
            "standby": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "promote": {
              "const": "by-hand"
            }
          },
          "required": [
            "kind",
            "primary",
            "standby",
            "promote"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "elected"
            },
            "voters": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "voters"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "inline"
            }
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "local"
            },
            "at": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "at"
          ]
        }
      ]
    },
    "AuthorityEvent": {
      "anyOf": [
        {
          "$ref": "#/$defs/ClaimEvent"
        },
        {
          "$ref": "#/$defs/EpochEvent"
        },
        {
          "$ref": "#/$defs/GrantEvent"
        },
        {
          "$ref": "#/$defs/VotersEvent"
        }
      ]
    },
    "ClaimEvent": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "string"
        },
        "type": {
          "enum": [
            "claim",
            "release"
          ]
        },
        "lease": {
          "type": "string",
          "description": "This value is the lease of the arbiter."
        },
        "epoch": {
          "type": "number"
        },
        "writer": {
          "type": "string"
        },
        "job": {
          "type": "string"
        },
        "owner": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "type",
        "lease",
        "epoch",
        "writer",
        "job",
        "owner"
      ]
    },
    "EpochEvent": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "string"
        },
        "type": {
          "const": "epoch"
        },
        "lease": {
          "type": "string",
          "description": "This value is the lease of the arbiter."
        },
        "epoch": {
          "type": "number"
        },
        "writer": {
          "type": "string"
        },
        "reason": {
          "$ref": "#/$defs/EpochReason"
        }
      },
      "required": [
        "id",
        "at",
        "type",
        "lease",
        "epoch",
        "writer",
        "reason"
      ]
    },
    "EpochReason": {
      "enum": [
        "elected",
        "promote",
        "restart",
        "start"
      ]
    },
    "GrantEvent": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "string"
        },
        "type": {
          "const": "grant"
        },
        "lease": {
          "type": "string",
          "description": "This value is the lease of the arbiter."
        },
        "epoch": {
          "type": "number"
        },
        "writer": {
          "type": "string"
        },
        "split": {
          "type": "string",
          "description": "This value is the lease that the grant splits: the lease of the arbiter, or a lease of its inline domain."
        },
        "child": {
          "type": "string"
        },
        "size": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        }
      },
      "required": [
        "id",
        "at",
        "type",
        "lease",
        "epoch",
        "writer",
        "split",
        "child",
        "size"
      ]
    },
    "Lease": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "size": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        },
        "holder": {
          "type": "string",
          "description": "This value names the job or the broker that uses the lease."
        },
        "machine": {
          "type": "string",
          "description": "This value names the machine that the lease is: a host or a VM, with its own kernel. A lease in a machine has none."
        },
        "arbiter": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "dedicated"
                },
                "primary": {
                  "type": "string"
                },
                "standby": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "promote": {
                  "const": "by-hand"
                }
              },
              "required": [
                "kind",
                "primary",
                "standby",
                "promote"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "elected"
                },
                "voters": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              },
              "required": [
                "kind",
                "voters"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "inline"
                }
              },
              "required": [
                "kind"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "local"
                },
                "at": {
                  "type": "string"
                }
              },
              "required": [
                "kind",
                "at"
              ]
            }
          ],
          "description": "This record tells who splits the lease. Without it, `defaultArbiter` gives the arbiter."
        },
        "children": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Lease"
          }
        }
      },
      "required": [
        "id",
        "size",
        "holder",
        "children"
      ]
    },
    "LeaseFinding": {
      "type": "object",
      "properties": {
        "lease": {
          "type": "string"
        },
        "rule": {
          "$ref": "#/$defs/LeaseRule"
        },
        "text": {
          "type": "string"
        }
      },
      "required": [
        "lease",
        "rule",
        "text"
      ]
    },
    "LeaseRule": {
      "enum": [
        "fits",
        "standby",
        "top-arbiter",
        "unique-id",
        "voters",
        "whole-size"
      ]
    },
    "Placed": {
      "type": "object",
      "properties": {
        "lease": {
          "$ref": "#/$defs/Lease"
        },
        "parent": {
          "$ref": "#/$defs/Lease"
        },
        "depth": {
          "type": "number"
        }
      },
      "required": [
        "lease",
        "depth"
      ]
    },
    "VotersEvent": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "string"
        },
        "type": {
          "const": "voters"
        },
        "lease": {
          "type": "string",
          "description": "This value is the lease of the arbiter."
        },
        "epoch": {
          "type": "number"
        },
        "writer": {
          "type": "string"
        },
        "voters": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "This list is all the voters after the change."
        }
      },
      "required": [
        "id",
        "at",
        "type",
        "lease",
        "epoch",
        "writer",
        "voters"
      ]
    }
  },
  "procedures": [
    {
      "name": "arbiterOf",
      "path": [
        "service",
        "authority",
        "arbiterOf"
      ],
      "description": "This function gives the arbiter of a lease: its record, or else the default rule.",
      "params": [
        "lease",
        "parent"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lease": {
            "$ref": "#/$defs/Lease"
          },
          "parent": {
            "$ref": "#/$defs/Lease"
          }
        },
        "required": [
          "lease",
          "parent"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Arbiter"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "defaultArbiter",
      "path": [
        "service",
        "authority",
        "defaultArbiter"
      ],
      "description": "This function gives the arbiter of a lease when its record has none: the cellular rule. - The top lease gets `dedicated` when its children are on two or more machines, and else `local`. - A lease that is a machine gets `local` on that machine. - Another lease is on the machine of its parent, thus it gets `inline`.",
      "params": [
        "lease",
        "parent"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lease": {
            "$ref": "#/$defs/Lease"
          },
          "parent": {
            "$ref": "#/$defs/Lease"
          }
        },
        "required": [
          "lease",
          "parent"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Arbiter"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "domainOf",
      "path": [
        "service",
        "authority",
        "domainOf"
      ],
      "description": "This function gives each lease that the arbiter of the lease `id` splits: the lease, and each descendant that an inline chain reaches. A child with an arbiter that is not `inline` splits its own children.",
      "params": [
        "top",
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "top": {
            "$ref": "#/$defs/Lease"
          },
          "id": {
            "type": "string"
          }
        },
        "required": [
          "top",
          "id"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Lease"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "leaseProblems",
      "path": [
        "service",
        "authority",
        "leaseProblems"
      ],
      "description": "This function gives each problem of a tree of leases. It checks the same rules at each lease, at each depth: - `fits`: the sizes of the children of a lease fit in the size of the lease, for each resource. - `whole-size`: each amount is a whole count, 0 or more. - `unique-id`: no two leases have the same id. - `top-arbiter`: the top lease has no parent, thus its arbiter is not `inline`. - `standby`: a dedicated arbiter has one or more standby machines, each different from the primary and from the others. - `voters`: an elected arbiter has three or more voters, each on its own machine. With two, the loss of one stops the group.",
      "params": [
        "top"
      ],
      "input": {
        "type": "object",
        "properties": {
          "top": {
            "$ref": "#/$defs/Lease"
          }
        },
        "required": [
          "top"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/LeaseFinding"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "liveEvents",
      "path": [
        "service",
        "authority",
        "liveEvents"
      ],
      "description": "This function gives the events of a log that still have an effect on the state of an arbiter, in the same order. For each lease they are the last epoch, the last change of the voters and the claim of each job that has an owner. For each child, it is the last grant of each lease that split it. The state from these events is the state from all the events.",
      "params": [
        "entries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "event": {
                  "$ref": "#/$defs/AuthorityEvent"
                }
              },
              "required": [
                "event"
              ]
            },
            "x-procedures-codec": "iterable"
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
          "type": "object",
          "properties": {
            "event": {
              "$ref": "#/$defs/AuthorityEvent"
            }
          },
          "required": [
            "event"
          ]
        }
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "needsAgreement",
      "path": [
        "service",
        "authority",
        "needsAgreement"
      ],
      "description": "This function tells if the processes of an arbiter must agree on the writer: two or more processes on two or more machines. Two processes on one machine stop together, thus an agreement between them protects nothing.",
      "params": [
        "arbiter"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arbiter": {
            "$ref": "#/$defs/Arbiter"
          }
        },
        "required": [
          "arbiter"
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
      "name": "overflowOf",
      "path": [
        "service",
        "authority",
        "overflowOf"
      ],
      "description": "This function gives the first resource of `used` that is more than its amount in `size`, or `undefined` when `used` fits.",
      "params": [
        "used",
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "used": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          },
          "size": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          }
        },
        "required": [
          "used",
          "size"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "resource": {
                "type": "string"
              },
              "used": {
                "type": "number"
              },
              "size": {
                "type": "number"
              }
            },
            "required": [
              "resource",
              "used",
              "size"
            ]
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
      "name": "processesOf",
      "path": [
        "service",
        "authority",
        "processesOf"
      ],
      "description": "This function gives the machine of each process of an arbiter. An inline arbiter has no process.",
      "params": [
        "arbiter"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arbiter": {
            "$ref": "#/$defs/Arbiter"
          }
        },
        "required": [
          "arbiter"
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
    },
    {
      "name": "splitterOf",
      "path": [
        "service",
        "authority",
        "splitterOf"
      ],
      "description": "This function gives the lease whose arbiter splits the lease `id` among its children. That is the lease itself, or the nearest ancestor whose arbiter is not `inline`. It gives `undefined` when the tree has no lease `id`.",
      "params": [
        "top",
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "top": {
            "$ref": "#/$defs/Lease"
          },
          "id": {
            "type": "string"
          }
        },
        "required": [
          "top",
          "id"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Placed"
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
      "name": "totalOf",
      "path": [
        "service",
        "authority",
        "totalOf"
      ],
      "description": "This function gives the sum of each resource of a list of amounts.",
      "params": [
        "amounts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "amounts": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "number"
              }
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "amounts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "walkLeases",
      "path": [
        "service",
        "authority",
        "walkLeases"
      ],
      "description": "This function gives each lease of a tree, the top lease first, in depth-first order. It has no recursion, thus no limit of depth.",
      "params": [
        "top"
      ],
      "input": {
        "type": "object",
        "properties": {
          "top": {
            "$ref": "#/$defs/Lease"
          }
        },
        "required": [
          "top"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Placed"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "writerInstance",
      "path": [
        "service",
        "authority",
        "writerInstance"
      ],
      "description": "The instance of the machine of a process in its transitions: `<lease>#<process>#<open>`. The text `open` is the option `instance`, or else the position of the log at the open. Each start puts an event in the log, thus a process that restarts is a new instance. The entry keeps no state of its own, thus two copies of this package agree.",
      "params": [
        "lease",
        "process",
        "open"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lease": {
            "type": "string"
          },
          "process": {
            "type": "string"
          },
          "open": {
            "type": "string"
          }
        },
        "required": [
          "lease",
          "process",
          "open"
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
      "name": "grantInbox",
      "reason": "output-not-json",
      "detail": "an object with the method offer"
    },
    {
      "name": "memoryLog",
      "reason": "output-not-json",
      "detail": "an object with the method append"
    },
    {
      "name": "openAuthority",
      "reason": "input-not-json",
      "detail": "options.log: an object with the method append"
    }
  ],
  "others": {
    "classes": [],
    "values": 8,
    "types": 28
  }
};
