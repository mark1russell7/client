// The manifest of @mark1russell7/algebra 0.9.23, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/algebra",
  "version": "0.9.23",
  "entry": ".",
  "namespace": [
    "algebra"
  ],
  "$defs": {
    "Band": {
      "type": "object",
      "properties": {
        "low": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the duration less how early the timer can fire."
        },
        "high": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the duration plus how late the timer can fire."
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "ConntrackState": {
      "enum": [
        "established",
        "invalid",
        "new",
        "related",
        "untracked"
      ]
    },
    "Detection": {
      "type": "object",
      "properties": {
        "detectors": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Detector"
          },
          "description": "These are the timers that can still fire, the soonest first."
        },
        "first": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/Detector"
            }
          ],
          "description": "This detector is the first to fire, or null when none can fire in a known time: a silent failure."
        },
        "unsettled": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These are the live detectors whose time nothing gives. Then `first` is only an upper bound."
        },
        "held": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "timer": {
                "type": "string"
              },
              "why": {
                "type": "string"
              }
            },
            "required": [
              "timer",
              "why"
            ]
          },
          "description": "These are the timers that are armed but cannot fire, and the reason for each."
        },
        "delivered": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "event": {
                "type": "string"
              },
              "to": {
                "type": "string"
              },
              "errno": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "required": [
              "event",
              "to",
              "errno"
            ]
          },
          "description": "These are the events that the failure delivers and that a transition takes from the state: each detects the failure at once, before any timer. The errno is the errno of the transition, or null for an end of file."
        }
      },
      "required": [
        "detectors",
        "first",
        "unsettled",
        "held",
        "delivered"
      ]
    },
    "Detector": {
      "type": "object",
      "properties": {
        "timer": {
          "type": "string",
          "description": "This text is the name of the timer."
        },
        "fires": {
          "type": "string",
          "description": "This text is the event that the timer fires."
        },
        "duration": {
          "anyOf": [
            {
              "$ref": "#/$defs/Quantity"
            },
            {
              "$ref": "#/$defs/Unbounded"
            },
            {
              "$ref": "#/$defs/Unknown"
            }
          ],
          "description": "This extent is how long the timer operates."
        },
        "beneath": {
          "type": "string",
          "description": "This identifier is the machine below whose timer it is, when the timer is not of the machine itself (`over`)."
        }
      },
      "required": [
        "timer",
        "fires",
        "duration"
      ]
    },
    "DqlSettings": {
      "type": "object",
      "properties": {
        "min": {
          "type": "number",
          "description": "This value is `limit_min`, in bytes. The default is 0."
        },
        "max": {
          "type": "number",
          "description": "This value is `limit_max`, in bytes. The default is `DQL_MAX_LIMIT`."
        },
        "hold": {
          "type": "number",
          "description": "This value is the hold time of the slack, in ticks of the kernel."
        }
      },
      "required": [
        "hold"
      ]
    },
    "DqlState": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "This value is the limit, in bytes."
        },
        "adjusted": {
          "type": "number",
          "description": "This value is the limit plus the bytes completed (`adj_limit`)."
        },
        "queued": {
          "type": "number",
          "description": "This value is each byte queued from the start."
        },
        "completed": {
          "type": "number",
          "description": "This value is each byte completed from the start."
        },
        "last": {
          "type": "number",
          "description": "This value is the bytes of the last hand-over."
        },
        "beforeQueued": {
          "type": "number",
          "description": "This value is the bytes queued at the completion before (`prev_num_queued`)."
        },
        "beforeOver": {
          "type": "number",
          "description": "This value is the bytes above the limit at the completion before (`prev_ovlimit`)."
        },
        "beforeLast": {
          "type": "number",
          "description": "This value is the last hand-over at the completion before (`prev_last_obj_cnt`)."
        },
        "slack": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "This value is the least slack since `slackSince`, or null with no slack yet."
        },
        "slackSince": {
          "type": "number",
          "description": "This value is the tick that starts the hold of the slack."
        }
      },
      "required": [
        "limit",
        "adjusted",
        "queued",
        "completed",
        "last",
        "beforeQueued",
        "beforeOver",
        "beforeLast",
        "slack",
        "slackSince"
      ]
    },
    "Duplex": {
      "enum": [
        "full",
        "half"
      ]
    },
    "EgressOutcome": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "dropped"
            },
            "why": {
              "enum": [
                "limit",
                "size"
              ],
              "description": "A `limit` drop is a full queue. A `size` drop is a packet longer than the largest size of tbf."
            },
            "ahead": {
              "type": "number"
            },
            "bytes": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "why",
            "ahead",
            "bytes"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "sent"
            },
            "at": {
              "type": "number",
              "description": "This value is the time that the packet leaves the qdisc, in nanoseconds."
            },
            "ahead": {
              "type": "number",
              "description": "This value is the packets in the queue at the arrival of the packet."
            },
            "bytes": {
              "type": "number",
              "description": "This value is the bytes in the queue at the arrival of the packet."
            }
          },
          "required": [
            "kind",
            "at",
            "ahead",
            "bytes"
          ]
        }
      ]
    },
    "EgressPacket": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number",
          "description": "This value is the time of the arrival, in nanoseconds. The arrivals of a schedule do not go back in time."
        },
        "length": {
          "type": "number",
          "description": "This value is the qdisc length of the packet, in bytes."
        }
      },
      "required": [
        "at",
        "length"
      ]
    },
    "Expr": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "const": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "const",
            "unit"
          ]
        },
        {
          "type": "object",
          "properties": {
            "expr": {
              "type": "string"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "expr",
            "unit"
          ]
        },
        {
          "type": "object",
          "properties": {
            "knob": {
              "type": "string"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "knob",
            "unit"
          ]
        },
        {
          "type": "object",
          "properties": {
            "model": {
              "type": "string"
            },
            "knobs": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "model",
            "knobs",
            "unit"
          ]
        }
      ]
    },
    "Extent": {
      "anyOf": [
        {
          "$ref": "#/$defs/Quantity"
        },
        {
          "$ref": "#/$defs/Unbounded"
        }
      ]
    },
    "Firing": {
      "type": "object",
      "properties": {
        "fired": {
          "type": "number"
        },
        "low": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the sum of the waits to this firing, each less how early it can fire."
        },
        "high": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the sum of the waits to this firing, each plus how late it can fire."
        }
      },
      "required": [
        "fired",
        "low",
        "high"
      ]
    },
    "FlowOutcome": {
      "type": "object",
      "properties": {
        "path": {
          "enum": [
            "card",
            "slow"
          ],
          "description": "the card does all the work, or the packet goes to the slow path"
        },
        "reason": {
          "$ref": "#/$defs/FlowReason"
        },
        "at": {
          "type": "number"
        },
        "flow": {
          "type": "string"
        }
      },
      "required": [
        "path",
        "reason",
        "at",
        "flow"
      ]
    },
    "FlowPacket": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number"
        },
        "flow": {
          "type": "string"
        }
      },
      "required": [
        "at",
        "flow"
      ]
    },
    "FlowReason": {
      "enum": [
        "first",
        "full",
        "hit",
        "installing"
      ]
    },
    "FlowTableSchedule": {
      "type": "object",
      "properties": {
        "outcomes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FlowOutcome"
          },
          "description": "the path of each packet with its reason, in the sequence of the packets"
        },
        "most": {
          "type": "number",
          "description": "the largest count of entries, with the entries that do not operate yet"
        },
        "installs": {
          "type": "number",
          "description": "the entries that the host installed"
        }
      },
      "required": [
        "outcomes",
        "most",
        "installs"
      ]
    },
    "FlowTableSettings": {
      "type": "object",
      "properties": {
        "capacity": {
          "type": "number",
          "description": "the entries that the card holds"
        },
        "install": {
          "type": "number",
          "description": "the time from the first packet of a flow to its entry on the card"
        },
        "idle": {
          "type": "number",
          "description": "the time with no packet after which the entry goes away"
        }
      },
      "required": [
        "capacity",
        "install",
        "idle"
      ]
    },
    "HostCosts": {
      "type": "object",
      "properties": {
        "call": {
          "type": "number",
          "description": "a system call: the entry and the exit"
        },
        "stack": {
          "type": "number",
          "description": "the work of TCP, IP and the qdisc for one packet"
        },
        "cache": {
          "type": "number",
          "description": "one access to a line in the cache of the core"
        },
        "memory": {
          "type": "number",
          "description": "one access to a line in the memory of the same node"
        },
        "cross": {
          "type": "number",
          "description": "the time that a move between two nodes adds"
        },
        "mmio": {
          "type": "number",
          "description": "a write to a register of the card. The core does not wait for the card"
        },
        "dmaRead": {
          "type": "number",
          "description": "the round trip of a DMA read, with no data"
        },
        "dmaWrite": {
          "type": "number",
          "description": "a DMA write, with no data"
        },
        "interrupt": {
          "type": "number",
          "description": "from the interrupt message to the first instruction of NAPI"
        },
        "wake": {
          "type": "number",
          "description": "from the call that wakes a thread to its first instruction"
        },
        "copyRate": {
          "type": "number",
          "description": "the rate of a copy by a core, in bytes per second"
        }
      },
      "required": [
        "call",
        "stack",
        "cache",
        "memory",
        "cross",
        "mmio",
        "dmaRead",
        "dmaWrite",
        "interrupt",
        "wake",
        "copyRate"
      ]
    },
    "HostPath": {
      "type": "object",
      "properties": {
        "bytes": {
          "type": "number"
        },
        "costs": {
          "$ref": "#/$defs/HostCosts"
        },
        "places": {
          "$ref": "#/$defs/HostPlaces"
        },
        "link": {
          "$ref": "#/$defs/PcieLink"
        },
        "held": {
          "type": "number",
          "description": "the time that the card holds an interrupt for this frame"
        }
      },
      "required": [
        "bytes",
        "costs",
        "places",
        "link",
        "held"
      ]
    },
    "HostPlaces": {
      "type": "object",
      "properties": {
        "program": {
          "type": "number"
        },
        "interrupt": {
          "type": "number"
        },
        "card": {
          "type": "number"
        }
      },
      "required": [
        "program",
        "interrupt",
        "card"
      ]
    },
    "HostStep_ReceiveStepId": {
      "type": "object",
      "properties": {
        "id": {
          "$ref": "#/$defs/ReceiveStepId"
        },
        "takes": {
          "type": "number"
        },
        "copies": {
          "type": "number"
        },
        "cross": {
          "type": "boolean"
        }
      },
      "required": [
        "id",
        "takes",
        "copies",
        "cross"
      ]
    },
    "HostStep_SendStepId": {
      "type": "object",
      "properties": {
        "id": {
          "$ref": "#/$defs/SendStepId"
        },
        "takes": {
          "type": "number"
        },
        "copies": {
          "type": "number"
        },
        "cross": {
          "type": "boolean"
        }
      },
      "required": [
        "id",
        "takes",
        "copies",
        "cross"
      ]
    },
    "LineCode": {
      "type": "object",
      "properties": {
        "rate": {
          "type": "number",
          "description": "the rate of the frames, in bytes per second, as `ethernetWireTime` takes it"
        },
        "lanes": {
          "type": "number",
          "description": "the lanes that share the bits of one direction: the pairs of a copper cable, or the lanes of a module"
        },
        "symbolRate": {
          "type": "number",
          "description": "the symbols of one lane in one second"
        },
        "levels": {
          "type": "number",
          "description": "the voltages or the light levels of a symbol"
        },
        "bits": {
          "type": "number",
          "description": "`bits` bits of the frame go in `symbols` symbols of one lane"
        },
        "symbols": {
          "type": "number"
        },
        "code": {
          "type": "string",
          "description": "the name of the code"
        },
        "clause": {
          "type": "string",
          "description": "the clause of IEEE Std 802.3"
        },
        "shared": {
          "type": "boolean",
          "description": "a shared lane carries the two directions at the same time"
        }
      },
      "required": [
        "rate",
        "lanes",
        "symbolRate",
        "levels",
        "bits",
        "symbols",
        "code",
        "clause",
        "shared"
      ]
    },
    "LinkEnd": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "auto": {
              "const": false
            },
            "speed": {
              "type": "number"
            },
            "duplex": {
              "$ref": "#/$defs/Duplex"
            }
          },
          "required": [
            "auto",
            "speed",
            "duplex"
          ]
        },
        {
          "type": "object",
          "properties": {
            "auto": {
              "const": true
            },
            "modes": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/LinkMode"
              }
            }
          },
          "required": [
            "auto",
            "modes"
          ]
        }
      ]
    },
    "LinkMode": {
      "type": "object",
      "properties": {
        "speed": {
          "type": "number"
        },
        "duplex": {
          "$ref": "#/$defs/Duplex"
        }
      },
      "required": [
        "speed",
        "duplex"
      ]
    },
    "LinkResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "up": {
              "const": false
            },
            "why": {
              "enum": [
                "no common mode",
                "the speed needs a negotiation",
                "two speeds"
              ]
            }
          },
          "required": [
            "up",
            "why"
          ]
        },
        {
          "type": "object",
          "properties": {
            "up": {
              "const": true
            },
            "speed": {
              "type": "number"
            },
            "a": {
              "$ref": "#/$defs/Duplex"
            },
            "b": {
              "$ref": "#/$defs/Duplex"
            },
            "mismatch": {
              "type": "boolean"
            },
            "why": {
              "enum": [
                "fixed",
                "negotiated",
                "sensed"
              ]
            }
          },
          "required": [
            "up",
            "speed",
            "a",
            "b",
            "mismatch",
            "why"
          ]
        }
      ]
    },
    "Machine": {
      "type": "object",
      "properties": {
        "format": {
          "const": "mark1russell7.machine/1",
          "description": "This text is the name and the version of the format."
        },
        "id": {
          "type": "string",
          "description": "This text identifies the document."
        },
        "title": {
          "type": "string",
          "description": "This text is the name of the machine for a person."
        },
        "layer": {
          "$ref": "#/$defs/Vantage",
          "description": "This word is the layer that the machine is seen from."
        },
        "version": {
          "type": "string",
          "description": "This text is the version of the document."
        },
        "conditions": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "These texts are the conditions that the document applies to, each by its name."
        },
        "sources": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "ref": {
                "type": "string"
              },
              "rung": {
                "enum": [
                  "derived",
                  "documented",
                  "implemented",
                  "normative",
                  "observed"
                ]
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "ref",
              "rung"
            ]
          },
          "description": "These records are the sources of the document, each with the strength of its evidence."
        },
        "states": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "initial": {
                "type": "boolean"
              },
              "final": {
                "type": "boolean"
              },
              "pseudo": {
                "type": "boolean"
              },
              "note": {
                "type": "string"
              }
            }
          },
          "description": "These are the states, each by its name."
        },
        "events": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "kind": {
                "enum": [
                  "app",
                  "local",
                  "packet",
                  "peer",
                  "rx",
                  "timer",
                  "tx"
                ]
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "kind"
            ]
          },
          "description": "These are the events, each by its name."
        },
        "knobs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "key": {
                "type": "string"
              },
              "scope": {
                "type": "string"
              },
              "unit": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ]
              },
              "default": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "number"
                  }
                ]
              },
              "off": {
                "type": "number",
                "description": "This value turns the knob's timers off: a time that reads the knob at it has no bound."
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "key",
              "scope",
              "unit",
              "default"
            ]
          },
          "description": "These are the settings that change the timers and the guards, each by its name."
        },
        "timers": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Timer"
          },
          "description": "These are the timers, each by its name."
        },
        "realizes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Realization"
          },
          "description": "These are the mechanisms whose time this machine gives, by the identifier of each mechanism."
        },
        "over": {
          "$ref": "#/$defs/Over",
          "description": "This is the machine that this machine operates on, for a machine on another machine."
        },
        "transitions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TransitionDef"
          },
          "description": "These are the transitions between the states."
        },
        "observe": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "states": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                }
              },
              "hides": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "fidelity": {
                "enum": [
                  "complete",
                  "derived",
                  "lossy",
                  "sampled"
                ]
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "states",
              "fidelity"
            ]
          },
          "description": "These records tell what each observer shows of the states."
        },
        "generated": {
          "type": "object",
          "properties": {
            "from": {
              "type": "string"
            },
            "by": {
              "type": "string"
            }
          },
          "required": [
            "from",
            "by"
          ],
          "description": "This record tells the source and the program of a document that a program made."
        }
      },
      "required": [
        "format",
        "id",
        "title",
        "layer",
        "version",
        "sources",
        "states",
        "events",
        "knobs",
        "timers",
        "transitions"
      ]
    },
    "Manifestation": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "passes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "delivers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These are the events that the failure itself sends one time, for example the FIN of a process that stopped with SIGKILL. A delivered event that a transition takes from the state of the connection detects the failure at once."
        },
        "errno": {
          "type": "object",
          "properties": {
            "errno": {
              "type": "string"
            },
            "timers": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "errno",
            "timers"
          ],
          "description": "This errno replaces ETIMEDOUT when one of these timers gives up. Linux keeps an ICMP error on an established socket as a soft error, and the timeout reports it (`tcp_write_err`). An ICMP counts only when it quotes a segment in the window (`tcp_v4_err`). A retransmission is in the window. A keepalive probe uses the sequence number before `snd_una`, thus its ICMP does not count."
        },
        "replaces": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "duration": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "const": {
                        "type": "number"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "const",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "expr": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "expr",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "knob": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "knob",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "model": {
                        "type": "string"
                      },
                      "knobs": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "model",
                      "knobs",
                      "unit"
                    ]
                  }
                ]
              },
              "lateness": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "const": {
                        "type": "number"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "const",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "expr": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "expr",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "knob": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "knob",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "model": {
                        "type": "string"
                      },
                      "knobs": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "model",
                      "knobs",
                      "unit"
                    ]
                  }
                ]
              },
              "early": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "const": {
                        "type": "number"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "const",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "expr": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "expr",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "knob": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "knob",
                      "unit"
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "model": {
                        "type": "string"
                      },
                      "knobs": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "unit": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "model",
                      "knobs",
                      "unit"
                    ]
                  }
                ]
              }
            }
          },
          "description": "These are the durations that the failure changes, by timer. For example, an ICMP host unreachable for each retransmission reverts the backoff of the retransmission timer."
        }
      },
      "required": [
        "name",
        "passes"
      ]
    },
    "MemcgLevel": {
      "type": "object",
      "properties": {
        "usage": {
          "type": "number"
        },
        "high": {
          "type": "number"
        }
      },
      "required": [
        "usage",
        "high"
      ]
    },
    "MemcgSleepBounds": {
      "type": "object",
      "properties": {
        "first": {
          "type": "number",
          "description": "This usage is the lowest usage that gives a sleep, in pages."
        },
        "capped": {
          "type": "number",
          "description": "This usage is the lowest usage whose sleep is the cap of 2 s, in pages."
        }
      },
      "required": [
        "first",
        "capped"
      ]
    },
    "MemcgThrottle": {
      "type": "object",
      "properties": {
        "over": {
          "type": "number",
          "description": "These are the charges that left the cgroup above its high: each one sends the task to reclaim."
        },
        "sleeps": {
          "type": "number",
          "description": "These are the charges whose debt put the task to sleep."
        },
        "jiffies": {
          "type": "number",
          "description": "This is the sum of the sleeps, in jiffies."
        },
        "late": {
          "type": "number",
          "description": "This is how late the timer wheel can end those sleeps, in jiffies: one granularity of the level of each."
        },
        "high": {
          "type": "number",
          "description": "These are the events `high` of the cgroup of the task: one at each reclaim of a charge, 17 at a charge that sleeps."
        }
      },
      "required": [
        "over",
        "sleeps",
        "jiffies",
        "late",
        "high"
      ]
    },
    "NetemQueue": {
      "type": "object",
      "properties": {
        "latency": {
          "type": "number",
          "description": "This value is the delay of each packet, in nanoseconds, with no jitter."
        },
        "limit": {
          "type": "number",
          "description": "This value is the most packets that the queue of netem holds."
        },
        "rate": {
          "type": "number",
          "description": "This value is the rate in bytes per second."
        },
        "packetOverhead": {
          "type": "number",
          "description": "This value is the overhead that netem adds to each length. It can be negative."
        },
        "cellSize": {
          "type": "number",
          "description": "This value is the size of one cell. With 0, netem counts no cells."
        },
        "cellOverhead": {
          "type": "number",
          "description": "This value is the overhead of each cell. It can be negative."
        }
      },
      "required": [
        "limit",
        "rate"
      ]
    },
    "NetemRate": {
      "type": "object",
      "properties": {
        "rate": {
          "type": "number",
          "description": "This value is the rate in bytes per second."
        },
        "packetOverhead": {
          "type": "number",
          "description": "This value is the overhead that netem adds to each length. It can be negative."
        },
        "cellSize": {
          "type": "number",
          "description": "This value is the size of one cell. With 0, netem counts no cells."
        },
        "cellOverhead": {
          "type": "number",
          "description": "This value is the overhead of each cell. It can be negative."
        }
      },
      "required": [
        "rate"
      ]
    },
    "NetfilterChain": {
      "type": "object",
      "properties": {
        "family": {
          "enum": [
            "arp",
            "bridge",
            "inet",
            "ip",
            "ip6",
            "netdev"
          ],
          "description": "the family of the table. `inet` holds the two IP families"
        },
        "table": {
          "type": "string"
        },
        "name": {
          "type": "string"
        },
        "base": {
          "type": "object",
          "properties": {
            "type": {
              "enum": [
                "filter",
                "nat",
                "route"
              ]
            },
            "hook": {
              "anyOf": [
                {
                  "const": "forward"
                },
                {
                  "const": "input"
                },
                {
                  "const": "output"
                },
                {
                  "const": "postrouting"
                },
                {
                  "const": "prerouting"
                },
                {
                  "type": "string"
                }
              ]
            },
            "priority": {
              "type": "number"
            },
            "policy": {
              "enum": [
                "accept",
                "drop"
              ]
            }
          },
          "required": [
            "type",
            "hook",
            "priority",
            "policy"
          ],
          "description": "a base chain has a hook. The other chains wait for a jump. A hook that is not one of the five stays as text"
        },
        "rules": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NetfilterRule"
          }
        }
      },
      "required": [
        "family",
        "table",
        "name",
        "rules"
      ]
    },
    "NetfilterField": {
      "enum": [
        "destination",
        "destination-port",
        "draw",
        "family",
        "in",
        "mark",
        "out",
        "protocol",
        "source",
        "source-port",
        "state"
      ]
    },
    "NetfilterHook": {
      "enum": [
        "forward",
        "input",
        "output",
        "postrouting",
        "prerouting"
      ]
    },
    "NetfilterHost": {
      "type": "object",
      "properties": {
        "from": {
          "enum": [
            "program",
            "wire"
          ]
        },
        "routes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Route"
          }
        },
        "addresses": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "the addresses of the host"
        },
        "stored": {
          "type": "object",
          "properties": {
            "prerouting": {
              "type": "object",
              "properties": {
                "source": {
                  "type": "string"
                },
                "destination": {
                  "type": "string"
                },
                "sourcePort": {
                  "type": "number"
                },
                "destinationPort": {
                  "type": "number"
                }
              }
            },
            "input": {
              "type": "object",
              "properties": {
                "source": {
                  "type": "string"
                },
                "destination": {
                  "type": "string"
                },
                "sourcePort": {
                  "type": "number"
                },
                "destinationPort": {
                  "type": "number"
                }
              }
            },
            "forward": {
              "type": "object",
              "properties": {
                "source": {
                  "type": "string"
                },
                "destination": {
                  "type": "string"
                },
                "sourcePort": {
                  "type": "number"
                },
                "destinationPort": {
                  "type": "number"
                }
              }
            },
            "output": {
              "type": "object",
              "properties": {
                "source": {
                  "type": "string"
                },
                "destination": {
                  "type": "string"
                },
                "sourcePort": {
                  "type": "number"
                },
                "destinationPort": {
                  "type": "number"
                }
              }
            },
            "postrouting": {
              "type": "object",
              "properties": {
                "source": {
                  "type": "string"
                },
                "destination": {
                  "type": "string"
                },
                "sourcePort": {
                  "type": "number"
                },
                "destinationPort": {
                  "type": "number"
                }
              }
            }
          },
          "description": "the changes that conntrack holds for this connection, from `storedChanges`"
        }
      },
      "required": [
        "from",
        "routes",
        "addresses"
      ]
    },
    "NetfilterPacket": {
      "type": "object",
      "properties": {
        "protocol": {
          "type": "string",
          "description": "the protocol above IP, for example `tcp`"
        },
        "source": {
          "type": "string"
        },
        "destination": {
          "type": "string"
        },
        "sourcePort": {
          "type": "number"
        },
        "destinationPort": {
          "type": "number"
        },
        "state": {
          "$ref": "#/$defs/ConntrackState"
        },
        "in": {
          "type": "string",
          "description": "the device that the packet came from"
        },
        "out": {
          "type": "string",
          "description": "the device that the packet goes to"
        },
        "mark": {
          "type": "number"
        },
        "draw": {
          "type": "number",
          "description": "the random draw of a rule that chooses at random, from 0 to 1. The default is 0"
        }
      },
      "required": [
        "protocol",
        "source",
        "destination",
        "state"
      ]
    },
    "NetfilterPath": {
      "type": "object",
      "properties": {
        "hooks": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "result": {
                "$ref": "#/$defs/NetfilterResult",
                "description": "the end of the walk. `uncertain` tells that a rule has a condition that the reader of the rules does not know"
              },
              "visits": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/NetfilterVisit"
                },
                "description": "the rules that the packet met, in their sequence"
              },
              "packet": {
                "$ref": "#/$defs/NetfilterPacket",
                "description": "the packet after the hook"
              },
              "hook": {
                "$ref": "#/$defs/NetfilterHook"
              }
            },
            "required": [
              "result",
              "visits",
              "packet",
              "hook"
            ]
          },
          "description": "the hooks that the packet met, each with its walk, in their sequence"
        },
        "end": {
          "enum": [
            "drop",
            "no route",
            "program",
            "uncertain",
            "wire"
          ],
          "description": "where the packet ends: at a program of the host, on the wire, or at a drop. `no route` tells that no route matches"
        },
        "packet": {
          "$ref": "#/$defs/NetfilterPacket",
          "description": "the packet at its end"
        }
      },
      "required": [
        "hooks",
        "end",
        "packet"
      ]
    },
    "NetfilterPattern": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "number"
        },
        {
          "type": "object",
          "properties": {
            "all": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/NetfilterPattern"
              }
            }
          },
          "required": [
            "all"
          ]
        },
        {
          "type": "object",
          "properties": {
            "any": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/NetfilterPattern"
              }
            }
          },
          "required": [
            "any"
          ]
        },
        {
          "type": "object",
          "properties": {
            "from": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "number"
                }
              ]
            },
            "to": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "number"
                }
              ]
            }
          },
          "required": [
            "from",
            "to"
          ]
        },
        {
          "type": "object",
          "properties": {
            "prefix": {
              "type": "string"
            },
            "length": {
              "type": "number"
            }
          },
          "required": [
            "prefix",
            "length"
          ]
        }
      ]
    },
    "NetfilterResult": {
      "enum": [
        "accept",
        "drop",
        "uncertain"
      ]
    },
    "NetfilterRule": {
      "type": "object",
      "properties": {
        "statements": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NetfilterStatement"
          }
        },
        "handle": {
          "type": "number"
        },
        "comment": {
          "type": "string"
        }
      },
      "required": [
        "statements"
      ]
    },
    "NetfilterStatement": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "map"
            },
            "fields": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/NetfilterField"
              }
            },
            "buckets": {
              "type": "number"
            },
            "entries": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "$ref": "#/$defs/NetfilterPattern"
                  },
                  {
                    "$ref": "#/$defs/NetfilterVerdict"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              }
            }
          },
          "required": [
            "kind",
            "fields",
            "entries"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "mark"
            },
            "value": {
              "type": "number"
            },
            "keep": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "value"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "match"
            },
            "mask": {
              "type": "number"
            },
            "fields": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/NetfilterField"
              }
            },
            "op": {
              "enum": [
                "!=",
                "<",
                "<=",
                "==",
                ">",
                ">="
              ]
            },
            "pattern": {
              "$ref": "#/$defs/NetfilterPattern"
            }
          },
          "required": [
            "kind",
            "fields",
            "op",
            "pattern"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "note"
            },
            "text": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "text"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "notrack"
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
              "const": "unknown"
            },
            "text": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "text"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "verdict"
            },
            "verdict": {
              "$ref": "#/$defs/NetfilterVerdict"
            }
          },
          "required": [
            "kind",
            "verdict"
          ]
        }
      ]
    },
    "NetfilterStoredChanges": {
      "type": "object",
      "properties": {
        "prerouting": {
          "type": "object",
          "properties": {
            "source": {
              "type": "string"
            },
            "destination": {
              "type": "string"
            },
            "sourcePort": {
              "type": "number"
            },
            "destinationPort": {
              "type": "number"
            }
          },
          "description": "the change at `prerouting`"
        },
        "input": {
          "type": "object",
          "properties": {
            "source": {
              "type": "string"
            },
            "destination": {
              "type": "string"
            },
            "sourcePort": {
              "type": "number"
            },
            "destinationPort": {
              "type": "number"
            }
          },
          "description": "the change at `input`"
        },
        "forward": {
          "type": "object",
          "properties": {
            "source": {
              "type": "string"
            },
            "destination": {
              "type": "string"
            },
            "sourcePort": {
              "type": "number"
            },
            "destinationPort": {
              "type": "number"
            }
          },
          "description": "the change at `forward`"
        },
        "output": {
          "type": "object",
          "properties": {
            "source": {
              "type": "string"
            },
            "destination": {
              "type": "string"
            },
            "sourcePort": {
              "type": "number"
            },
            "destinationPort": {
              "type": "number"
            }
          },
          "description": "the change at `output`"
        },
        "postrouting": {
          "type": "object",
          "properties": {
            "source": {
              "type": "string"
            },
            "destination": {
              "type": "string"
            },
            "sourcePort": {
              "type": "number"
            },
            "destinationPort": {
              "type": "number"
            }
          },
          "description": "the change at `postrouting`"
        }
      }
    },
    "NetfilterVerdict": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "enum": [
                "accept",
                "continue",
                "drop",
                "masquerade",
                "reject",
                "return"
              ]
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
              "enum": [
                "dnat",
                "redirect",
                "snat"
              ]
            },
            "address": {
              "type": "string"
            },
            "port": {
              "type": "number"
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
              "enum": [
                "goto",
                "jump"
              ]
            },
            "chain": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "chain"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "unknown"
            },
            "text": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "text"
          ]
        }
      ]
    },
    "NetfilterVisit": {
      "type": "object",
      "properties": {
        "hook": {
          "$ref": "#/$defs/NetfilterHook"
        },
        "priority": {
          "type": "number"
        },
        "chain": {
          "$ref": "#/$defs/NetfilterChain"
        },
        "rule": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "verdict": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "enum": [
                    "accept",
                    "continue",
                    "drop",
                    "masquerade",
                    "reject",
                    "return"
                  ]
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
                  "enum": [
                    "dnat",
                    "redirect",
                    "snat"
                  ]
                },
                "address": {
                  "type": "string"
                },
                "port": {
                  "type": "number"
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
                  "enum": [
                    "goto",
                    "jump"
                  ]
                },
                "chain": {
                  "type": "string"
                }
              },
              "required": [
                "kind",
                "chain"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "unknown"
                },
                "text": {
                  "type": "string"
                }
              },
              "required": [
                "kind",
                "text"
              ]
            }
          ],
          "description": "the verdict of the rule. `null` tells that the rule does not match, or that it has no verdict"
        },
        "matched": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "const": "unknown"
            }
          ]
        },
        "packet": {
          "$ref": "#/$defs/NetfilterPacket",
          "description": "the packet after the rule"
        }
      },
      "required": [
        "hook",
        "priority",
        "chain",
        "rule",
        "verdict",
        "matched",
        "packet"
      ]
    },
    "NetfilterWalk": {
      "type": "object",
      "properties": {
        "result": {
          "$ref": "#/$defs/NetfilterResult",
          "description": "the end of the walk. `uncertain` tells that a rule has a condition that the reader of the rules does not know"
        },
        "visits": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NetfilterVisit"
          },
          "description": "the rules that the packet met, in their sequence"
        },
        "packet": {
          "$ref": "#/$defs/NetfilterPacket",
          "description": "the packet after the hook"
        }
      },
      "required": [
        "result",
        "visits",
        "packet"
      ]
    },
    "NicQueue": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "This value is the most packets that the pfifo holds."
        },
        "rate": {
          "type": "number",
          "description": "This value is the rate of the link, in bytes per second."
        },
        "descriptors": {
          "type": "number",
          "description": "This value is the descriptors of the ring: `ethtool -G <device> tx <n>`. The default is 256."
        },
        "descriptorsPerFrame": {
          "type": "number",
          "description": "This value is the descriptors of one frame. The default is 2."
        },
        "interval": {
          "type": "number",
          "description": "This value is the least time between two interrupts, in nanoseconds. The default is 0."
        },
        "bql": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "object",
              "properties": {
                "min": {
                  "type": "number"
                },
                "max": {
                  "type": "number"
                }
              }
            }
          ],
          "description": "This choice sets the byte queue limits. The value null turns them off. The default is on, with the values of the kernel."
        },
        "hz": {
          "type": "number",
          "description": "This value is the ticks of the kernel in each second. The default is 1000."
        }
      },
      "required": [
        "limit",
        "rate"
      ]
    },
    "Node": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "op": {
              "enum": [
                "*",
                "+",
                "-",
                "/"
              ]
            },
            "a": {
              "$ref": "#/$defs/Node"
            },
            "b": {
              "$ref": "#/$defs/Node"
            }
          },
          "required": [
            "op",
            "a",
            "b"
          ]
        },
        {
          "type": "object",
          "properties": {
            "op": {
              "const": "knob"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "op",
            "name"
          ]
        },
        {
          "type": "object",
          "properties": {
            "op": {
              "enum": [
                "ceil",
                "floor",
                "max",
                "min",
                "pow"
              ]
            },
            "args": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Node"
              }
            }
          },
          "required": [
            "op",
            "args"
          ]
        },
        {
          "type": "object",
          "properties": {
            "op": {
              "const": "neg"
            },
            "a": {
              "$ref": "#/$defs/Node"
            }
          },
          "required": [
            "op",
            "a"
          ]
        },
        {
          "type": "object",
          "properties": {
            "op": {
              "const": "num"
            },
            "n": {
              "$ref": "#/$defs/Rational"
            }
          },
          "required": [
            "op",
            "n"
          ]
        }
      ]
    },
    "OomTask": {
      "type": "object",
      "properties": {
        "rss": {
          "type": "number",
          "description": "This count is the resident pages of the task: its anonymous, file and shared memory pages."
        },
        "swap": {
          "type": "number",
          "description": "This count is the swap entries of the task."
        },
        "pageTables": {
          "type": "number",
          "description": "This count is the bytes of the page tables of the task."
        },
        "adj": {
          "type": "number",
          "description": "This value is the `oom_score_adj` of the task, from −1000 to 1000."
        }
      },
      "required": [
        "rss",
        "swap",
        "pageTables",
        "adj"
      ]
    },
    "Over": {
      "type": "object",
      "properties": {
        "machine": {
          "type": "string",
          "description": "This identifier is the machine below, as a graph identifies its document."
        },
        "states": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "This map gives the state of the lower machine that each state of this machine is on."
        },
        "sets": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Expr"
          },
          "description": "These are the knobs of the lower machine that this machine sets, by their lower names, over its own knobs."
        },
        "ends": {
          "type": "string",
          "description": "This event is the event of this machine that the end of the lower machine arrives as."
        },
        "note": {
          "type": "string"
        }
      },
      "required": [
        "machine",
        "states",
        "sets",
        "ends"
      ]
    },
    "PathChange": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number"
        },
        "up": {
          "type": "boolean"
        }
      },
      "required": [
        "at",
        "up"
      ]
    },
    "PathSpan": {
      "type": "object",
      "properties": {
        "from": {
          "type": "number"
        },
        "to": {
          "type": "number"
        },
        "path": {
          "enum": [
            "lost",
            "primary",
            "standby"
          ]
        }
      },
      "required": [
        "from",
        "to",
        "path"
      ]
    },
    "PcieLink": {
      "type": "object",
      "properties": {
        "generation": {
          "enum": [
            1,
            2,
            3,
            4,
            5
          ]
        },
        "lanes": {
          "type": "number"
        },
        "payload": {
          "type": "number"
        }
      },
      "required": [
        "generation",
        "lanes",
        "payload"
      ]
    },
    "PschedFactor": {
      "type": "object",
      "properties": {
        "mult": {
          "type": "number",
          "description": "This value is the multiplier of the length, in 32 bits."
        },
        "shift": {
          "type": "number",
          "description": "This value is the number of bits of the right shift after the product."
        }
      },
      "required": [
        "mult",
        "shift"
      ]
    },
    "PschedRate": {
      "type": "object",
      "properties": {
        "rate": {
          "type": "number",
          "description": "This value is the rate in bytes per second."
        },
        "overhead": {
          "type": "number",
          "description": "This value is the overhead that the rate adds to each length."
        },
        "mpu": {
          "type": "number",
          "description": "This value is the least length that the rate counts."
        },
        "linklayer": {
          "enum": [
            "atm",
            "ethernet"
          ],
          "description": "An ATM link counts the length in cells of 48 bytes, and each cell takes 53 bytes."
        }
      },
      "required": [
        "rate"
      ]
    },
    "Quantity": {
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "description": "This number is the amount, in the unit."
        },
        "unit": {
          "type": "string",
          "description": "This text is the canonical symbol of the unit."
        }
      },
      "required": [
        "value",
        "unit"
      ]
    },
    "Rational": {
      "type": "object",
      "properties": {
        "n": {
          "type": "string",
          "pattern": "^-?(0|[1-9][0-9]*)$",
          "x-procedures-codec": "bigint",
          "description": "The numerator. It has the sign of the value."
        },
        "d": {
          "type": "string",
          "pattern": "^-?(0|[1-9][0-9]*)$",
          "x-procedures-codec": "bigint",
          "description": "The denominator. It is above 0, and it has no common factor with the numerator."
        }
      },
      "required": [
        "n",
        "d"
      ]
    },
    "Realization": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "duration": {
              "$ref": "#/$defs/Expr"
            },
            "lateness": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "const": {
                      "type": "number"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "const",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "expr": {
                      "type": "string"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "expr",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "knob": {
                      "type": "string"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "knob",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "model": {
                      "type": "string"
                    },
                    "knobs": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "model",
                    "knobs",
                    "unit"
                  ]
                }
              ]
            },
            "early": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "const": {
                      "type": "number"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "const",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "expr": {
                      "type": "string"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "expr",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "knob": {
                      "type": "string"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "knob",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "model": {
                      "type": "string"
                    },
                    "knobs": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "model",
                    "knobs",
                    "unit"
                  ]
                }
              ]
            },
            "note": {
              "type": "string"
            }
          },
          "required": [
            "duration"
          ]
        },
        {
          "type": "object",
          "properties": {
            "timer": {
              "type": "string"
            }
          },
          "required": [
            "timer"
          ]
        }
      ]
    },
    "ReceiveOutcome": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "dropped"
            },
            "at": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "at"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "received"
            },
            "at": {
              "type": "number"
            },
            "done": {
              "type": "number"
            },
            "interrupt": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "at",
            "done",
            "interrupt"
          ]
        }
      ]
    },
    "ReceiveRing": {
      "type": "object",
      "properties": {
        "descriptors": {
          "type": "number",
          "description": "the descriptors of the ring: each one holds one frame"
        },
        "delay": {
          "type": "number",
          "description": "`rx-usecs`, in nanoseconds: the card holds an interrupt for this time after the first frame. 0 holds nothing"
        },
        "frames": {
          "type": "number",
          "description": "`rx-frames`: the card stops the wait at this count of frames. 0 is no limit"
        },
        "interrupt": {
          "type": "number",
          "description": "from the interrupt message to the first poll"
        },
        "perFrame": {
          "type": "number",
          "description": "the time of NAPI for one frame. The descriptor is free after it"
        }
      },
      "required": [
        "descriptors",
        "delay",
        "frames",
        "interrupt",
        "perFrame"
      ]
    },
    "ReceiveSchedule": {
      "type": "object",
      "properties": {
        "outcomes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReceiveOutcome"
          },
          "description": "the outcome of each frame, in the sequence of the arrivals"
        },
        "interrupts": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "the time of each interrupt message"
        },
        "most": {
          "type": "number",
          "description": "the largest count of frames in the ring"
        }
      },
      "required": [
        "outcomes",
        "interrupts",
        "most"
      ]
    },
    "ReceiveStepId": {
      "enum": [
        "call",
        "copy",
        "held",
        "interrupt",
        "poll",
        "stack",
        "wake",
        "write-data",
        "write-descriptor"
      ]
    },
    "Recovery": {
      "type": "object",
      "properties": {
        "firings": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Firing"
          },
          "description": "These are its firings from its arming, up to the first one that surely comes after the end of the stall."
        },
        "first": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These are the firings that can be the first after the end of the stall. There is more than one when the end falls in the bounds of a firing: that firing can come before the end or after it."
        },
        "low": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the earliest time of the first firing after the end of the stall, from the arming."
        },
        "high": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the latest time of that firing, from the arming."
        }
      },
      "required": [
        "firings",
        "first",
        "low",
        "high"
      ]
    },
    "ReplayOptions": {
      "type": "object",
      "properties": {
        "machine": {
          "type": "string",
          "description": "Only the transitions of this machine replay. Without it, each transition of the trace replays."
        }
      }
    },
    "Replayable": {
      "type": "object",
      "properties": {
        "states": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "initial": {
                "type": "boolean"
              },
              "final": {
                "type": "boolean"
              },
              "pseudo": {
                "type": "boolean"
              },
              "note": {
                "type": "string"
              }
            }
          },
          "description": "These are the states, each by its name."
        },
        "id": {
          "type": "string",
          "description": "This text identifies the document."
        },
        "transitions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TransitionDef"
          },
          "description": "These are the transitions between the states."
        }
      },
      "required": [
        "states",
        "id",
        "transitions"
      ]
    },
    "RingCompletion": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number",
          "description": "This value is the time of the poll, in nanoseconds."
        },
        "frames": {
          "type": "number",
          "description": "This count is the number of frames that the poll frees."
        },
        "bytes": {
          "type": "number",
          "description": "This count is the number of bytes of those frames."
        },
        "limit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "This value is the byte limit after the completion, or null with no byte queue limits."
        }
      },
      "required": [
        "at",
        "frames",
        "bytes",
        "limit"
      ]
    },
    "RingOutcome": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "dropped"
            },
            "why": {
              "const": "limit"
            },
            "ahead": {
              "type": "number"
            },
            "bytes": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "why",
            "ahead",
            "bytes"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "sent"
            },
            "at": {
              "type": "number",
              "description": "This value is the time that the packet leaves the pfifo and enters the ring."
            },
            "ahead": {
              "type": "number",
              "description": "This value is the packets in the pfifo at the arrival of the packet."
            },
            "bytes": {
              "type": "number",
              "description": "This value is the bytes in the pfifo at the arrival of the packet."
            },
            "starts": {
              "type": "number",
              "description": "This value is the start of the packet on the wire, rounded up."
            },
            "ends": {
              "type": "number",
              "description": "This value is the end of the packet on the wire, rounded up."
            },
            "freed": {
              "type": "number",
              "description": "This value is the time that the driver frees the descriptors of the packet."
            }
          },
          "required": [
            "kind",
            "at",
            "ahead",
            "bytes",
            "starts",
            "ends",
            "freed"
          ]
        }
      ]
    },
    "RingSchedule": {
      "type": "object",
      "properties": {
        "outcomes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RingOutcome"
          },
          "description": "These are the outcomes of the packets, in the order of the packets."
        },
        "completions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RingCompletion"
          },
          "description": "These are the completions, in the order of time."
        }
      },
      "required": [
        "outcomes",
        "completions"
      ]
    },
    "Route": {
      "type": "object",
      "properties": {
        "prefix": {
          "type": "string"
        },
        "length": {
          "type": "number"
        },
        "device": {
          "type": "string"
        },
        "via": {
          "type": "string",
          "description": "the next hop. Without it, the destination is a neighbour on the device"
        },
        "metric": {
          "type": "number",
          "description": "the kernel takes the smaller metric between two routes with the same prefix. The default is 0"
        }
      },
      "required": [
        "prefix",
        "length",
        "device"
      ]
    },
    "RouteConvergence": {
      "type": "object",
      "properties": {
        "by": {
          "type": "string",
          "description": "The detector with the earliest latest time, or `link` for a link that goes down."
        },
        "low": {
          "type": "number",
          "description": "The low end, in seconds. The time is more than this value."
        },
        "high": {
          "type": "number",
          "description": "The high end, in seconds. The time is this value or less."
        }
      },
      "required": [
        "by",
        "low",
        "high"
      ]
    },
    "RouteDetector": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the detector, for example `bfd`."
        },
        "interval": {
          "type": "number",
          "description": "The interval of the packets that restart the timer, in seconds."
        },
        "length": {
          "type": "number",
          "description": "The length of the timer from the last packet, in seconds."
        }
      },
      "required": [
        "name",
        "interval",
        "length"
      ]
    },
    "RouteFailure": {
      "enum": [
        "link-down",
        "silence"
      ]
    },
    "RouteInterval": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The low end, in seconds. The time is more than this value."
        },
        "high": {
          "type": "number",
          "description": "The high end, in seconds. The time is this value or less."
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "RouteTerms": {
      "type": "object",
      "properties": {
        "message": {
          "type": "number",
          "description": "The time of one message from the neighbor to the next router, for example a withdraw of BGP."
        },
        "routers": {
          "type": "number",
          "description": "The count of the routers that the message goes through one after the other. The default is 0: the neighbor itself moves."
        },
        "compute": {
          "type": "number",
          "description": "The time from the first message until the routes are computed, for example the delay of SPF."
        },
        "install": {
          "type": "number",
          "description": "The time of the write of the routes from the daemon into the kernel."
        }
      }
    },
    "ScheduleOptions": {
      "type": "object",
      "properties": {
        "from": {
          "type": "number",
          "description": "This count is the first wait of the schedule. The default is 0, the wait from the arming."
        },
        "count": {
          "type": "number",
          "description": "This count is the most firings to give."
        },
        "until": {
          "anyOf": [
            {
              "$ref": "#/$defs/Quantity"
            },
            {
              "$ref": "#/$defs/Unbounded"
            }
          ],
          "description": "This time stops the schedule: the schedule keeps no firing after it."
        },
        "reach": {
          "anyOf": [
            {
              "$ref": "#/$defs/Quantity"
            },
            {
              "$ref": "#/$defs/Unbounded"
            }
          ],
          "description": "This time stops the schedule after the first firing at it or after it. That firing is in the schedule."
        }
      }
    },
    "Scheduled": {
      "type": "object",
      "properties": {
        "fired": {
          "type": "number",
          "description": "This count is the wait that ends in this firing: the wait after `fired` firings."
        },
        "at": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the sum of the waits to this firing, from the first wait of the schedule, in seconds."
        }
      },
      "required": [
        "fired",
        "at"
      ]
    },
    "SendStepId": {
      "enum": [
        "call",
        "completion",
        "copy",
        "descriptor",
        "doorbell",
        "free",
        "held",
        "interrupt",
        "read-data",
        "read-descriptor",
        "stack"
      ]
    },
    "Situation": {
      "type": "object",
      "properties": {
        "state": {
          "type": "string",
          "description": "This name is the state of the machine, for example ESTABLISHED."
        },
        "inFlight": {
          "type": "boolean",
          "description": "This flag tells if it had sent data that the peer had not acknowledged."
        }
      },
      "required": [
        "state",
        "inFlight"
      ]
    },
    "TbfBuckets": {
      "type": "object",
      "properties": {
        "buffer": {
          "type": "number",
          "description": "This value is the depth of the bucket of the rate, in nanoseconds."
        },
        "mtu": {
          "type": "number",
          "description": "This value is the depth of the bucket of the peak rate, in nanoseconds, or 0 with no peak rate."
        },
        "maxSize": {
          "type": "number",
          "description": "This value is the largest qdisc length that tbf takes, in bytes."
        }
      },
      "required": [
        "buffer",
        "mtu",
        "maxSize"
      ]
    },
    "TbfPeak": {
      "type": "object",
      "properties": {
        "burst": {
          "type": "number",
          "description": "This value is the depth of the bucket of the peak rate, in bytes (`TCA_TBF_PBURST`)."
        },
        "rate": {
          "type": "number",
          "description": "This value is the rate in bytes per second."
        },
        "overhead": {
          "type": "number",
          "description": "This value is the overhead that the rate adds to each length."
        },
        "mpu": {
          "type": "number",
          "description": "This value is the least length that the rate counts."
        },
        "linklayer": {
          "enum": [
            "atm",
            "ethernet"
          ],
          "description": "An ATM link counts the length in cells of 48 bytes, and each cell takes 53 bytes."
        }
      },
      "required": [
        "burst",
        "rate"
      ]
    },
    "TbfQueue": {
      "type": "object",
      "properties": {
        "rate": {
          "$ref": "#/$defs/PschedRate"
        },
        "burst": {
          "type": "number"
        },
        "limit": {
          "type": "number"
        },
        "peak": {
          "$ref": "#/$defs/TbfPeak"
        }
      },
      "required": [
        "rate",
        "burst",
        "limit"
      ]
    },
    "Timer": {
      "type": "object",
      "properties": {
        "duration": {
          "$ref": "#/$defs/Expr"
        },
        "lateness": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "const": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "const",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "expr": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "expr",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "knob": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "knob",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "model": {
                  "type": "string"
                },
                "knobs": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "model",
                "knobs",
                "unit"
              ]
            }
          ]
        },
        "early": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "const": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "const",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "expr": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "expr",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "knob": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "knob",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "model": {
                  "type": "string"
                },
                "knobs": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "model",
                "knobs",
                "unit"
              ]
            }
          ]
        },
        "arms": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "cancels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "fires": {
          "type": "string"
        },
        "backoff": {
          "type": "object",
          "properties": {
            "resets": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "resets"
          ],
          "description": "A backoff timer starts again after it fires, and no wait is shorter than the wait before it. Examples are the retransmission timer of the kernel, its SYN timer and the reconnect of a driver. Its duration, lateness and early bound are those of one wait. They can read `fired`: the number of times that it fired after the last of its `resets`."
        },
        "note": {
          "type": "string"
        }
      },
      "required": [
        "duration",
        "arms",
        "fires"
      ]
    },
    "TimerBounds": {
      "type": "object",
      "properties": {
        "duration": {
          "anyOf": [
            {
              "$ref": "#/$defs/Quantity"
            },
            {
              "$ref": "#/$defs/Unbounded"
            },
            {
              "$ref": "#/$defs/Unknown"
            }
          ],
          "description": "This extent is how long the timer operates."
        },
        "lateness": {
          "anyOf": [
            {
              "$ref": "#/$defs/Quantity"
            },
            {
              "$ref": "#/$defs/Unbounded"
            },
            {
              "$ref": "#/$defs/Unknown"
            }
          ],
          "description": "This extent is how late the timer can fire."
        },
        "early": {
          "anyOf": [
            {
              "$ref": "#/$defs/Quantity"
            },
            {
              "$ref": "#/$defs/Unbounded"
            },
            {
              "$ref": "#/$defs/Unknown"
            }
          ],
          "description": "This extent is how early the timer can fire."
        }
      },
      "required": [
        "duration"
      ]
    },
    "Transition": {
      "type": "object",
      "properties": {
        "machine": {
          "type": "string",
          "description": "This name identifies the machine that reported. Each program names its own machines."
        },
        "instance": {
          "type": "string",
          "description": "This name identifies one machine among others of its kind: a connection, a check."
        },
        "from": {
          "type": "string"
        },
        "on": {
          "type": "string"
        },
        "to": {
          "type": "string"
        },
        "at": {
          "type": "number",
          "description": "This time is when the transition occurred, in milliseconds. The replay does not read it."
        }
      },
      "required": [
        "instance",
        "from",
        "on",
        "to"
      ]
    },
    "TransitionDef": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "from": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "to": {
          "type": "string"
        },
        "on": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "guard": {
          "type": "string"
        },
        "timer": {
          "type": "string"
        },
        "emits": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "errno": {
          "type": "string"
        },
        "note": {
          "type": "string"
        },
        "source": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "from",
        "to",
        "on"
      ]
    },
    "Unbounded": {
      "type": "object",
      "properties": {
        "value": {
          "const": "infinite",
          "description": "This word tells that the extent has no limit."
        },
        "unit": {
          "type": "string",
          "description": "This text is the unit that a limit has."
        }
      },
      "required": [
        "value",
        "unit"
      ]
    },
    "Unknown": {
      "type": "object",
      "properties": {
        "unknown": {
          "type": "string",
          "description": "This text is the reason that nobody can give the value."
        },
        "unit": {
          "type": "string",
          "description": "This text is the unit of the value, when it is known."
        }
      },
      "required": [
        "unknown"
      ]
    },
    "Vantage": {
      "enum": [
        "canary",
        "driver",
        "injector",
        "kernel",
        "middlebox",
        "proxy",
        "self",
        "server",
        "wire"
      ]
    }
  },
  "procedures": [
    {
      "name": "acceptQueueHeld",
      "path": [
        "algebra",
        "acceptQueueHeld"
      ],
      "description": "This function gives the connections that a full accept queue holds: its limit plus one.",
      "params": [
        "backlog",
        "somaxconn"
      ],
      "input": {
        "type": "object",
        "properties": {
          "backlog": {
            "type": "number"
          },
          "somaxconn": {
            "type": "number"
          }
        },
        "required": [
          "backlog",
          "somaxconn"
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
      "name": "acceptQueueLimit",
      "path": [
        "algebra",
        "acceptQueueLimit"
      ],
      "description": "This function gives the limit of the accept queue: the backlog of listen(2), clamped to `somaxconn`.",
      "params": [
        "backlog",
        "somaxconn"
      ],
      "input": {
        "type": "object",
        "properties": {
          "backlog": {
            "type": "number"
          },
          "somaxconn": {
            "type": "number"
          }
        },
        "required": [
          "backlog",
          "somaxconn"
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
      "name": "algebraProblems",
      "path": [
        "algebra",
        "algebraProblems"
      ],
      "description": "This function gives what in a document the algebra cannot read: arithmetic that does not parse, or a model that it does not have.",
      "params": [
        "doc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          }
        },
        "required": [
          "doc"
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
      "name": "arr",
      "path": [
        "algebra",
        "arr"
      ],
      "description": "This function gives one value or many values as an array.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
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
      "name": "bfdDetector",
      "path": [
        "algebra",
        "bfdDetector"
      ],
      "description": "This function gives BFD as a detector: `multiplier` intervals with no packet are a failure.",
      "params": [
        "interval",
        "multiplier"
      ],
      "input": {
        "type": "object",
        "properties": {
          "interval": {
            "type": "number"
          },
          "multiplier": {
            "type": "number"
          }
        },
        "required": [
          "interval",
          "multiplier"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RouteDetector"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bgpHold",
      "path": [
        "algebra",
        "bgpHold"
      ],
      "description": "This function gives the hold timer of BGP as a detector. A KEEPALIVE comes each `keepalive`. A hold of 0 is no timer.",
      "params": [
        "keepalive",
        "hold"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keepalive": {
            "type": "number"
          },
          "hold": {
            "type": "number"
          }
        },
        "required": [
          "keepalive",
          "hold"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RouteDetector"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chainsAt",
      "path": [
        "algebra",
        "chainsAt"
      ],
      "description": "This function gives the base chains of a hook for the family of a packet, in the sequence of their priorities.",
      "params": [
        "chains",
        "hook",
        "packet"
      ],
      "input": {
        "type": "object",
        "properties": {
          "chains": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/NetfilterChain"
            }
          },
          "hook": {
            "$ref": "#/$defs/NetfilterHook"
          },
          "packet": {
            "$ref": "#/$defs/NetfilterPacket"
          }
        },
        "required": [
          "chains",
          "hook",
          "packet"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/NetfilterChain"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chooseRoute",
      "path": [
        "algebra",
        "chooseRoute"
      ],
      "description": "This function gives the route of a destination: the longest prefix that holds it, and then the smallest metric. No route gives `null`, and a connect then fails with `ENETUNREACH`.",
      "params": [
        "routes",
        "destination"
      ],
      "input": {
        "type": "object",
        "properties": {
          "routes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Route"
            }
          },
          "destination": {
            "type": "string"
          }
        },
        "required": [
          "routes",
          "destination"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/Route"
          }
        ]
      },
      "generics": [
        "R"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "conntrackFloor",
      "path": [
        "algebra",
        "conntrackFloor"
      ],
      "description": "This function gives the lowest count of one network namespace after one scan of the conntrack collector under pressure. Each entry of the table can go at that scan. The sources are Linux v7.0, `net/netfilter/nf_conntrack_core.c`.",
      "params": [
        "max",
        "hz",
        "expired"
      ],
      "input": {
        "type": "object",
        "properties": {
          "max": {
            "type": "number"
          },
          "hz": {
            "type": "number"
          },
          "expired": {
            "type": "number"
          }
        },
        "required": [
          "max",
          "hz"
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
      "name": "detection",
      "path": [
        "algebra",
        "detection"
      ],
      "description": "This function gives the detection: the minimum over the detectors that are live in the situation. The entry to the state arms a timer, and so does what the failure causes: data in flight without an acknowledgment gets a retransmission. An event that occurs cancels a timer.",
      "params": [
        "doc",
        "situation",
        "manifestation",
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "situation": {
            "$ref": "#/$defs/Situation"
          },
          "manifestation": {
            "$ref": "#/$defs/Manifestation"
          },
          "values": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "doc",
          "situation",
          "manifestation",
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Detection"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dqlCompleted",
      "path": [
        "algebra",
        "dqlCompleted"
      ],
      "description": "This function gives the state after a completion of `bytes` bytes at a tick (`dql_completed`). The limit grows when the queue was above its limit and the card then had no more work. It falls by the least slack when the card had work for longer than the hold time.",
      "params": [
        "state",
        "bytes",
        "settings",
        "tick"
      ],
      "input": {
        "type": "object",
        "properties": {
          "state": {
            "$ref": "#/$defs/DqlState"
          },
          "bytes": {
            "type": "number"
          },
          "settings": {
            "$ref": "#/$defs/DqlSettings"
          },
          "tick": {
            "type": "number"
          }
        },
        "required": [
          "state",
          "bytes",
          "settings",
          "tick"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DqlState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dqlFree",
      "path": [
        "algebra",
        "dqlFree"
      ],
      "description": "This function gives the bytes that the limit has free (`dql_avail`). Below 0, the queue is stopped.",
      "params": [
        "state"
      ],
      "input": {
        "type": "object",
        "properties": {
          "state": {
            "$ref": "#/$defs/DqlState"
          }
        },
        "required": [
          "state"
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
      "name": "dqlQueued",
      "path": [
        "algebra",
        "dqlQueued"
      ],
      "description": "This function gives the state after the driver takes a frame of `bytes` bytes (`dql_queued`).",
      "params": [
        "state",
        "bytes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "state": {
            "$ref": "#/$defs/DqlState"
          },
          "bytes": {
            "type": "number"
          }
        },
        "required": [
          "state",
          "bytes"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DqlState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dqlStart",
      "path": [
        "algebra",
        "dqlStart"
      ],
      "description": "This function gives the state at the start of the device (`dql_init` and `dql_reset`, lines 190-216).",
      "params": [
        "settings",
        "tick"
      ],
      "input": {
        "type": "object",
        "properties": {
          "settings": {
            "$ref": "#/$defs/DqlSettings"
          },
          "tick": {
            "type": "number"
          }
        },
        "required": [
          "settings"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DqlState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "errnoOf",
      "path": [
        "algebra",
        "errnoOf"
      ],
      "description": "This function gives the errno of a detection by a timer: the errno of the transition that its event takes from the state. A soft error of the manifestation replaces ETIMEDOUT, but only for the timers whose segments its ICMP quotes in the window.",
      "params": [
        "doc",
        "state",
        "detector",
        "manifestation"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "state": {
            "type": "string"
          },
          "detector": {
            "type": "object",
            "properties": {
              "timer": {
                "type": "string"
              },
              "fires": {
                "type": "string"
              }
            },
            "required": [
              "timer",
              "fires"
            ]
          },
          "manifestation": {
            "$ref": "#/$defs/Manifestation"
          }
        },
        "required": [
          "doc",
          "state",
          "detector",
          "manifestation"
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
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ethernetWireTime",
      "path": [
        "algebra",
        "ethernetWireTime"
      ],
      "description": "This function gives the time of one frame on an Ethernet link, in nanoseconds, rounded up. The wire adds 24 bytes to the qdisc length. A frame of 1,514 bytes at 1 Gbit/s takes 12,304 ns.",
      "params": [
        "length",
        "rate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "length": {
            "type": "number"
          },
          "rate": {
            "type": "number"
          }
        },
        "required": [
          "length",
          "rate"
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
      "name": "evaluate",
      "path": [
        "algebra",
        "evaluate"
      ],
      "description": "This function evaluates one duration of a timer of a machine, in the unit that its document gives it. The waits of a backoff timer read `fired`, which tells which wait.",
      "params": [
        "doc",
        "expr",
        "values",
        "fired"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "expr": {
            "$ref": "#/$defs/Expr"
          },
          "values": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "fired": {
            "type": "number"
          }
        },
        "required": [
          "doc",
          "expr",
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
          },
          {
            "$ref": "#/$defs/Unbounded"
          },
          {
            "$ref": "#/$defs/Unknown"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "exprKnobs",
      "path": [
        "algebra",
        "exprKnobs"
      ],
      "description": "This function gives the knobs that a duration reads, by the names of the machine for them.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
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
      "name": "failoverSpans",
      "path": [
        "algebra",
        "failoverSpans"
      ],
      "description": "This function gives the path of one direction of the traffic from the time 0 to `until`. The side that selects the path sees each change `delay` later. For a send, that side is the failover device of the guest. For a receive, it is the switch in the card or in the network. While that side does not know that the primary path is away, the traffic is lost.",
      "params": [
        "changes",
        "delay",
        "until"
      ],
      "input": {
        "type": "object",
        "properties": {
          "changes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathChange"
            }
          },
          "delay": {
            "type": "number"
          },
          "until": {
            "type": "number"
          }
        },
        "required": [
          "changes",
          "delay",
          "until"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PathSpan"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fifoDefaultLimit",
      "path": [
        "algebra",
        "fifoDefaultLimit"
      ],
      "description": "This function gives the limit of a pfifo or a bfifo with no limit of its own (`net/sched/sch_fifo.c`, lines 106-112). A pfifo holds `txqueuelen` packets. A bfifo holds `txqueuelen` times the MTU plus the link header, in bytes (`psched_mtu`, `include/net/pkt_sched.h`, lines 131-134). A pfifo drops a packet when it holds its limit. A bfifo drops a packet that puts its bytes above its limit (lines 19-36).",
      "params": [
        "kind",
        "txQueueLen",
        "mtu",
        "hardHeaderLen"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "enum": [
              "bfifo",
              "pfifo"
            ]
          },
          "txQueueLen": {
            "type": "number"
          },
          "mtu": {
            "type": "number"
          },
          "hardHeaderLen": {
            "type": "number"
          }
        },
        "required": [
          "kind",
          "txQueueLen",
          "mtu"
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
      "name": "firings",
      "path": [
        "algebra",
        "firings"
      ],
      "description": "This function gives the firings of a backoff timer on a timeline: the sum of its waits, exactly, from the wait `from`. It stops at the first wait that is not a known amount, or at a stop of the options, or after 4096 firings. Each time is the duration of the waits, without how early or late each can fire.",
      "params": [
        "doc",
        "timer",
        "values",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "timer": {
            "type": "string"
          },
          "values": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "options": {
            "$ref": "#/$defs/ScheduleOptions"
          }
        },
        "required": [
          "doc",
          "timer",
          "values",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Scheduled"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "flowOutage",
      "path": [
        "algebra",
        "flowOutage"
      ],
      "description": "This function gives the longest time without service of a flow with TCP that starts to retransmit at the failure. The retransmission timer doubles from `rto` to `cap`, thus the first retransmission after the move gets through. The low end is the first retransmission after `convergence.low`, and the high end is the first one after `convergence.high`.",
      "params": [
        "convergence",
        "rto",
        "cap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "convergence": {
            "$ref": "#/$defs/RouteInterval"
          },
          "rto": {
            "type": "number"
          },
          "cap": {
            "type": "number"
          }
        },
        "required": [
          "convergence",
          "rto"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RouteInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "flowTableSchedule",
      "path": [
        "algebra",
        "flowTableSchedule"
      ],
      "description": "This function gives the path of each packet. The packets are in the sequence of their times. A packet with no entry takes the slow path, and it asks for an entry when the table has room. A full table keeps its entries: it does not remove an entry that is in use for a new flow. A flow that got no entry asks again with its next packet.",
      "params": [
        "packets",
        "settings"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packets": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FlowPacket"
            }
          },
          "settings": {
            "$ref": "#/$defs/FlowTableSettings"
          }
        },
        "required": [
          "packets",
          "settings"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FlowTableSchedule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "frameErrorChance",
      "path": [
        "algebra",
        "frameErrorChance"
      ],
      "description": "This function gives the chance that the receiver drops a frame, from the bit error rate after the line code. One wrong bit in the frame or in its checksum makes the check fail. The errors are independent, thus a burst of errors gives a smaller chance.",
      "params": [
        "length",
        "bitErrorRate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "length": {
            "type": "number"
          },
          "bitErrorRate": {
            "type": "number"
          }
        },
        "required": [
          "length",
          "bitErrorRate"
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
      "name": "frameSymbols",
      "path": [
        "algebra",
        "frameSymbols"
      ],
      "description": "This function gives the symbols of one frame on each lane, with its checksum, its preamble and its gap. A frame of 60 bytes takes 168 symbols on each pair of 1000BASE-T.",
      "params": [
        "length",
        "line"
      ],
      "input": {
        "type": "object",
        "properties": {
          "length": {
            "type": "number"
          },
          "line": {
            "$ref": "#/$defs/LineCode"
          }
        },
        "required": [
          "length",
          "line"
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
      "name": "fromStates",
      "path": [
        "algebra",
        "fromStates"
      ],
      "description": "This function gives the states that a transition leaves. The state \"*\" is each state that is not final.",
      "params": [
        "m",
        "from"
      ],
      "input": {
        "type": "object",
        "properties": {
          "m": {
            "type": "object",
            "properties": {
              "states": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "object",
                  "properties": {
                    "initial": {
                      "type": "boolean"
                    },
                    "final": {
                      "type": "boolean"
                    },
                    "pseudo": {
                      "type": "boolean"
                    },
                    "note": {
                      "type": "string"
                    }
                  }
                },
                "description": "These are the states, each by its name."
              }
            },
            "required": [
              "states"
            ]
          },
          "from": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            ]
          }
        },
        "required": [
          "m",
          "from"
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
      "name": "gsoQdiscLength",
      "path": [
        "algebra",
        "gsoQdiscLength"
      ],
      "description": "This function gives the qdisc length of a GSO packet of `length` bytes in `segments` segments. Each segment after the first adds `headers` bytes: the link, network and transport headers of one segment (`net/core/dev.c`, lines 4119-4158).",
      "params": [
        "length",
        "segments",
        "headers"
      ],
      "input": {
        "type": "object",
        "properties": {
          "length": {
            "type": "number"
          },
          "segments": {
            "type": "number"
          },
          "headers": {
            "type": "number"
          }
        },
        "required": [
          "length",
          "segments",
          "headers"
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
      "name": "hostReceive",
      "path": [
        "algebra",
        "hostReceive"
      ],
      "description": "This function gives the steps of one receive, from the card to the program. The card writes the frame into a buffer that the driver gave it before. The core copies the data one time, from that buffer to the program.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "$ref": "#/$defs/HostPath"
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HostStep_ReceiveStepId"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hostSend",
      "path": [
        "algebra",
        "hostSend"
      ],
      "description": "This function gives the steps of one send, from the call of the program to the free of the buffers. The core copies the data one time, into the buffer of the socket. The card is the bus master: it reads the descriptor and the data.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "$ref": "#/$defs/HostPath"
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HostStep_SendStepId"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "machineProblems",
      "path": [
        "algebra",
        "machineProblems"
      ],
      "description": "This function gives the problems in the consistency of a document. Each state, event, timer and knob that it refers to must exist, and it must have an initial state. A reader refuses a machine with problems, and does not draw half of it.",
      "params": [
        "m"
      ],
      "input": {
        "type": "object",
        "properties": {
          "m": {
            "$ref": "#/$defs/Machine"
          }
        },
        "required": [
          "m"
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
      "name": "memcgHighDelay",
      "path": [
        "algebra",
        "memcgHighDelay"
      ],
      "description": "This function gives the delay of a debt of `debt` pages, in jiffies, before the cap and the skip. It is the delay of the largest overage of memory plus the delay of the largest overage of swap. The table in the comment of the source gives this delay (lines 2145-2171): 6 ms at 1% over a high of 100 MiB.",
      "params": [
        "memory",
        "debt",
        "hz",
        "swap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "memory": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MemcgLevel"
            }
          },
          "debt": {
            "type": "number"
          },
          "hz": {
            "type": "number"
          },
          "swap": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MemcgLevel"
            }
          }
        },
        "required": [
          "memory",
          "debt",
          "hz"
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
      "name": "memcgHighSleep",
      "path": [
        "algebra",
        "memcgHighSleep"
      ],
      "description": "This function gives the jiffies that a task sleeps when it pays a debt of `debt` pages. The sleep is the delay of `memcgHighDelay` with the cap of 2 s. A delay of 10 ms or less gives no sleep. `memory` is the cgroup of the task, then each ancestor below the root. `swap` gives the same for `memory.swap.high`.",
      "params": [
        "memory",
        "debt",
        "hz",
        "swap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "memory": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MemcgLevel"
            }
          },
          "debt": {
            "type": "number"
          },
          "hz": {
            "type": "number"
          },
          "swap": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MemcgLevel"
            }
          }
        },
        "required": [
          "memory",
          "debt",
          "hz"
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
      "name": "memcgSleepBounds",
      "path": [
        "algebra",
        "memcgSleepBounds"
      ],
      "description": "This function gives two usages above `high` for a debt of `debt` pages. The first is the lowest usage that gives a sleep. The second is the lowest usage whose sleep is the cap of 2 s. The sleep does not go down as the usage goes up, thus a search finds each bound. Take a high of 25,600 pages (100 MiB), HZ 1000 and a debt of 64. The sleep starts at 25,936 pages (1.3% over), and the cap starts at 30,126 (17.7% over).",
      "params": [
        "high",
        "debt",
        "hz"
      ],
      "input": {
        "type": "object",
        "properties": {
          "high": {
            "type": "number"
          },
          "debt": {
            "type": "number"
          },
          "hz": {
            "type": "number"
          }
        },
        "required": [
          "high",
          "debt",
          "hz"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MemcgSleepBounds"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "memcgThrottle",
      "path": [
        "algebra",
        "memcgThrottle"
      ],
      "description": "This function gives the throttle of a task that grows by `charges` charges of `batch` pages each. It starts from the usage of each level in `levels`: the cgroup of the task, then each ancestor below the root. Each charge adds `batch` pages to each level, and the task pays its debt of `batch` pages before the next charge. A task that touches one page at a time charges a batch of 64 at each 64th page.",
      "params": [
        "levels",
        "charges",
        "hz",
        "batch"
      ],
      "input": {
        "type": "object",
        "properties": {
          "levels": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MemcgLevel"
            }
          },
          "charges": {
            "type": "number"
          },
          "hz": {
            "type": "number"
          },
          "batch": {
            "type": "number"
          }
        },
        "required": [
          "levels",
          "charges",
          "hz"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MemcgThrottle"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "modelSource",
      "path": [
        "algebra",
        "modelSource"
      ],
      "description": "This function gives the source of the formula of a named model, for a reader of a result.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          }
        },
        "required": [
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
      "name": "negotiateLink",
      "path": [
        "algebra",
        "negotiateLink"
      ],
      "description": "This function gives the link of two ends on a twisted pair. IEEE Std 802.3, clause 28 and annex 28B, has the rules:",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/LinkEnd"
          },
          "b": {
            "$ref": "#/$defs/LinkEnd"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LinkResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "netemPacketTime",
      "path": [
        "algebra",
        "netemPacketTime"
      ],
      "description": "This function gives the time that netem gives a packet of `length` bytes at its rate, in nanoseconds (`packet_time_ns`, lines 357-370). It rounds down. A packet of 1,514 bytes at 10 Mbit/s (1,250,000 bytes per second) takes 1,211,200 ns.",
      "params": [
        "length",
        "rate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "length": {
            "type": "number"
          },
          "rate": {
            "$ref": "#/$defs/NetemRate"
          }
        },
        "required": [
          "length",
          "rate"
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
      "name": "netemSchedule",
      "path": [
        "algebra",
        "netemSchedule"
      ],
      "description": "This function gives the outcome of each packet in a netem queue with a rate. A packet that the queue takes leaves at `max(last, at + latency) + time`. `last` is the time to send of the packet before it, and `time` is the time of `netemPacketTime`. The queue holds each packet until it leaves, thus a delay of 100 ms at 1,000 packets per second fills a limit of 100.",
      "params": [
        "packets",
        "queue"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packets": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/EgressPacket"
            }
          },
          "queue": {
            "$ref": "#/$defs/NetemQueue"
          }
        },
        "required": [
          "packets",
          "queue"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/EgressOutcome"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "netfilterPath",
      "path": [
        "algebra",
        "netfilterPath"
      ],
      "description": "This function walks a packet through the hooks of a host. A packet from the wire meets `prerouting`. Then the route of its destination, which NAT can change, gives `input` or `forward`. A packet that leaves meets `postrouting`. A packet of a program has its route before `output`, and a new route when NAT changes its destination there.",
      "params": [
        "chains",
        "packet",
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "chains": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/NetfilterChain"
            }
          },
          "packet": {
            "$ref": "#/$defs/NetfilterPacket"
          },
          "host": {
            "$ref": "#/$defs/NetfilterHost"
          }
        },
        "required": [
          "chains",
          "packet",
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NetfilterPath"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "oomBadness",
      "path": [
        "algebra",
        "oomBadness"
      ],
      "description": "This function gives the points of a task for the OOM killer. The points are its resident pages, its swap entries and the pages of its page tables. To this sum, the kernel adds `oom_score_adj` times `totalPages / 1000`, in integer arithmetic. A task at −1000 gives undefined, because the OOM killer does not take it.",
      "params": [
        "task",
        "totalPages",
        "pageSize"
      ],
      "input": {
        "type": "object",
        "properties": {
          "task": {
            "$ref": "#/$defs/OomTask"
          },
          "totalPages": {
            "type": "number"
          },
          "pageSize": {
            "type": "number"
          }
        },
        "required": [
          "task",
          "totalPages"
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
      "name": "oomVictim",
      "path": [
        "algebra",
        "oomVictim"
      ],
      "description": "This function gives the index of the task that the OOM killer of a cgroup takes: the task with the most points. Of tasks with equal points, the last one in the order of the scan wins (`mm/oom_kill.c`, lines 342-351). A task replaces the choice unless its points are less. It gives undefined when the OOM killer can take no task.",
      "params": [
        "tasks",
        "totalPages",
        "pageSize"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tasks": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/OomTask"
            }
          },
          "totalPages": {
            "type": "number"
          },
          "pageSize": {
            "type": "number"
          }
        },
        "required": [
          "tasks",
          "totalPages"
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
      "name": "ospfDead",
      "path": [
        "algebra",
        "ospfDead"
      ],
      "description": "This function gives the dead interval of OSPF as a detector. A Hello comes each `hello`.",
      "params": [
        "hello",
        "dead"
      ],
      "input": {
        "type": "object",
        "properties": {
          "hello": {
            "type": "number"
          },
          "dead": {
            "type": "number"
          }
        },
        "required": [
          "hello",
          "dead"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RouteDetector"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "overValues",
      "path": [
        "algebra",
        "overValues"
      ],
      "description": "This function gives the values of a machine for the machine that it operates on. These are the knobs that it sets, evaluated over its own knobs, and the other knobs of the lower machine. The keepAlive of ioredis at 5000 ms is the keepidle of the kernel at 5 s. The procedure calls the function that it gives with the inputs name, and gives the result.",
      "params": [
        "upper",
        "upperValues",
        "lowerValues"
      ],
      "secondCall": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "upper": {
            "$ref": "#/$defs/Machine"
          },
          "upperValues": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "lowerValues": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "upper",
          "upperValues",
          "lowerValues",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
          },
          {
            "$ref": "#/$defs/Unbounded"
          },
          {
            "$ref": "#/$defs/Unknown"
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
      "name": "parseExpr",
      "path": [
        "algebra",
        "parseExpr"
      ],
      "description": "This function parses the arithmetic of a document, or it throws an error that tells where the text stops making sense.",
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
        "$ref": "#/$defs/Node"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pcieRate",
      "path": [
        "algebra",
        "pcieRate"
      ],
      "description": "This function gives the rate of a PCIe link in one direction, before the headers. Generation 3 with 8 lanes gives 7,876,923,076 bytes per second.",
      "params": [
        "link"
      ],
      "input": {
        "type": "object",
        "properties": {
          "link": {
            "$ref": "#/$defs/PcieLink"
          }
        },
        "required": [
          "link"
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
      "name": "pcieTime",
      "path": [
        "algebra",
        "pcieTime"
      ],
      "description": "This function gives the time that the packets of a DMA transfer take on the link. A read has also the round trip of its request, which is a cost of the machine.",
      "params": [
        "bytes",
        "link",
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bytes": {
            "type": "number"
          },
          "link": {
            "$ref": "#/$defs/PcieLink"
          },
          "kind": {
            "enum": [
              "read",
              "write"
            ]
          }
        },
        "required": [
          "bytes",
          "link",
          "kind"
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
      "name": "portSearchChain",
      "path": [
        "algebra",
        "portSearchChain"
      ],
      "description": "This function gives the exact chain of the search: the share of each count of connects to one destination, over `rounds` rounds. Each round closes its connections with a reset, and the next round starts where the last connect of the round before put the start. The first round starts at each even offset with the same chance.",
      "params": [
        "size",
        "rounds"
      ],
      "input": {
        "type": "object",
        "properties": {
          "size": {
            "type": "number"
          },
          "rounds": {
            "type": "number"
          }
        },
        "required": [
          "size"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "portSearchShares",
      "path": [
        "algebra",
        "portSearchShares"
      ],
      "description": "This function gives the law of the search: the share of each count of connects to one destination before `EADDRNOTAVAIL`, over `rounds` rounds. An even range, and a range of one port, give their size in each round: the two passes reach each port. An odd range gives its size or one less, from the exact chain, up to `PORT_SEARCH_CHAIN_LARGEST` ports.",
      "params": [
        "size",
        "rounds"
      ],
      "input": {
        "type": "object",
        "properties": {
          "size": {
            "type": "number"
          },
          "rounds": {
            "type": "number"
          }
        },
        "required": [
          "size"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "portSearchSpan",
      "path": [
        "algebra",
        "portSearchSpan"
      ],
      "description": "This function gives the size that the search reads: the size of the range, rounded down to an even number.",
      "params": [
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "size": {
            "type": "number"
          }
        },
        "required": [
          "size"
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
      "name": "probeTrain",
      "path": [
        "algebra",
        "probeTrain"
      ],
      "description": "This function gives the times of a train of probes, exactly, in seconds. The first probe is at `first`, and each next probe is one `interval` later, `count` probes in all. A first time without an end gives no probe. An interval without an end gives only the first probe. Keepalive at its defaults sends its probes at 7200 s, 7275 s, and so on to 7800 s.",
      "params": [
        "first",
        "interval",
        "count"
      ],
      "input": {
        "type": "object",
        "properties": {
          "first": {
            "$ref": "#/$defs/Extent"
          },
          "interval": {
            "$ref": "#/$defs/Extent"
          },
          "count": {
            "type": "number"
          }
        },
        "required": [
          "first",
          "interval",
          "count"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Quantity"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "propagationTime",
      "path": [
        "algebra",
        "propagationTime"
      ],
      "description": "This function gives the time of a signal on a cable, in nanoseconds, rounded up. The velocity is a share of the speed of light, from the data sheet of the cable. A share of 0.68 on 100 m gives 491 ns.",
      "params": [
        "metres",
        "velocity"
      ],
      "input": {
        "type": "object",
        "properties": {
          "metres": {
            "type": "number"
          },
          "velocity": {
            "type": "number"
          }
        },
        "required": [
          "metres",
          "velocity"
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
      "name": "pschedFactor",
      "path": [
        "algebra",
        "pschedFactor"
      ],
      "description": "This function gives the factor of a rate in bytes per second (`psched_ratecfg_precompute__`). The kernel doubles a factor of 10^9 until the quotient by the rate fills 32 bits. At 125,000 bytes per second, `mult` is 4,194,304,000 and `shift` is 19.",
      "params": [
        "rate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rate": {
            "type": "number"
          }
        },
        "required": [
          "rate"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PschedFactor"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pschedLengthTime",
      "path": [
        "algebra",
        "pschedLengthTime"
      ],
      "description": "This function gives the time of `length` bytes at a rate of the packet scheduler, in nanoseconds (`psched_l2t_ns`). The kernel multiplies by its factor and does not divide. Thus a time can be 1 ns short: 1,500 bytes at 3,000,000 bytes per second give 499,999 ns, not 500,000.",
      "params": [
        "length",
        "rate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "length": {
            "type": "number"
          },
          "rate": {
            "$ref": "#/$defs/PschedRate"
          }
        },
        "required": [
          "length",
          "rate"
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
      "name": "readsFired",
      "path": [
        "algebra",
        "readsFired"
      ],
      "description": "This function tells if a duration reads the number of times that its timer fired, as the waits of a backoff do.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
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
      "name": "realizationKnobs",
      "path": [
        "algebra",
        "realizationKnobs"
      ],
      "description": "This function gives the knobs that a realization reads, by the names of the machine for them.",
      "params": [
        "doc",
        "mechanism"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "mechanism": {
            "type": "string"
          }
        },
        "required": [
          "doc",
          "mechanism"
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
      "name": "realizationOf",
      "path": [
        "algebra",
        "realizationOf"
      ],
      "description": "This function gives how long a mechanism takes where a machine operates, from the realization of its document. The realization is one of its timers, whole, or its own duration, lateness and early bound over the knobs of the machine. It gives undefined when the document does not realize the mechanism.",
      "params": [
        "doc",
        "mechanism",
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "mechanism": {
            "type": "string"
          },
          "values": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "doc",
          "mechanism",
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/TimerBounds"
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
      "name": "receiveSchedule",
      "path": [
        "algebra",
        "receiveSchedule"
      ],
      "description": "This function gives the time that the kernel is done with each frame, or its drop. NAPI turns the interrupts off, and it polls until the ring is empty. Thus a fast train of frames gives few interrupts. A frame that arrives at a full ring is lost: the card counts it as `rx_missed`. One core polls the ring, with no other work.",
      "params": [
        "arrivals",
        "ring"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arrivals": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "ring": {
            "$ref": "#/$defs/ReceiveRing"
          }
        },
        "required": [
          "arrivals",
          "ring"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReceiveSchedule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "recovery",
      "path": [
        "algebra",
        "recovery"
      ],
      "description": "This function gives the recovery from a stall. A backoff timer continues to fire through a stall, and what each firing sends gets through only after the stall ends. Thus the connection moves again at the first firing at the end or after it. That firing can be most of a wait after the end. A stall that stops immediately after one firing costs almost all of the next, longer wait.",
      "params": [
        "doc",
        "timer",
        "values",
        "stall"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "timer": {
            "type": "string"
          },
          "values": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "stall": {
            "$ref": "#/$defs/Extent"
          }
        },
        "required": [
          "doc",
          "timer",
          "values",
          "stall"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Recovery"
          },
          {
            "$ref": "#/$defs/Unknown"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "replay",
      "path": [
        "algebra",
        "replay"
      ],
      "description": "This function replays a trace against a machine document, and it gives each disagreement: - Each instance starts in the state that its first transition leaves. - Each transition must leave the state where the replay of its instance is, and that state must be in the document. - The document must have a transition from that state, on that event, to that state. The state \"*\" is each state that is not final.",
      "params": [
        "doc",
        "transitions",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Replayable"
          },
          "transitions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Transition"
            }
          },
          "options": {
            "$ref": "#/$defs/ReplayOptions"
          }
        },
        "required": [
          "doc",
          "transitions"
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
      "name": "ringSchedule",
      "path": [
        "algebra",
        "ringSchedule"
      ],
      "description": "This function gives the outcome of each packet in a pfifo in front of the ring of a network card, and each completion. A packet leaves the pfifo when the ring has room and the byte queue limits have room. Each packet that arrives at the time of a completion comes after it.",
      "params": [
        "packets",
        "queue"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packets": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/EgressPacket"
            }
          },
          "queue": {
            "$ref": "#/$defs/NicQueue"
          }
        },
        "required": [
          "packets",
          "queue"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RingSchedule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "routeConvergence",
      "path": [
        "algebra",
        "routeConvergence"
      ],
      "description": "This function gives the convergence after a failure. The first detector that fires wins, thus the interval of the detection has the smallest `low` and the smallest `high` of the detectors. It gives null when nothing finds the failure: a silence with no detector is a black hole that no route leaves.",
      "params": [
        "failure",
        "detectors",
        "terms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "failure": {
            "$ref": "#/$defs/RouteFailure"
          },
          "detectors": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RouteDetector"
            }
          },
          "terms": {
            "$ref": "#/$defs/RouteTerms"
          }
        },
        "required": [
          "failure",
          "detectors"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/RouteConvergence"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "silenceDetection",
      "path": [
        "algebra",
        "silenceDetection"
      ],
      "description": "This function gives the interval in which one detector finds a silence, or null when its length is 0: the detector is off.",
      "params": [
        "detector"
      ],
      "input": {
        "type": "object",
        "properties": {
          "detector": {
            "$ref": "#/$defs/RouteDetector"
          }
        },
        "required": [
          "detector"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/RouteInterval"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stackedDetection",
      "path": [
        "algebra",
        "stackedDetection"
      ],
      "description": "This function gives the detection through the machine that a machine operates on. The detectors of the lower machine are live in the state below the state of this machine. They use the knobs that this machine sets.",
      "params": [
        "upper",
        "lower",
        "situation",
        "manifestation",
        "upperValues",
        "lowerValues"
      ],
      "input": {
        "type": "object",
        "properties": {
          "upper": {
            "$ref": "#/$defs/Machine"
          },
          "lower": {
            "$ref": "#/$defs/Machine"
          },
          "situation": {
            "$ref": "#/$defs/Situation"
          },
          "manifestation": {
            "$ref": "#/$defs/Manifestation"
          },
          "upperValues": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "lowerValues": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "upper",
          "lower",
          "situation",
          "manifestation",
          "upperValues",
          "lowerValues"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Detection"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "storedChanges",
      "path": [
        "algebra",
        "storedChanges"
      ],
      "description": "This function gives the changes that conntrack keeps after the first packet of a connection, for each later packet in the same direction.",
      "params": [
        "first",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "first": {
            "$ref": "#/$defs/NetfilterPacket"
          },
          "path": {
            "$ref": "#/$defs/NetfilterPath"
          }
        },
        "required": [
          "first",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NetfilterStoredChanges"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "synGiveUpSends",
      "path": [
        "algebra",
        "synGiveUpSends"
      ],
      "description": "This function gives the SYNs that a connect sends before it gives up: the first SYN and each retransmission (`synGiveUpWaits`). A connect whose SYN does not leave adds each of them to the field `drop` of conntrack, and each retransmission to `TCPRetransFail`.",
      "params": [
        "retries",
        "linear"
      ],
      "input": {
        "type": "object",
        "properties": {
          "retries": {
            "type": "number"
          },
          "linear": {
            "type": "number"
          }
        },
        "required": [
          "retries",
          "linear"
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
      "name": "tbfBuckets",
      "path": [
        "algebra",
        "tbfBuckets"
      ],
      "description": "This function gives the depths of the buckets of a tbf qdisc and its largest packet.",
      "params": [
        "queue"
      ],
      "input": {
        "type": "object",
        "properties": {
          "queue": {
            "$ref": "#/$defs/TbfQueue"
          }
        },
        "required": [
          "queue"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TbfBuckets"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tbfSchedule",
      "path": [
        "algebra",
        "tbfSchedule"
      ],
      "description": "This function gives the outcome of each packet in a tbf qdisc. The buckets are full at the first arrival. A packet leaves at the first time after its arrival and after the packet before it, when the tokens of each bucket cover its time. After it leaves, each bucket loses its time. A bucket gains one token for each nanosecond, up to its depth.",
      "params": [
        "packets",
        "queue"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packets": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/EgressPacket"
            }
          },
          "queue": {
            "$ref": "#/$defs/TbfQueue"
          }
        },
        "required": [
          "packets",
          "queue"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/EgressOutcome"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "timerBand",
      "path": [
        "algebra",
        "timerBand"
      ],
      "description": "This function gives the band of a timer from its bounds, exactly, in `unit`. The band goes from its duration less its early bound to its duration plus its lateness. A bound that the document does not give is zero. A duration without an end gives a band without an end. A keepalive of 11 s, 4 ms early and 352 ms late, gives 10.996 s to 11.352 s.",
      "params": [
        "bounds",
        "unit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bounds": {
            "$ref": "#/$defs/TimerBounds"
          },
          "unit": {
            "type": "string"
          }
        },
        "required": [
          "bounds"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Band"
          },
          {
            "$ref": "#/$defs/Unknown"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "timerOf",
      "path": [
        "algebra",
        "timerOf"
      ],
      "description": "This function gives the bounds of a timer of a machine: how long it operates, how late it can fire, how early. For a backoff timer, it gives one of its waits: the wait after `fired` firings.",
      "params": [
        "doc",
        "timer",
        "values",
        "fired"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "timer": {
            "type": "string"
          },
          "values": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "fired": {
            "type": "number"
          }
        },
        "required": [
          "doc",
          "timer",
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TimerBounds"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "timerUnder",
      "path": [
        "algebra",
        "timerUnder"
      ],
      "description": "This function gives the bounds of a timer of a machine under a failure: its own bounds, with each duration that the manifestation replaces.",
      "params": [
        "doc",
        "timer",
        "values",
        "manifestation",
        "fired"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "timer": {
            "type": "string"
          },
          "values": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function KnobValues. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  },
                  {
                    "$ref": "#/$defs/Unknown"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "manifestation": {
            "$ref": "#/$defs/Manifestation"
          },
          "fired": {
            "type": "number"
          }
        },
        "required": [
          "doc",
          "timer",
          "values",
          "manifestation"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TimerBounds"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "transitionOn",
      "path": [
        "algebra",
        "transitionOn"
      ],
      "description": "This function gives the transition that a machine takes from a state on an event, by its document.",
      "params": [
        "doc",
        "state",
        "event"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Machine"
          },
          "state": {
            "type": "string"
          },
          "event": {
            "type": "string"
          }
        },
        "required": [
          "doc",
          "state",
          "event"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/TransitionDef"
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
      "name": "udpFrameLength",
      "path": [
        "algebra",
        "udpFrameLength"
      ],
      "description": "This function gives the qdisc length of one UDP datagram of `payload` bytes on an Ethernet device or a veth. It adds the Ethernet header of 14 bytes, the IP header and the UDP header of 8 bytes. The IP header is 20 bytes for IPv4 and 40 bytes for IPv6, with no options.",
      "params": [
        "payload",
        "family"
      ],
      "input": {
        "type": "object",
        "properties": {
          "payload": {
            "type": "number"
          },
          "family": {
            "enum": [
              4,
              6
            ]
          }
        },
        "required": [
          "payload"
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
      "name": "walkHook",
      "path": [
        "algebra",
        "walkHook"
      ],
      "description": "This function walks a packet through the base chains of one hook. `own` is the address that `masquerade` and `redirect` write. `stored` is the change that conntrack holds for a later packet of the connection. A jump to an absent chain, or a circle of jumps, throws an `Error`: the kernel refuses such rules.",
      "params": [
        "chains",
        "hook",
        "packet",
        "own",
        "stored"
      ],
      "input": {
        "type": "object",
        "properties": {
          "chains": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/NetfilterChain"
            }
          },
          "hook": {
            "$ref": "#/$defs/NetfilterHook"
          },
          "packet": {
            "$ref": "#/$defs/NetfilterPacket"
          },
          "own": {
            "type": "string"
          },
          "stored": {
            "type": "object",
            "properties": {
              "source": {
                "type": "string"
              },
              "destination": {
                "type": "string"
              },
              "sourcePort": {
                "type": "number"
              },
              "destinationPort": {
                "type": "number"
              }
            }
          }
        },
        "required": [
          "chains",
          "hook",
          "packet",
          "own"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NetfilterWalk"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "recordTrace",
      "reason": "output-not-json",
      "detail": "an object with the method event"
    },
    {
      "name": "runMachine",
      "reason": "input-not-json",
      "detail": "options.clock: an object with the method now"
    },
    {
      "name": "watchFields",
      "reason": "function-parameter",
      "detail": "changed: (value: string) => void"
    }
  ],
  "others": {
    "classes": [],
    "values": 8,
    "types": 92
  }
};
