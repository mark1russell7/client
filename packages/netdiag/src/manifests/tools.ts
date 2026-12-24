// The manifest of @mark1russell7/netdiag 0.13.7, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/netdiag",
  "version": "0.13.7",
  "entry": "./tools",
  "namespace": [
    "netdiag",
    "tools"
  ],
  "$defs": {
    "Availability": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "available": {
              "const": false
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "available",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "available": {
              "const": true
            },
            "version": {
              "type": "string"
            }
          },
          "required": [
            "available"
          ]
        }
      ]
    },
    "CaptureInput": {
      "type": "object",
      "properties": {
        "device": {
          "type": "string",
          "description": "The network interface, for example `eth0`. On Windows, a name or a number from the list of `tshark -D`."
        },
        "address": {
          "type": "string",
          "description": "The IP address at one end of the flow."
        },
        "port": {
          "type": "number",
          "description": "The port of the flow. A capture with no port takes each port."
        },
        "protocol": {
          "enum": [
            "icmp",
            "tcp",
            "udp"
          ],
          "description": "The protocol of the flow. A capture with no protocol takes each protocol."
        },
        "seconds": {
          "type": "number",
          "description": "The longest time of the capture, in seconds. The default is `DEFAULT_CAPTURE_SECONDS`."
        },
        "packets": {
          "type": "number",
          "description": "The largest number of packets. The default is `DEFAULT_CAPTURE_PACKETS`."
        }
      },
      "required": [
        "device",
        "address"
      ]
    },
    "CapturedPacket": {
      "type": "object",
      "properties": {
        "atMs": {
          "type": "number",
          "description": "The time of the packet, in milliseconds from the first packet of the capture."
        },
        "src": {
          "type": "string",
          "description": "The source IP address."
        },
        "dst": {
          "type": "string",
          "description": "The destination IP address."
        },
        "protocol": {
          "enum": [
            "other",
            "tcp",
            "udp"
          ]
        },
        "srcPort": {
          "type": "number"
        },
        "dstPort": {
          "type": "number"
        },
        "seq": {
          "type": "number",
          "description": "The relative TCP sequence number."
        },
        "ack": {
          "type": "number",
          "description": "The relative TCP acknowledgment number."
        },
        "payload": {
          "type": "number",
          "description": "The bytes of the TCP payload."
        },
        "flags": {
          "type": "number",
          "description": "The TCP flags as a number, for example 18 for SYN and ACK."
        },
        "retransmission": {
          "type": "boolean",
          "description": "This field is true when `tshark` marks the TCP segment as a retransmission. The rule of Karn ignores such a segment."
        },
        "ackRttMs": {
          "type": "number",
          "description": "On an ACK: the time from the segment that it acknowledges to the ACK, in milliseconds."
        },
        "bytes": {
          "type": "number",
          "description": "The length of the frame, in bytes."
        }
      },
      "required": [
        "atMs",
        "src",
        "dst",
        "protocol",
        "bytes"
      ]
    },
    "IcmpEcho": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The IP address of the target."
        },
        "outcome": {
          "enum": [
            "error",
            "none",
            "reply",
            "unreachable"
          ],
          "description": "The outcome: `reply`, `none`, `unreachable` or `error`."
        },
        "sent": {
          "type": "number",
          "description": "The number of echo requests that the tool sent."
        },
        "received": {
          "type": "number",
          "description": "The number of echo replies. A message of an unreachable address is not a reply."
        },
        "rttMs": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The round-trip time of each reply, in milliseconds."
        },
        "ttl": {
          "type": "number",
          "description": "The TTL (IPv4) or the hop limit (IPv6) of the first reply."
        },
        "from": {
          "type": "string",
          "description": "The router that told that the address is unreachable."
        },
        "detail": {
          "type": "string",
          "description": "The text of the tool for the outcomes `unreachable` and `error`."
        }
      },
      "required": [
        "address",
        "outcome",
        "sent",
        "received",
        "rttMs"
      ]
    },
    "Iperf3Input": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "port": {
          "type": "number",
          "description": "The port of the server. The default is `DEFAULT_IPERF3_PORT`."
        },
        "seconds": {
          "type": "number",
          "description": "The time of the test, in seconds. The default is `DEFAULT_IPERF3_SECONDS`."
        },
        "protocol": {
          "enum": [
            "tcp",
            "udp"
          ],
          "description": "The protocol of the test. The default is `tcp`."
        },
        "reverse": {
          "type": "boolean",
          "description": "With `true`, the server sends and this computer receives (the option `-R`). The default is `false`."
        },
        "streams": {
          "type": "number",
          "description": "The number of parallel streams (the option `-P`). The default is 1."
        },
        "bitsPerSecond": {
          "type": "number",
          "description": "The target rate of the sender, in bits per second (the option `-b`). For UDP, the default is `DEFAULT_UDP_BITS_PER_SECOND`. For TCP, the default has no limit."
        }
      },
      "required": [
        "address"
      ]
    },
    "MtrInput": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "cycles": {
          "type": "number",
          "description": "The number of cycles. The default is `DEFAULT_MTR_CYCLES`."
        },
        "maxHops": {
          "type": "number",
          "description": "The largest TTL. The default is `DEFAULT_TRACE_HOPS`."
        }
      },
      "required": [
        "address"
      ]
    },
    "MtuInput": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "ceiling": {
          "type": "number",
          "description": "The largest size of the search, in bytes. The default is `ETHERNET_MTU`."
        },
        "count": {
          "type": "number",
          "description": "The number of echo requests of each size. One reply makes a size pass. The default is `DEFAULT_MTU_COUNT`."
        },
        "waitMs": {
          "type": "number",
          "description": "The time to wait for each reply, in milliseconds. The default is `DEFAULT_MTU_WAIT_MS`."
        }
      },
      "required": [
        "address"
      ]
    },
    "MtuTry": {
      "type": "object",
      "properties": {
        "size": {
          "type": "number",
          "description": "The size of the IP packet in bytes, with the IP header and the ICMP header."
        },
        "result": {
          "enum": [
            "error",
            "none",
            "reply",
            "too-big"
          ],
          "description": "The result: `reply`, `too-big`, `none` or `error`."
        },
        "mtu": {
          "type": "number",
          "description": "The MTU that the message of the result `too-big` tells, in bytes. Some messages do not tell it."
        },
        "from": {
          "type": "string",
          "description": "The router that sent the message of the result `too-big`. A message of this computer has no router."
        },
        "detail": {
          "type": "string",
          "description": "The text of the tool for the results `too-big`, `none` and `error`."
        }
      },
      "required": [
        "size",
        "result"
      ]
    },
    "PathCapture": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The IP address of the capture filter."
        },
        "port": {
          "type": "number",
          "description": "The port of the capture filter. A capture with no port takes each port."
        },
        "protocol": {
          "enum": [
            "icmp",
            "tcp",
            "udp"
          ],
          "description": "The protocol of the capture filter. A capture with no protocol takes each protocol."
        },
        "device": {
          "type": "string",
          "description": "The network interface of the capture, for example `eth0`."
        },
        "filter": {
          "type": "string",
          "description": "The capture filter that `tshark` received."
        },
        "outcome": {
          "enum": [
            "captured",
            "error",
            "none"
          ],
          "description": "The outcome: `captured`, `none` or `error`."
        },
        "epoch": {
          "type": "string",
          "description": "The time of the first packet, as the text of `frame.time_epoch`: seconds since 1970 and a fraction."
        },
        "packets": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CapturedPacket"
          },
          "description": "The packets in the order of the capture."
        },
        "dropped": {
          "type": "number",
          "description": "The number of packets that the capture dropped, when `tshark` tells it."
        },
        "detail": {
          "type": "string",
          "description": "The text of the tool for the outcome `error`."
        }
      },
      "required": [
        "address",
        "device",
        "filter",
        "outcome",
        "packets"
      ]
    },
    "PathReport": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The IP address of the target."
        },
        "outcome": {
          "enum": [
            "error",
            "reached",
            "stopped",
            "unreachable"
          ],
          "description": "The outcome. A report of `mtr` has no messages of an unreachable address, so it does not have the outcome `unreachable`."
        },
        "cycles": {
          "type": "number",
          "description": "The number of cycles of probes."
        },
        "hops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReportHop"
          },
          "description": "The hops in the order of their TTL."
        },
        "detail": {
          "type": "string",
          "description": "The text of the tool for the outcome `error`."
        }
      },
      "required": [
        "address",
        "outcome",
        "cycles",
        "hops"
      ]
    },
    "PathThroughput": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The IP address of the server."
        },
        "port": {
          "type": "number",
          "description": "The port of the server."
        },
        "protocol": {
          "enum": [
            "tcp",
            "udp"
          ],
          "description": "The transport protocol of the test."
        },
        "reverse": {
          "type": "boolean",
          "description": "This field is true when the server sends and this computer receives (the option `-R`)."
        },
        "streams": {
          "type": "number",
          "description": "The number of parallel streams."
        },
        "seconds": {
          "type": "number",
          "description": "The planned time of the test, in seconds."
        },
        "outcome": {
          "enum": [
            "busy",
            "error",
            "measured",
            "refused"
          ],
          "description": "The outcome: `measured`, `refused`, `busy` or `error`."
        },
        "sentBitsPerSecond": {
          "type": "number",
          "description": "The rate of the sender over the test, in bits per second. With `reverse`, the server is the sender."
        },
        "receivedBitsPerSecond": {
          "type": "number",
          "description": "The rate of the receiver over the test, in bits per second. A UDP report before iperf3 3.10 does not have it."
        },
        "sentBytes": {
          "type": "number",
          "description": "The bytes that the sender sent."
        },
        "receivedBytes": {
          "type": "number",
          "description": "The bytes that the receiver got."
        },
        "retransmits": {
          "type": "number",
          "description": "The TCP retransmits of the sender. Only a sender that reads them from its operating system has them."
        },
        "jitterMs": {
          "type": "number",
          "description": "The mean UDP jitter of the streams, in milliseconds."
        },
        "lostDatagrams": {
          "type": "number",
          "description": "The lost UDP datagrams."
        },
        "datagrams": {
          "type": "number",
          "description": "The UDP datagrams of the test."
        },
        "intervals": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ThroughputInterval"
          },
          "description": "The intervals of the test, in their order."
        },
        "detail": {
          "type": "string",
          "description": "The text of the tool for each outcome other than `measured`."
        }
      },
      "required": [
        "address",
        "port",
        "protocol",
        "reverse",
        "streams",
        "seconds",
        "outcome",
        "intervals"
      ]
    },
    "PathTrace": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The IP address of the target."
        },
        "outcome": {
          "enum": [
            "error",
            "reached",
            "stopped",
            "unreachable"
          ],
          "description": "The outcome: `reached`, `stopped`, `unreachable` or `error`."
        },
        "maxHops": {
          "type": "number",
          "description": "The largest TTL of the probes."
        },
        "hops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TraceHop"
          },
          "description": "The hops in the order of their TTL. An `error` keeps the hops before the failure."
        },
        "detail": {
          "type": "string",
          "description": "The text of the tool for the outcomes `unreachable` and `error`."
        }
      },
      "required": [
        "address",
        "outcome",
        "maxHops",
        "hops"
      ]
    },
    "PingInput": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "count": {
          "type": "number",
          "description": "The number of echo requests. The default is `DEFAULT_PING_COUNT`."
        },
        "waitMs": {
          "type": "number",
          "description": "The time to wait for each reply, in milliseconds. The default is `DEFAULT_PING_WAIT_MS`."
        }
      },
      "required": [
        "address"
      ]
    },
    "ReportHop": {
      "type": "object",
      "properties": {
        "ttl": {
          "type": "number",
          "description": "The TTL (IPv4) or the hop limit (IPv6) of the probes, from 1."
        },
        "address": {
          "type": "string",
          "description": "The address that answered. A hop with no answer has no address."
        },
        "sent": {
          "type": "number",
          "description": "The number of probes that the tool sent with this TTL."
        },
        "received": {
          "type": "number",
          "description": "The number of answers. The adapter calculates it from the loss and the number of probes of the report."
        },
        "bestMs": {
          "type": "number",
          "description": "The best round-trip time, in milliseconds. Only a hop with answers has the times."
        },
        "meanMs": {
          "type": "number",
          "description": "The mean round-trip time, in milliseconds."
        },
        "worstMs": {
          "type": "number",
          "description": "The worst round-trip time, in milliseconds."
        }
      },
      "required": [
        "ttl",
        "sent",
        "received"
      ]
    },
    "ThroughputInterval": {
      "type": "object",
      "properties": {
        "startMs": {
          "type": "number",
          "description": "The start of the interval, in milliseconds from the start of the test."
        },
        "endMs": {
          "type": "number",
          "description": "The end of the interval, in milliseconds from the start of the test."
        },
        "bytes": {
          "type": "number",
          "description": "The bytes of the interval."
        },
        "bitsPerSecond": {
          "type": "number",
          "description": "The rate of the interval, in bits per second."
        },
        "retransmits": {
          "type": "number",
          "description": "The TCP retransmits of the interval. Only a sender that reads them from its operating system has them."
        },
        "datagrams": {
          "type": "number",
          "description": "The UDP datagrams of the interval."
        },
        "lostDatagrams": {
          "type": "number",
          "description": "The lost UDP datagrams of the interval. Only a receiver has them."
        },
        "jitterMs": {
          "type": "number",
          "description": "The UDP jitter of the interval, in milliseconds. Only a receiver has it."
        }
      },
      "required": [
        "startMs",
        "endMs",
        "bytes",
        "bitsPerSecond"
      ]
    },
    "ToolCommand": {
      "type": "object",
      "properties": {
        "command": {
          "type": "string",
          "description": "The program."
        },
        "args": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The arguments of the program."
        },
        "timeoutMs": {
          "type": "number",
          "description": "The time limit, in milliseconds."
        },
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The environment variables to add."
        }
      },
      "required": [
        "command",
        "args",
        "timeoutMs"
      ]
    },
    "ToolLicense": {
      "type": "object",
      "properties": {
        "tool": {
          "type": "string",
          "description": "The name of the program, for example `ping`."
        },
        "license": {
          "type": "string"
        },
        "use": {
          "$ref": "#/$defs/ToolUse"
        },
        "probes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the probes that start the tool. A tool with the use `not-bundled` has no probe."
        }
      },
      "required": [
        "tool",
        "license",
        "use",
        "probes"
      ]
    },
    "ToolOutput": {
      "type": "object",
      "properties": {
        "exitCode": {
          "type": "number",
          "description": "The exit code of the program."
        },
        "stdout": {
          "type": "string"
        },
        "stderr": {
          "type": "string"
        },
        "timedOut": {
          "type": "boolean",
          "description": "This field is true when the time limit stopped the program."
        },
        "error": {
          "type": "string",
          "description": "The error that kept the program from its start, for example `spawn ping ENOENT`."
        }
      },
      "required": [
        "exitCode",
        "stdout",
        "stderr"
      ]
    },
    "ToolRaw": {
      "type": "object",
      "properties": {
        "platform": {
          "type": "string"
        },
        "command": {
          "type": "string"
        },
        "args": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "start": {
          "type": "number"
        },
        "end": {
          "type": "number"
        },
        "exitCode": {
          "type": "number",
          "description": "The exit code of the program."
        },
        "stdout": {
          "type": "string"
        },
        "stderr": {
          "type": "string"
        },
        "timedOut": {
          "type": "boolean",
          "description": "This field is true when the time limit stopped the program."
        },
        "error": {
          "type": "string",
          "description": "The error that kept the program from its start, for example `spawn ping ENOENT`."
        }
      },
      "required": [
        "platform",
        "command",
        "args",
        "start",
        "end",
        "exitCode",
        "stdout",
        "stderr"
      ]
    },
    "ToolUse": {
      "enum": [
        "adapter",
        "not-bundled"
      ]
    },
    "TraceHop": {
      "type": "object",
      "properties": {
        "ttl": {
          "type": "number",
          "description": "The TTL (IPv4) or the hop limit (IPv6) of the probes, from 1."
        },
        "addresses": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The addresses that answered, in the order of their first answer."
        },
        "sent": {
          "type": "number",
          "description": "The number of probes that the tool sent with this TTL."
        },
        "received": {
          "type": "number",
          "description": "The number of answers."
        },
        "rttMs": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The round-trip time of each answer that has a time, in milliseconds."
        },
        "unreachable": {
          "type": "string",
          "description": "The message of an unreachable address at this hop, for example `host unreachable (!H)`."
        }
      },
      "required": [
        "ttl",
        "addresses",
        "sent",
        "received",
        "rttMs"
      ]
    },
    "TraceInput": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "maxHops": {
          "type": "number",
          "description": "The largest TTL. The default is `DEFAULT_TRACE_HOPS`."
        },
        "waitMs": {
          "type": "number",
          "description": "The time to wait for each answer, in milliseconds. On Linux and macOS, the tool rounds it up to full seconds."
        }
      },
      "required": [
        "address"
      ]
    },
    "WifiChannel": {
      "type": "object",
      "properties": {
        "channel": {
          "type": "number"
        },
        "band": {
          "enum": [
            "2.4",
            "5",
            "6"
          ]
        }
      },
      "required": [
        "channel",
        "band"
      ]
    },
    "WifiInput": {
      "type": "object",
      "properties": {
        "interface": {
          "type": "string",
          "description": "The name of one interface. The default reads each Wi-Fi interface."
        }
      }
    },
    "WifiLink": {
      "type": "object",
      "properties": {
        "interface": {
          "type": "string",
          "description": "The name of the interface, for example `wlan0`, `en0` or `Wi-Fi`. `os.networkInterfaces()` uses the same name."
        },
        "state": {
          "enum": [
            "connected",
            "disconnected",
            "off"
          ]
        },
        "ssid": {
          "type": "string",
          "description": "The name of the network. macOS and Windows hide it without the location permission."
        },
        "bssid": {
          "type": "string",
          "description": "The MAC address of the access point, in lower case. A change of it on one network is a roam."
        },
        "signalDbm": {
          "type": "number",
          "description": "The level of the signal, in dBm."
        },
        "quality": {
          "type": "number",
          "description": "The signal quality of Windows, from 0 to 100. An older Windows gives it and no level in dBm."
        },
        "noiseDbm": {
          "type": "number",
          "description": "The level of the noise, in dBm."
        },
        "channel": {
          "type": "number"
        },
        "band": {
          "enum": [
            "2.4",
            "5",
            "6"
          ]
        },
        "widthMhz": {
          "type": "number",
          "description": "The width of the channel, in MHz."
        },
        "txMbps": {
          "type": "number",
          "description": "The rate of the last frames that this computer sent, in Mbit/s."
        },
        "rxMbps": {
          "type": "number",
          "description": "The rate of the last frames that this computer received, in Mbit/s."
        },
        "standard": {
          "type": "string",
          "description": "The standard of the link, for example `802.11ax`."
        }
      },
      "required": [
        "interface",
        "state"
      ]
    },
    "WifiRaw": {
      "type": "object",
      "properties": {
        "platform": {
          "type": "string"
        },
        "runs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ToolRaw"
          }
        }
      },
      "required": [
        "platform",
        "runs"
      ]
    }
  },
  "procedures": [
    {
      "name": "availabilityOf",
      "path": [
        "netdiag",
        "tools",
        "availabilityOf"
      ],
      "description": "This function gives the availability of a tool from the output of a harmless command. A tool is available when its program starts. The first group of `version` gives the version of the tool.",
      "params": [
        "tool",
        "output",
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "output": {
            "$ref": "#/$defs/ToolOutput"
          }
        },
        "required": [
          "tool",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Availability"
      },
      "omitted": [
        "version"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "captureCommand",
      "path": [
        "netdiag",
        "tools",
        "captureCommand"
      ],
      "description": "This function gives the command of `tshark` for an input. The command is the same on each operating system. It throws for an input that is not valid.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/CaptureInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ToolCommand"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "captureFilter",
      "path": [
        "netdiag",
        "tools",
        "captureFilter"
      ],
      "description": "This function gives the capture filter of a flow, in the syntax of libpcap. It throws for a host that is not an IP address and for a port out of range. It also throws for an unknown protocol and for an ICMP flow with a port.",
      "params": [
        "flow"
      ],
      "input": {
        "type": "object",
        "properties": {
          "flow": {
            "type": "object",
            "properties": {
              "address": {
                "type": "string",
                "description": "The IP address at one end of the flow."
              },
              "port": {
                "type": "number",
                "description": "The port of the flow. A capture with no port takes each port."
              },
              "protocol": {
                "enum": [
                  "icmp",
                  "tcp",
                  "udp"
                ],
                "description": "The protocol of the flow. A capture with no protocol takes each protocol."
              }
            },
            "required": [
              "address"
            ]
          }
        },
        "required": [
          "flow"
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
      "name": "iperf3Command",
      "path": [
        "netdiag",
        "tools",
        "iperf3Command"
      ],
      "description": "This function gives the command of the iperf3 client for an input. The command is the same on each operating system. It throws for an input that is not valid.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/Iperf3Input"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ToolCommand"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mtrCommand",
      "path": [
        "netdiag",
        "tools",
        "mtrCommand"
      ],
      "description": "This function gives the command of mtr for an operating system and an input. On Windows and on an operating system that the adapter does not know, it gives `undefined`. It throws for an input that is not valid.",
      "params": [
        "platform",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "platform": {
            "type": "string"
          },
          "input": {
            "$ref": "#/$defs/MtrInput"
          }
        },
        "required": [
          "platform",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ToolCommand"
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
      "name": "mtuCommand",
      "path": [
        "netdiag",
        "tools",
        "mtuCommand"
      ],
      "description": "This function gives the command of ping with \"do not fragment\" for one size of a search. The size is the size of the IP packet. For an operating system or a family that the adapter does not know, it gives `undefined`. It throws for an input or a size that is not valid.",
      "params": [
        "platform",
        "input",
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "platform": {
            "type": "string"
          },
          "input": {
            "$ref": "#/$defs/MtuInput"
          },
          "size": {
            "type": "number"
          }
        },
        "required": [
          "platform",
          "input",
          "size"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ToolCommand"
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
      "name": "pingCommand",
      "path": [
        "netdiag",
        "tools",
        "pingCommand"
      ],
      "description": "This function gives the command of ping for an operating system and an input. For an operating system that the adapter does not know, it gives `undefined`. It throws for an input that is not valid.",
      "params": [
        "platform",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "platform": {
            "type": "string"
          },
          "input": {
            "$ref": "#/$defs/PingInput"
          }
        },
        "required": [
          "platform",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ToolCommand"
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
      "name": "readCapture",
      "path": [
        "netdiag",
        "tools",
        "readCapture"
      ],
      "description": "This function reads the raw output of the capture probe into the value of a fact `path.capture`.",
      "params": [
        "raw",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "raw": {
            "$ref": "#/$defs/ToolRaw"
          },
          "input": {
            "$ref": "#/$defs/CaptureInput"
          }
        },
        "required": [
          "raw",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PathCapture"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readIperf3",
      "path": [
        "netdiag",
        "tools",
        "readIperf3"
      ],
      "description": "This function reads the raw output of the iperf3 probe into the value of a fact `path.throughput`.",
      "params": [
        "raw",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "raw": {
            "$ref": "#/$defs/ToolRaw"
          },
          "input": {
            "$ref": "#/$defs/Iperf3Input"
          }
        },
        "required": [
          "raw",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PathThroughput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readMtr",
      "path": [
        "netdiag",
        "tools",
        "readMtr"
      ],
      "description": "This function reads the raw output of the mtr probe into the value of a fact `path.report`.",
      "params": [
        "raw",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "raw": {
            "$ref": "#/$defs/ToolRaw"
          },
          "input": {
            "type": "object",
            "properties": {
              "address": {
                "type": "string"
              },
              "cycles": {
                "type": "number"
              }
            },
            "required": [
              "address"
            ]
          }
        },
        "required": [
          "raw",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PathReport"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readMtuTry",
      "path": [
        "netdiag",
        "tools",
        "readMtuTry"
      ],
      "description": "This function reads the raw output of ping for one size of a search into a try.",
      "params": [
        "raw",
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "raw": {
            "$ref": "#/$defs/ToolRaw"
          },
          "size": {
            "type": "number"
          }
        },
        "required": [
          "raw",
          "size"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MtuTry"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readPing",
      "path": [
        "netdiag",
        "tools",
        "readPing"
      ],
      "description": "This function reads the raw output of the ping probe into the value of a fact `icmp.echo`.",
      "params": [
        "raw",
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "raw": {
            "$ref": "#/$defs/ToolRaw"
          },
          "address": {
            "type": "string"
          }
        },
        "required": [
          "raw",
          "address"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/IcmpEcho"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readTraceroute",
      "path": [
        "netdiag",
        "tools",
        "readTraceroute"
      ],
      "description": "This function reads the raw output of the traceroute probe into the value of a fact `path.trace`.",
      "params": [
        "raw",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "raw": {
            "$ref": "#/$defs/ToolRaw"
          },
          "input": {
            "type": "object",
            "properties": {
              "address": {
                "type": "string"
              },
              "maxHops": {
                "type": "number"
              }
            },
            "required": [
              "address"
            ]
          }
        },
        "required": [
          "raw",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PathTrace"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readWifi",
      "path": [
        "netdiag",
        "tools",
        "readWifi"
      ],
      "description": "This function reads the raw output of the Wi-Fi probe into the Wi-Fi link of each interface. With an interface in the input, it gives only the link of that interface. It throws for output that it cannot read.",
      "params": [
        "raw",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "raw": {
            "$ref": "#/$defs/WifiRaw"
          },
          "input": {
            "$ref": "#/$defs/WifiInput"
          }
        },
        "required": [
          "raw"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/WifiLink"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toolLicense",
      "path": [
        "netdiag",
        "tools",
        "toolLicense"
      ],
      "description": "This function gives the row of a tool, or `undefined` for a tool that is not in the table.",
      "params": [
        "tool"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          }
        },
        "required": [
          "tool"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ToolLicense"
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
      "name": "tracerouteCommand",
      "path": [
        "netdiag",
        "tools",
        "tracerouteCommand"
      ],
      "description": "This function gives the command of traceroute for an operating system and an input. For an operating system that the adapter does not know, it gives `undefined`. It throws for an input that is not valid.",
      "params": [
        "platform",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "platform": {
            "type": "string"
          },
          "input": {
            "$ref": "#/$defs/TraceInput"
          }
        },
        "required": [
          "platform",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ToolCommand"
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
      "name": "wifiChannelOf",
      "path": [
        "netdiag",
        "tools",
        "wifiChannelOf"
      ],
      "description": "This function gives the channel and the band of a center frequency in MHz, by IEEE 802.11. It gives `undefined` for a frequency that is not a Wi-Fi channel.",
      "params": [
        "mhz"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mhz": {
            "type": "number"
          }
        },
        "required": [
          "mhz"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/WifiChannel"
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
    }
  ],
  "exempt": [
    {
      "name": "captureAvailability",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "captureProbe",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "commandHost",
      "reason": "function-parameter",
      "detail": "runner: CommandRunner"
    },
    {
      "name": "iperf3Availability",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "iperf3Probe",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "mtrAvailability",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "mtrProbe",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "mtuProbe",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "pingAvailability",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "pingProbe",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "runTool",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "tracerouteAvailability",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "tracerouteProbe",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "wifiAvailability",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    },
    {
      "name": "wifiProbe",
      "reason": "input-not-json",
      "detail": "host: an object with the method run"
    }
  ],
  "others": {
    "classes": [],
    "values": 38,
    "types": 19
  }
};
