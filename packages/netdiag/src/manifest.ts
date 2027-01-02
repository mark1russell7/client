// The manifest of @mark1russell7/netdiag 0.13.7, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/netdiag",
  "version": "0.13.7",
  "entry": ".",
  "namespace": [
    "netdiag"
  ],
  "$defs": {
    "Action": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "back-off"
            },
            "leastMs": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "leastMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "change-copy"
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
              "const": "change-path"
            },
            "prefer": {
              "type": "string",
              "description": "The label of the class of path to dial, for example `ipv4`. The label is opaque to the service. With no label, the service dials a different path of each class."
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
              "const": "none"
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
              "const": "retry"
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
              "const": "stop"
            },
            "forMs": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "number"
                }
              ]
            }
          },
          "required": [
            "kind",
            "forMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "wait-network"
            },
            "on": {
              "$ref": "#/$defs/WaitOn"
            }
          },
          "required": [
            "kind",
            "on"
          ]
        }
      ]
    },
    "ActionChoice": {
      "type": "object",
      "properties": {
        "action": {
          "$ref": "#/$defs/Action",
          "description": "The action with the least expected cost."
        },
        "confidence": {
          "type": "number",
          "description": "The probability that the chosen kind is the correct kind, from 0 to 1, after the calibration map."
        },
        "cost": {
          "type": "number",
          "description": "The expected cost of the chosen action."
        },
        "kinds": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/KindShare"
          },
          "description": "The share of `none` and of each kind of a variant with a probability over 0, from the least expected cost."
        }
      },
      "required": [
        "action",
        "confidence",
        "cost",
        "kinds"
      ]
    },
    "ActionCosts": {
      "type": "object",
      "properties": {
        "none": {
          "type": "number"
        },
        "useless": {
          "type": "number"
        },
        "needless": {
          "type": "number"
        },
        "harmful": {
          "type": "number"
        }
      },
      "required": [
        "none",
        "useless",
        "needless",
        "harmful"
      ]
    },
    "ActionKind": {
      "enum": [
        "back-off",
        "change-copy",
        "change-path",
        "none",
        "retry",
        "stop",
        "wait-network"
      ]
    },
    "ActionPolicy": {
      "type": "object",
      "properties": {
        "calibration": {
          "$ref": "#/$defs/Calibration"
        },
        "costs": {
          "$ref": "#/$defs/ActionCosts"
        }
      },
      "required": [
        "calibration",
        "costs"
      ]
    },
    "ActionRule": {
      "type": "object",
      "properties": {
        "cause": {
          "type": "string",
          "description": "The id of a fault of the catalog, or `NONE`, or `UNKNOWN`."
        },
        "reaches": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Reach"
          },
          "description": "The reaches that the rule applies to."
        },
        "degrees": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the degrees that the rule applies to."
        },
        "action": {
          "$ref": "#/$defs/Action",
          "description": "The action for these variants."
        },
        "harmful": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ActionKind"
          },
          "description": "The kinds of action that are harmful for these variants. A harmful action is worse than `none`. The default is `harmOf` of the rule."
        },
        "why": {
          "type": "string",
          "description": "The reason for the action, in plain words."
        }
      },
      "required": [
        "cause",
        "action",
        "why"
      ]
    },
    "AddressFamily": {
      "enum": [
        "ipv4",
        "ipv6"
      ]
    },
    "AlikeBand": {
      "type": "object",
      "properties": {
        "alike": {
          "type": "number",
          "description": "The number of records with an alike cause."
        },
        "inner": {
          "type": "number",
          "description": "The largest distance of an alike cause. It is 0 when no record has an alike cause."
        },
        "innerCase": {
          "type": "string",
          "description": "The first record with the distance `inner`. It is absent when no record has an alike cause."
        },
        "outer": {
          "type": "number",
          "description": "The smallest distance of a cause that is not alike. It is absent when no record has such a cause."
        },
        "outerCase": {
          "type": "string",
          "description": "The record with the distance `outer`."
        },
        "nearest": {
          "type": "string",
          "description": "The cause at the distance `outer`."
        }
      },
      "required": [
        "alike",
        "inner"
      ]
    },
    "AlikeMargin": {
      "type": "object",
      "properties": {
        "inner": {
          "type": "number",
          "description": "The largest distance of an alike cause. It is 0 when the cause has no alike cause."
        },
        "outer": {
          "type": "number",
          "description": "The smallest distance of a cause that is not alike. It is absent when no such cause has a probability above 0."
        },
        "nearest": {
          "type": "string",
          "description": "The cause at the distance `outer`."
        }
      },
      "required": [
        "inner"
      ]
    },
    "Attributes": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    },
    "BandwidthEstimate": {
      "type": "object",
      "properties": {
        "pairs": {
          "type": "number",
          "description": "The number of packet pairs."
        },
        "bitsPerSecond": {
          "type": "number",
          "description": "The median of the estimates of the pairs, in bits per second."
        },
        "low": {
          "type": "number",
          "description": "The low end of the distribution-free interval of the median."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval."
        },
        "coverage": {
          "type": "number",
          "description": "The chance that the interval holds the median. With 5 pairs or fewer, it is less than `PAIR_LEVEL`."
        }
      },
      "required": [
        "pairs",
        "bitsPerSecond",
        "low",
        "high",
        "coverage"
      ]
    },
    "Bin": {
      "type": "object",
      "properties": {
        "below": {
          "type": "number"
        },
        "value": {
          "type": "string"
        }
      },
      "required": [
        "value"
      ]
    },
    "Calibration": {
      "type": "object",
      "properties": {
        "cause": {
          "type": "number",
          "description": "The temperature of the probability of each cause: the sum of the probabilities of its variants."
        },
        "variant": {
          "type": "number",
          "description": "The temperature of the share of each variant in its cause: its reach and its degree."
        },
        "scale": {
          "type": "object",
          "properties": {
            "none": {
              "$ref": "#/$defs/KindScale"
            },
            "retry": {
              "$ref": "#/$defs/KindScale"
            },
            "back-off": {
              "$ref": "#/$defs/KindScale"
            },
            "change-path": {
              "$ref": "#/$defs/KindScale"
            },
            "change-copy": {
              "$ref": "#/$defs/KindScale"
            },
            "wait-network": {
              "$ref": "#/$defs/KindScale"
            },
            "stop": {
              "$ref": "#/$defs/KindScale"
            }
          },
          "description": "The scale of each kind of action. The map applies the scales to the probability of each kind after the temperatures."
        }
      },
      "required": [
        "cause",
        "variant"
      ]
    },
    "Candidate": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the candidate, for example the id of the probe and its target."
        },
        "observes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Observable"
          },
          "description": "The features that the facts of the probe give."
        },
        "cost": {
          "type": "number",
          "description": "The cost of the probe, for example its time in seconds. When two gains are equal, the lower cost comes first. The default is 0."
        }
      },
      "required": [
        "id",
        "observes"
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
    "CatalogSpec": {
      "type": "object",
      "properties": {
        "version": {
          "type": "string"
        },
        "features": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Feature"
          }
        },
        "faults": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Fault"
          }
        },
        "priors": {
          "type": "object",
          "properties": {
            "none": {
              "type": "number"
            },
            "unknown": {
              "type": "number"
            }
          }
        }
      },
      "required": [
        "version",
        "features",
        "faults"
      ]
    },
    "Cause": {
      "type": "object",
      "properties": {
        "probability": {
          "type": "number",
          "description": "The probability of the cause."
        },
        "reaches": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReachShare"
          },
          "description": "The probability of each reach."
        },
        "degrees": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DegreeShare"
          },
          "description": "The probability of each degree."
        },
        "variants": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CauseVariant"
          },
          "description": "The probability of each variant: each reach with each degree. Only a fault with degrees has them. The probabilities add up to the probability of the cause."
        },
        "id": {
          "type": "string"
        },
        "kind": {
          "enum": [
            "fault",
            "none",
            "unknown"
          ]
        },
        "summary": {
          "type": "string"
        },
        "step": {
          "type": "string"
        },
        "part": {
          "enum": [
            "gateway",
            "interface",
            "path",
            "resolver",
            "service",
            "wifi"
          ]
        },
        "layer": {
          "enum": [
            "dns",
            "http",
            "ip",
            "link",
            "path",
            "route",
            "tcp",
            "tls",
            "wifi"
          ],
          "description": "The layer where the fault starts. Only a hypothesis of the kind `fault` has a layer."
        },
        "reach": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Reach"
          },
          "description": "The reaches of the fault, in the order of `REACHES`. Only a hypothesis of the kind `fault` has reaches."
        },
        "degree": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the degrees of the fault, in the order of the catalog. Only a fault with degrees has them."
        }
      },
      "required": [
        "probability",
        "id",
        "kind",
        "summary",
        "step"
      ]
    },
    "CauseVariant": {
      "type": "object",
      "properties": {
        "reach": {
          "enum": [
            "shared",
            "target",
            "upstream"
          ],
          "description": "The reach of the variant."
        },
        "degree": {
          "type": "string",
          "description": "The degree of the variant. Only a fault with degrees has it."
        },
        "probability": {
          "type": "number",
          "description": "The probability of the variant."
        }
      },
      "required": [
        "probability"
      ]
    },
    "Cidr": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The address of the network."
        },
        "prefix": {
          "type": "number",
          "description": "The length of the prefix, in bits."
        },
        "family": {
          "$ref": "#/$defs/AddressFamily",
          "description": "The address family."
        }
      },
      "required": [
        "address",
        "prefix",
        "family"
      ]
    },
    "ClassScore_string": {
      "type": "object",
      "properties": {
        "label": {
          "type": "string",
          "description": "The class."
        },
        "support": {
          "type": "number",
          "description": "The number of items with this true class."
        },
        "predicted": {
          "type": "number",
          "description": "The number of items with this predicted class."
        },
        "hits": {
          "type": "number",
          "description": "The number of items with this true class and this predicted class."
        },
        "recall": {
          "type": "number",
          "description": "The recall `hits / support`. It is `undefined` when `support` is 0."
        },
        "recallInterval": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the recall. It is 0 to 1 when `support` is 0."
        },
        "precision": {
          "type": "number",
          "description": "The precision `hits / predicted`. It is `undefined` when `predicted` is 0."
        },
        "f1": {
          "type": "number",
          "description": "The harmonic mean of the precision and the recall. It is `undefined` when one of them is `undefined`."
        }
      },
      "required": [
        "label",
        "support",
        "predicted",
        "hits",
        "recallInterval"
      ]
    },
    "Confusion_string": {
      "type": "object",
      "properties": {
        "labels": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The classes: the option `labels` first, then each other class in the order of its first item."
        },
        "counts": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "description": "`counts[i][j]` is the number of items with the true class `labels[i]` and the predicted class `labels[j]`."
        },
        "n": {
          "type": "number",
          "description": "The number of items."
        },
        "correct": {
          "type": "number",
          "description": "The number of items where the predicted class is the true class."
        }
      },
      "required": [
        "labels",
        "counts",
        "n",
        "correct"
      ]
    },
    "Contribution": {
      "type": "object",
      "properties": {
        "evidence": {
          "$ref": "#/$defs/Evidence"
        },
        "weight": {
          "type": "number",
          "description": "The ratio of the likelihoods of the two hypotheses, as a base-10 logarithm. 1 is a factor of 10 for the first hypothesis."
        }
      },
      "required": [
        "evidence",
        "weight"
      ]
    },
    "CymruOrigin": {
      "type": "object",
      "properties": {
        "originAs": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The AS numbers that announce the prefix, in the order of the answer."
        },
        "prefix": {
          "type": "string",
          "description": "The BGP prefix that holds the address, for example `216.90.108.0/24`."
        },
        "registry": {
          "type": "string",
          "description": "The regional registry of the prefix, for example `arin`."
        },
        "country": {
          "type": "string",
          "description": "The country code of the record of the registry. Team Cymru tells that it is not a location of the address."
        },
        "allocated": {
          "type": "string",
          "description": "The date of the allocation, for example `1998-09-25`."
        }
      },
      "required": [
        "originAs",
        "prefix"
      ]
    },
    "Degree": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "summary": {
          "type": "string",
          "description": "The degree in plain words, for example \"Most packets are lost.\""
        },
        "share": {
          "type": "number",
          "description": "The relative weight of the degree in the prior of the fault."
        },
        "predicts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Prediction"
          },
          "description": "The predictions that replace the predictions of the fault. With none, the degree keeps the predictions of the fault."
        }
      },
      "required": [
        "id",
        "summary",
        "share"
      ]
    },
    "DegreeShare": {
      "type": "object",
      "properties": {
        "degree": {
          "type": "string",
          "description": "The id of the degree."
        },
        "probability": {
          "type": "number",
          "description": "The probability of the degree."
        }
      },
      "required": [
        "degree",
        "probability"
      ]
    },
    "DelayMetrics": {
      "type": "object",
      "properties": {
        "samples": {
          "type": "number",
          "description": "The number of delays."
        },
        "minMs": {
          "type": "number",
          "description": "The least delay."
        },
        "medianMs": {
          "type": "number",
          "description": "The median delay."
        },
        "meanMs": {
          "type": "number",
          "description": "The mean delay."
        },
        "maxMs": {
          "type": "number",
          "description": "The largest delay."
        },
        "sdMs": {
          "type": "number",
          "description": "The sample standard deviation. A list with fewer than 2 delays does not have it."
        },
        "jitterMs": {
          "type": "number",
          "description": "The jitter of RFC 3550. A list with fewer than 2 delays does not have it."
        },
        "ipdvMs": {
          "type": "number",
          "description": "The median of the absolute values of the IPDV of RFC 3393. A list with fewer than 2 delays does not have it."
        },
        "pdvMs": {
          "type": "number",
          "description": "The quantile `PDV_QUANTILE` of the PDV of RFC 5481."
        }
      },
      "required": [
        "samples",
        "minMs",
        "medianMs",
        "meanMs",
        "maxMs",
        "pdvMs"
      ]
    },
    "Diagnosis": {
      "type": "object",
      "properties": {
        "causes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cause"
          },
          "description": "The causes, from the most probable."
        },
        "used": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Evidence"
          },
          "description": "The evidence that the model used."
        },
        "ignored": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "evidence": {
                "$ref": "#/$defs/Evidence"
              },
              "reason": {
                "type": "string"
              }
            },
            "required": [
              "evidence",
              "reason"
            ]
          },
          "description": "The evidence that the model did not use, with the reason."
        }
      },
      "required": [
        "causes",
        "used",
        "ignored"
      ]
    },
    "DnsBootstrap": {
      "type": "object",
      "properties": {
        "publication": {
          "type": "string",
          "description": "The time of the publication of the file, for example `2026-11-20T23:00:03Z`."
        },
        "services": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DnsService"
          }
        }
      },
      "required": [
        "services"
      ]
    },
    "DnsService": {
      "type": "object",
      "properties": {
        "entries": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The entries of the service in lower case, for example `com`. An entry can have more than one label."
        },
        "urls": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "entries",
        "urls"
      ]
    },
    "DnsServiceMatch": {
      "type": "object",
      "properties": {
        "service": {
          "$ref": "#/$defs/DnsService"
        },
        "entry": {
          "type": "string"
        }
      },
      "required": [
        "service",
        "entry"
      ]
    },
    "DomainRegistration": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name, in lower case, with no final dot."
        },
        "outcome": {
          "enum": [
            "failed",
            "found",
            "unlisted",
            "unregistered"
          ]
        },
        "domain": {
          "type": "string",
          "description": "The registered domain that holds the name, for example `example.com` for `www.example.com`."
        },
        "registry": {
          "type": "string",
          "description": "The host of the RDAP or WHOIS server of the registry that gave the last answer."
        },
        "registrar": {
          "type": "string",
          "description": "The name of the registrar of the domain."
        },
        "registrarId": {
          "type": "string",
          "description": "The IANA Registrar ID of the registrar."
        },
        "registered": {
          "type": "string",
          "description": "The date of the registration, as the registry gives it."
        },
        "expires": {
          "type": "string",
          "description": "The date of the end of the registration, as the registry gives it."
        },
        "nameservers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The name servers of the domain in the registry, in lower case and in order."
        },
        "status": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The status values of the domain, for example `client transfer prohibited`."
        },
        "detail": {
          "type": "string",
          "description": "The reason in plain words for the outcomes `unlisted` and `failed`."
        }
      },
      "required": [
        "name",
        "outcome"
      ]
    },
    "EchoMetrics": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The IP address of the target."
        },
        "loss": {
          "$ref": "#/$defs/LossEstimate",
          "description": "The loss of the round trip. A packet that the path loses in one direction or in the other is a loss of the round trip. Thus this loss is an upper bound of the one-way loss of each direction."
        },
        "delay": {
          "$ref": "#/$defs/DelayMetrics",
          "description": "The summary of the round-trip times of the replies."
        }
      },
      "required": [
        "address"
      ]
    },
    "Err_string": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Err_string_2": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "type": "string",
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Estimate": {
      "type": "object",
      "properties": {
        "name": {
          "$ref": "#/$defs/EstimateName"
        },
        "value": {
          "type": "number",
          "description": "The value in the unit of `ESTIMATE_METRICS`."
        },
        "samples": {
          "type": "number",
          "description": "The number of samples: replies, packets, ACKs or packet pairs."
        },
        "low": {
          "type": "number",
          "description": "The interval of the value at 95 %. Only the loss and the bandwidth have it."
        },
        "high": {
          "type": "number"
        },
        "probe": {
          "type": "string",
          "description": "The id of the probe of the fact, for example `icmp.ping`."
        },
        "family": {
          "enum": [
            "ipv4",
            "ipv6"
          ],
          "description": "The family of the address of the fact."
        }
      },
      "required": [
        "name",
        "value",
        "samples",
        "probe"
      ]
    },
    "EstimateName": {
      "enum": [
        "netdiag.bandwidth",
        "netdiag.delay",
        "netdiag.delay.variation",
        "netdiag.jitter",
        "netdiag.loss",
        "netdiag.rto"
      ]
    },
    "Evidence": {
      "type": "object",
      "properties": {
        "feature": {
          "type": "string",
          "description": "The id of the feature."
        },
        "value": {
          "type": "string",
          "description": "The value of the feature."
        },
        "primary": {
          "type": "boolean",
          "description": "The value `true` tells that the observation is of the primary target."
        },
        "facts": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the facts that gave the observation."
        }
      },
      "required": [
        "feature",
        "value",
        "primary"
      ]
    },
    "Expectation": {
      "type": "object",
      "properties": {
        "expect": {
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
        "strength": {
          "$ref": "#/$defs/Strength"
        }
      },
      "required": [
        "expect",
        "strength"
      ]
    },
    "FactKind_V": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string"
        },
        "layer": {
          "enum": [
            "dns",
            "http",
            "ip",
            "link",
            "path",
            "route",
            "tcp",
            "tls",
            "wifi"
          ]
        },
        "summary": {
          "type": "string"
        },
        "check": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (value: unknown) => value is V. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "value"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "boolean"
            }
          }
        }
      },
      "required": [
        "kind",
        "layer",
        "summary",
        "check"
      ]
    },
    "FactKind_unknown": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string"
        },
        "layer": {
          "enum": [
            "dns",
            "http",
            "ip",
            "link",
            "path",
            "route",
            "tcp",
            "tls",
            "wifi"
          ]
        },
        "summary": {
          "type": "string"
        },
        "check": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (value: unknown) => value is unknown. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "value"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "boolean"
            }
          }
        }
      },
      "required": [
        "kind",
        "layer",
        "summary",
        "check"
      ]
    },
    "FactSource": {
      "type": "object",
      "properties": {
        "probe": {
          "type": "string",
          "description": "The id of the probe."
        },
        "version": {
          "type": "string",
          "description": "The version of the probe."
        },
        "tool": {
          "type": "string",
          "description": "The name of the outside tool."
        }
      },
      "required": [
        "probe",
        "version"
      ]
    },
    "FactTime": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number",
          "description": "The start, in milliseconds."
        },
        "end": {
          "type": "number",
          "description": "The end, in milliseconds."
        }
      },
      "required": [
        "start",
        "end"
      ]
    },
    "Fact_V": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id is unique in the facts of one runner, for example `f12`."
        },
        "kind": {
          "type": "string",
          "description": "The name of the kind of the fact."
        },
        "layer": {
          "enum": [
            "dns",
            "http",
            "ip",
            "link",
            "path",
            "route",
            "tcp",
            "tls",
            "wifi"
          ],
          "description": "The layer of the network stack."
        },
        "subject": {
          "$ref": "#/$defs/Target",
          "description": "The target that the fact is about."
        },
        "time": {
          "$ref": "#/$defs/FactTime",
          "description": "The time of the fact."
        },
        "source": {
          "$ref": "#/$defs/FactSource",
          "description": "The source of the fact."
        },
        "value": {
          "description": "The value, of the type that the kind names."
        }
      },
      "required": [
        "id",
        "kind",
        "layer",
        "subject",
        "time",
        "source"
      ]
    },
    "Fact_WifiLink": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id is unique in the facts of one runner, for example `f12`."
        },
        "kind": {
          "type": "string",
          "description": "The name of the kind of the fact."
        },
        "layer": {
          "enum": [
            "dns",
            "http",
            "ip",
            "link",
            "path",
            "route",
            "tcp",
            "tls",
            "wifi"
          ],
          "description": "The layer of the network stack."
        },
        "subject": {
          "$ref": "#/$defs/Target",
          "description": "The target that the fact is about."
        },
        "time": {
          "$ref": "#/$defs/FactTime",
          "description": "The time of the fact."
        },
        "source": {
          "$ref": "#/$defs/FactSource",
          "description": "The source of the fact."
        },
        "value": {
          "$ref": "#/$defs/WifiLink",
          "description": "The value, of the type that the kind names."
        }
      },
      "required": [
        "id",
        "kind",
        "layer",
        "subject",
        "time",
        "source",
        "value"
      ]
    },
    "Fault": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "part": {
          "enum": [
            "gateway",
            "interface",
            "path",
            "resolver",
            "service",
            "wifi"
          ]
        },
        "layer": {
          "enum": [
            "dns",
            "http",
            "ip",
            "link",
            "path",
            "route",
            "tcp",
            "tls",
            "wifi"
          ],
          "description": "The layer where the fault starts. The coverage of the lab and the views of a report read it."
        },
        "reach": {
          "anyOf": [
            {
              "const": "shared"
            },
            {
              "const": "target"
            },
            {
              "const": "upstream"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Reach"
              }
            }
          ],
          "description": "The reach of the fault. A list tells that the fault can be at a place of each reach. For example, a loss near the client is shared, and a loss near the target is not. The model then sums the variants of each reach."
        },
        "reachShares": {
          "type": "object",
          "properties": {
            "shared": {
              "type": "number"
            },
            "upstream": {
              "type": "number"
            },
            "target": {
              "type": "number"
            }
          },
          "description": "The weight of each reach in the prior of the fault. A reach with no weight gets 1, so by default the reaches share the prior equally. For example, a loss in the local network, upstream and near the target can get 1, 1 and 2."
        },
        "summary": {
          "type": "string",
          "description": "The cause in plain words, for example \"No program listens on the port.\""
        },
        "step": {
          "type": "string",
          "description": "The next step for the user in plain words."
        },
        "prior": {
          "type": "number"
        },
        "predicts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Prediction"
          }
        },
        "degrees": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Degree"
          },
          "description": "The degrees of the fault. A degree is a severity or a mode that the facts do not tell directly. Examples are a small or a large loss, and a silent or an absent resolver. A mode is the same on each subject of a visit, so a degree with one expected value counts it once. With no degrees, the fault has one degree. The model sums the variants of each degree and each reach."
        }
      },
      "required": [
        "id",
        "part",
        "layer",
        "reach",
        "summary",
        "step",
        "predicts"
      ]
    },
    "Feature": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "layer": {
          "enum": [
            "dns",
            "http",
            "ip",
            "link",
            "path",
            "route",
            "tcp",
            "tls",
            "wifi"
          ]
        },
        "summary": {
          "type": "string"
        },
        "values": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "healthy": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        },
        "local": {
          "type": "boolean",
          "description": "This field tells that the feature is an observation of the local network: of this computer, its link or its gateway. A fault with the reach `upstream` does not change it."
        },
        "concentration": {
          "type": "number",
          "description": "The concentration of the repeated observations of the feature, for one role in one diagnosis. A small concentration makes a repeat nearly a copy of the earlier observations. Without a concentration, the observations are independent."
        }
      },
      "required": [
        "id",
        "layer",
        "summary",
        "values",
        "healthy"
      ]
    },
    "FeaturesOptions": {
      "type": "object",
      "properties": {
        "gateway": {
          "type": "boolean",
          "description": "This option tells if the ICMP echo facts and the path reports are of the gateway (`true`) or of another address (`false`). The default gives the features of the two."
        }
      }
    },
    "Grant": {
      "anyOf": [
        {
          "$ref": "#/$defs/HostGrant"
        },
        {
          "$ref": "#/$defs/RangeGrant"
        }
      ]
    },
    "GrantBasis": {
      "enum": [
        "configured",
        "named",
        "owned",
        "resolved"
      ]
    },
    "HistoryHasher": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the key: a hash of the key. It tells nothing about the key or about a value."
        },
        "hash": {
          "type": "object",
          "description": "This function gives the keyed hash of a value. Two equal values give the same hash. One call of a pure procedure, as data, for the function (value: string) => string. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "value"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        }
      },
      "required": [
        "id",
        "hash"
      ]
    },
    "HistoryKey": {
      "type": "object",
      "properties": {
        "feature": {
          "type": "string",
          "description": "The feature of the comparison, for example `tls.root`. Its values are `same` and `changed`."
        },
        "kind": {
          "$ref": "#/$defs/FactKind_unknown",
          "description": "The fact kind of the key."
        },
        "read": {
          "type": "object",
          "description": "This function gives the value of the key in a fact, or `undefined` for a fact of another kind or with no value. One call of a pure procedure, as data, for the function (fact: Fact<unknown>) => HistoryRead | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: fact.",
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
              "fact"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/Fact_V"
              }
            ],
            "output": {
              "$ref": "#/$defs/HistoryRead"
            },
            "undefinedForNull": true
          }
        },
        "keeps": {
          "type": "object",
          "description": "This function tells if a good check keeps the value of a fact in the history. One call of a pure procedure, as data, for the function (fact: Fact<unknown>) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: fact.",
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
              "fact"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/Fact_V"
              }
            ],
            "output": {
              "type": "boolean"
            }
          }
        },
        "explains": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The features whose value in a fact is a property of the value of the key. When the key is `same`, the value of the key explains these features: they had this value in a good check. So the reader does not read them from the fact."
        }
      },
      "required": [
        "feature",
        "kind",
        "read",
        "keeps",
        "explains"
      ]
    },
    "HistoryOptions": {
      "type": "object",
      "properties": {
        "checked": {
          "type": "string",
          "description": "The time of the good check, as an ISO 8601 time."
        },
        "hasher": {
          "$ref": "#/$defs/HistoryHasher",
          "description": "The keyed hash of the values. The history keeps the hashes and the id of the key."
        },
        "keys": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HistoryKey"
          },
          "description": "The keys of the history. The default is `HISTORY_KEYS`."
        }
      },
      "required": [
        "checked",
        "hasher"
      ]
    },
    "HistoryRead": {
      "type": "object",
      "properties": {
        "value": {
          "type": "string",
          "description": "The value of the key, for example the fingerprint of a root."
        },
        "host": {
          "type": "string",
          "description": "The host of the visit that the history is of: a DNS name or an IP address."
        },
        "port": {
          "type": "number",
          "description": "The port of the fact. A baseline with a port compares only with the facts of its port."
        },
        "address": {
          "type": "string",
          "description": "The address of the fact, when it has one. A fact of an address of a broken family gives no comparison."
        }
      },
      "required": [
        "value",
        "host"
      ]
    },
    "HostGrant": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "host",
          "description": "The kind of the grant: `host`."
        },
        "host": {
          "type": "string",
          "description": "The DNS name."
        },
        "subdomains": {
          "type": "boolean",
          "description": "The value `true` puts each name under the DNS name in the scope."
        },
        "basis": {
          "$ref": "#/$defs/GrantBasis",
          "description": "The reason that the name is in the scope."
        },
        "note": {
          "type": "string",
          "description": "A note for a person."
        }
      },
      "required": [
        "kind",
        "host",
        "basis"
      ]
    },
    "HostHistory": {
      "type": "object",
      "properties": {
        "checked": {
          "type": "string",
          "description": "The time of the last good check, as an ISO 8601 time."
        },
        "key": {
          "type": "string",
          "description": "The id of the key of the hashes. A reader compares the values only with a hasher of the same key."
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "For the feature of each key of `HISTORY_KEYS`, the keyed hashes of the values of the key in the good checks of the host."
        }
      },
      "required": [
        "checked",
        "key",
        "values"
      ]
    },
    "HostKind": {
      "enum": [
        "ipv4",
        "ipv6",
        "name"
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
    "InterfaceAddress": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "cidr": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The address and the length of its prefix, for example `192.168.1.20/24`. It is `null` for a netmask that is not valid."
        },
        "internal": {
          "type": "boolean"
        }
      },
      "required": [
        "address",
        "cidr",
        "internal"
      ]
    },
    "KindScale": {
      "type": "object",
      "properties": {
        "slope": {
          "type": "number",
          "description": "The slope. A slope over 1 makes the kind more certain where its probability is high. It must be over 0."
        },
        "bias": {
          "type": "number",
          "description": "The bias, as a natural logarithm. A bias over 0 moves probability to the kind."
        }
      },
      "required": [
        "slope",
        "bias"
      ]
    },
    "KindShare": {
      "type": "object",
      "properties": {
        "kind": {
          "$ref": "#/$defs/ActionKind",
          "description": "The kind of action."
        },
        "probability": {
          "type": "number",
          "description": "The sum of the probabilities of the variants whose rule has this kind, after the calibration map."
        },
        "cost": {
          "type": "number",
          "description": "The sum over the variants of the probability of the variant multiplied by the cost of this kind for the variant."
        }
      },
      "required": [
        "kind",
        "probability",
        "cost"
      ]
    },
    "LabBarsOptions": {
      "type": "object",
      "properties": {
        "k": {
          "type": "number",
          "description": "The number of standard deviations in the spread of the lower ends. The default is 2."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest runs that give bars. The default is 5."
        }
      }
    },
    "LabCause": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "probability": {
          "type": "number"
        }
      },
      "required": [
        "id",
        "probability"
      ]
    },
    "LabClassRecall": {
      "type": "object",
      "properties": {
        "label": {
          "type": "string",
          "description": "The class."
        },
        "support": {
          "type": "number",
          "description": "The number of items with this true class."
        },
        "recallInterval": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the recall. It is 0 to 1 when `support` is 0."
        }
      },
      "required": [
        "label",
        "support",
        "recallInterval"
      ]
    },
    "LabGate": {
      "type": "object",
      "properties": {
        "pass": {
          "type": "boolean",
          "description": "It is `true` only when each verdict is `pass`. A hypothesis with no read does not pass."
        },
        "verdicts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LabVerdict"
          },
          "description": "The verdicts, in the order of the catalog."
        },
        "unbarred": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The hypotheses with no bar, for example a fault that no lab can make."
        }
      },
      "required": [
        "pass",
        "verdicts",
        "unbarred"
      ]
    },
    "LabRecalls": {
      "type": "object",
      "properties": {
        "catalog": {
          "type": "string",
          "description": "The version of the catalog, or of the set of cases."
        },
        "classes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LabClassRecall"
          },
          "description": "The recall of each hypothesis or case, in the order of the catalog."
        }
      },
      "required": [
        "catalog",
        "classes"
      ]
    },
    "LabRecord": {
      "type": "object",
      "properties": {
        "format": {
          "const": "netdiag.lab-record/1"
        },
        "case": {
          "type": "string",
          "description": "The id of the case, for example `tls.cert-invalid/expired`."
        },
        "catalog": {
          "type": "string",
          "description": "The version of the catalog that gave the diagnosis."
        },
        "truth": {
          "type": "string",
          "description": "The hypothesis that the lab made true: a fault of the catalog, `none` or `unknown`."
        },
        "predicted": {
          "type": "string",
          "description": "The most probable cause of the diagnosis."
        },
        "rank": {
          "type": "number",
          "description": "The rank of the truth in the causes, from 1."
        },
        "causes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LabCause"
          },
          "description": "The probability of each cause, from the most probable."
        },
        "alike": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The causes with the same likelihood of the evidence as the truth (refer to `alikeCauses`). The evidence cannot tell them from the truth. A record without this field has no such cause."
        },
        "margin": {
          "$ref": "#/$defs/AlikeMargin",
          "description": "The distances around the truth (refer to `alikeMargin`). `scoreLab` gives the extremes of the records."
        }
      },
      "required": [
        "format",
        "case",
        "catalog",
        "truth",
        "predicted",
        "rank",
        "causes"
      ]
    },
    "LabScore": {
      "type": "object",
      "properties": {
        "catalog": {
          "type": "string",
          "description": "The version of the catalog."
        },
        "n": {
          "type": "number",
          "description": "The number of records."
        },
        "correct": {
          "type": "number",
          "description": "The number of records where the predicted cause is the truth."
        },
        "accuracy": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the part of the records where the predicted cause is the truth."
        },
        "table": {
          "$ref": "#/$defs/Confusion_string",
          "description": "The confusion table. It has a row for each hypothesis of the catalog, in the order of the catalog."
        },
        "classes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ClassScore_string"
          },
          "description": "The scores of each hypothesis, in the order of the catalog."
        },
        "brier": {
          "type": "number",
          "description": "The mean Brier score of the records: the squared distance of the probabilities from the truth, from 0 to 2."
        },
        "band": {
          "$ref": "#/$defs/AlikeBand",
          "description": "The extremes of the distances around the truths of the records."
        }
      },
      "required": [
        "catalog",
        "n",
        "correct",
        "accuracy",
        "table",
        "classes",
        "band"
      ]
    },
    "LabStatus": {
      "enum": [
        "fail",
        "no-read",
        "pass"
      ]
    },
    "LabVerdict": {
      "type": "object",
      "properties": {
        "hypothesis": {
          "type": "string"
        },
        "status": {
          "$ref": "#/$defs/LabStatus"
        },
        "bar": {
          "type": "number",
          "description": "The bar of the hypothesis."
        },
        "low": {
          "type": "number",
          "description": "The lower end of the recall interval. It is `undefined` when no record has the hypothesis as the truth."
        },
        "support": {
          "type": "number",
          "description": "The number of records with the hypothesis as the truth."
        }
      },
      "required": [
        "hypothesis",
        "status",
        "bar",
        "support"
      ]
    },
    "LinkInterface": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the interface."
        },
        "addresses": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The addresses of the interface, as CIDR ranges."
        }
      },
      "required": [
        "name",
        "addresses"
      ]
    },
    "LinkState": {
      "type": "object",
      "properties": {
        "state": {
          "enum": [
            "down",
            "up"
          ],
          "description": "The state of the link: `up` or `down`."
        },
        "interfaces": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LinkInterface"
          },
          "description": "The interfaces that are up and are not loopback."
        },
        "gateway": {
          "type": "string",
          "description": "The gateway of the state."
        },
        "via": {
          "type": "string",
          "description": "The interface that has the gateway in its network. Only the state `up` with a gateway has it."
        }
      },
      "required": [
        "state",
        "interfaces"
      ]
    },
    "LoggedCertificates": {
      "type": "object",
      "properties": {
        "count": {
          "type": "number",
          "description": "The number of the certificates."
        },
        "issuers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the issuers, each one time, in order."
        },
        "newest": {
          "type": "string",
          "description": "The last start of the validity of a certificate, as the service gives it."
        }
      },
      "required": [
        "count",
        "issuers"
      ]
    },
    "LossEstimate": {
      "type": "object",
      "properties": {
        "sent": {
          "type": "number",
          "description": "The count of the packets that the sender sent."
        },
        "lost": {
          "type": "number",
          "description": "The count of the lost packets."
        },
        "ratio": {
          "type": "number",
          "description": "The share of the lost packets, from 0 to 1."
        },
        "low": {
          "type": "number",
          "description": "The low end of the interval of `ratio`."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval of `ratio`."
        }
      },
      "required": [
        "sent",
        "lost",
        "ratio",
        "low",
        "high"
      ]
    },
    "LossHop": {
      "type": "object",
      "properties": {
        "ttl": {
          "type": "number",
          "description": "The TTL of the hop."
        },
        "address": {
          "type": "string",
          "description": "The address of the hop."
        },
        "loss": {
          "$ref": "#/$defs/LossEstimate",
          "description": "The loss at the hop."
        }
      },
      "required": [
        "ttl",
        "address",
        "loss"
      ]
    },
    "LossNetwork": {
      "type": "object",
      "properties": {
        "owner": {
          "$ref": "#/$defs/PathOwner",
          "description": "The owner of the first hop of the network. Without it, the visit did not look up the owner of the hop."
        },
        "origin": {
          "$ref": "#/$defs/PathOrigin",
          "description": "The origin of the first hop of the network, from the DNS of Team Cymru. Without it, the visit did not look up the origin of the hop."
        },
        "hops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LossHop"
          }
        }
      },
      "required": [
        "hops"
      ]
    },
    "LossOrigin": {
      "type": "object",
      "properties": {
        "fact": {
          "type": "string",
          "description": "The id of the fact `path.report`."
        },
        "start": {
          "$ref": "#/$defs/LossStart"
        },
        "networks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LossNetwork"
          }
        }
      },
      "required": [
        "fact",
        "start",
        "networks"
      ]
    },
    "LossStart": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The destination of the report."
        },
        "loss": {
          "$ref": "#/$defs/LossEstimate",
          "description": "The loss at the destination."
        },
        "after": {
          "$ref": "#/$defs/LossHop",
          "description": "The last hop with a loss clearly lower than the loss of the destination. Without it, the loss can start on the first link."
        },
        "hops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LossHop"
          },
          "description": "The hops where the loss can start, in the order of the path. The last one is the destination."
        }
      },
      "required": [
        "address",
        "loss",
        "hops"
      ]
    },
    "MtuBounds": {
      "type": "object",
      "properties": {
        "floor": {
          "type": "number",
          "description": "The smallest MTU of the family. Each link of a correct path passes this size."
        },
        "least": {
          "type": "number",
          "description": "The size of a small echo request, below `floor`. The search tries this size when `floor` fails. When it passes, a link of the path has an MTU below the floor, and the search finds that MTU. With no `least`, the search ends at `floor`."
        },
        "ceiling": {
          "type": "number",
          "description": "The largest size."
        }
      },
      "required": [
        "floor",
        "ceiling"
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
    "NameCertificate": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "issuerOrganization": {
          "type": "string"
        },
        "root": {
          "type": "string",
          "description": "The subject of the root of the chain."
        },
        "rootOrganization": {
          "type": "string",
          "description": "The organization of the root of the chain: the CA that the name needs."
        },
        "trust": {
          "enum": [
            "none",
            "private",
            "public"
          ]
        },
        "problem": {
          "enum": [
            "expired",
            "name",
            "not-yet-valid",
            "other",
            "revoked",
            "untrusted"
          ]
        }
      },
      "required": [
        "address",
        "trust"
      ]
    },
    "NameRecord": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "chain": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The name, then each alias in the order of the CNAME records."
        },
        "zones": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NameZoneLink"
          },
          "description": "The zones of the chain, each one time, in the order of the chain."
        },
        "certificate": {
          "$ref": "#/$defs/NameCertificate"
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The problems of the name: a zone that failed, a registration that failed or a handshake with no certificate."
        }
      },
      "required": [
        "name",
        "chain",
        "zones",
        "problems"
      ]
    },
    "NameZone": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name, in lower case, with no final dot."
        },
        "outcome": {
          "enum": [
            "failed",
            "found"
          ]
        },
        "zone": {
          "type": "string",
          "description": "The name of the zone that holds the name, for example `example.com` for `www.example.com`."
        },
        "primary": {
          "type": "string",
          "description": "The primary name server of the zone, from the SOA record (MNAME)."
        },
        "hostmaster": {
          "type": "string",
          "description": "The mailbox of the operator of the zone, from the SOA record (RNAME), in the form of a name."
        },
        "serial": {
          "type": "number",
          "description": "The serial number of the zone, from the SOA record."
        },
        "nameservers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The name servers of the zone, from its NS records, in lower case and in order."
        },
        "alias": {
          "type": "string",
          "description": "The target of the CNAME record of the name. The name then depends on the zone of the target too."
        },
        "detail": {
          "type": "string",
          "description": "The reason in plain words for the outcome `failed`."
        }
      },
      "required": [
        "name",
        "outcome"
      ]
    },
    "NameZoneLink": {
      "type": "object",
      "properties": {
        "zone": {
          "type": "string",
          "description": "The apex of the zone."
        },
        "holds": {
          "type": "string",
          "description": "The name of the chain that the zone holds: the name or one of its aliases."
        },
        "nameservers": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "registration": {
          "$ref": "#/$defs/DomainRegistration",
          "description": "The registration of the zone, when the lookup asked RDAP or WHOIS."
        }
      },
      "required": [
        "zone",
        "holds",
        "nameservers"
      ]
    },
    "Observable": {
      "type": "object",
      "properties": {
        "feature": {
          "type": "string"
        },
        "primary": {
          "type": "boolean"
        }
      },
      "required": [
        "feature",
        "primary"
      ]
    },
    "Ok_Cidr": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/Cidr",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_CymruOrigin": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/CymruOrigin",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_DnsBootstrap": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/DnsBootstrap",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_Fact_unknown": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/Fact_V",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_LabGate": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/LabGate",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_LabRecord": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/LabRecord",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_LabScore": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/LabScore",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_LoggedCertificates": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/LoggedCertificates",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_OwnerNetwork": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/OwnerNetwork",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_RdapBootstrap": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/RdapBootstrap",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_Readonly_Record_string_number": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_RegisteredDomain": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/RegisteredDomain",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_Scope": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/Scope",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_Target": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/Target",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "OwnerNetwork": {
      "type": "object",
      "properties": {
        "handle": {
          "type": "string",
          "description": "The handle of the network in the registry, for example `NET-192-0-2-0-1`."
        },
        "name": {
          "type": "string",
          "description": "The name of the network, for example `EXAMPLE-NET`."
        },
        "start": {
          "type": "string",
          "description": "The first address of the network."
        },
        "end": {
          "type": "string",
          "description": "The last address of the network."
        },
        "cidrs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The CIDR ranges of the network, from the extension `cidr0`. A registry with no `cidr0` gives no range."
        },
        "holder": {
          "type": "string",
          "description": "The name of the holder: the `fn` of the vCard of the entity with the role `registrant`."
        },
        "description": {
          "type": "string",
          "description": "The first line of the description of the network, for example the `descr` of a RIPE or APNIC record."
        },
        "country": {
          "type": "string",
          "description": "The country code of the network, for example `NL`."
        },
        "originAs": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The origin AS numbers that the registry keeps for the network, from the extension `arin_originas0`."
        }
      },
      "required": [
        "handle",
        "start",
        "end",
        "cidrs",
        "originAs"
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
    "PathMtu": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The IP address of the target."
        },
        "outcome": {
          "enum": [
            "error",
            "measured",
            "none"
          ],
          "description": "The outcome: `measured`, `none` or `error`."
        },
        "ceiling": {
          "type": "number",
          "description": "The largest size of the search, in bytes."
        },
        "mtu": {
          "type": "number",
          "description": "The largest size that passed, in bytes: the MTU of the path, or `ceiling` when each size passed."
        },
        "stop": {
          "enum": [
            "message",
            "silent"
          ],
          "description": "The way in which the path stopped the next size above `mtu`. When `mtu` is `ceiling`, nothing stopped a size."
        },
        "tries": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MtuTry"
          },
          "description": "The sizes in the order of the search."
        },
        "detail": {
          "type": "string",
          "description": "The text of the tool for the outcomes `none` and `error`."
        }
      },
      "required": [
        "address",
        "outcome",
        "ceiling",
        "tries"
      ]
    },
    "PathOrigin": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "outcome": {
          "enum": [
            "failed",
            "found",
            "special",
            "unrouted"
          ]
        },
        "class": {
          "type": "string",
          "description": "The class of the address for the outcome `special`, for example `private`."
        },
        "originAs": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The AS numbers that announce the prefix in BGP. Only the outcome `found` has numbers. Two or more numbers tell of a prefix with more origins."
        },
        "prefix": {
          "type": "string",
          "description": "The BGP prefix of the address, for example `216.90.108.0/24`. Only the outcome `found` has a prefix."
        },
        "registry": {
          "type": "string",
          "description": "The regional registry of the prefix, for example `arin`."
        },
        "country": {
          "type": "string",
          "description": "The country code of the record of the registry, for example `US`. It is not the location of the address."
        },
        "allocated": {
          "type": "string",
          "description": "The date of the allocation of the prefix by the registry, for example `1998-09-25`."
        },
        "detail": {
          "type": "string",
          "description": "The reason in plain words for the outcome `failed`."
        }
      },
      "required": [
        "address",
        "outcome"
      ]
    },
    "PathOwner": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "outcome": {
          "enum": [
            "failed",
            "found",
            "special",
            "unlisted",
            "unregistered"
          ]
        },
        "class": {
          "type": "string",
          "description": "The class of the address for the outcome `special`, for example `private`."
        },
        "registry": {
          "type": "string",
          "description": "The host of the registry that gave the last answer, for example `rdap.db.ripe.net`."
        },
        "network": {
          "$ref": "#/$defs/OwnerNetwork",
          "description": "The network of the address. Only the outcome `found` has a network."
        },
        "detail": {
          "type": "string",
          "description": "The reason in plain words for the outcomes `unlisted` and `failed`."
        }
      },
      "required": [
        "address",
        "outcome"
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
    "Prediction": {
      "anyOf": [
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        },
        {
          "$ref": "#/$defs/Expectation"
        }
      ]
    },
    "ProbeChoice": {
      "type": "object",
      "properties": {
        "candidate": {
          "$ref": "#/$defs/Candidate"
        },
        "gain": {
          "type": "number",
          "description": "The expected information gain over the causes, in bits."
        }
      },
      "required": [
        "candidate",
        "gain"
      ]
    },
    "ProbeOutcome_unknown": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "status": {
              "const": "aborted"
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "status",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "status": {
              "const": "done"
            },
            "time": {
              "$ref": "#/$defs/FactTime"
            },
            "raw": {},
            "facts": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Fact_V"
              }
            }
          },
          "required": [
            "status",
            "time",
            "facts"
          ]
        },
        {
          "type": "object",
          "properties": {
            "status": {
              "const": "failed"
            },
            "stage": {
              "enum": [
                "parse",
                "probe",
                "run"
              ]
            },
            "error": {
              "type": "string"
            },
            "raw": {}
          },
          "required": [
            "status",
            "stage",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "status": {
              "const": "refused"
            },
            "peer": {
              "$ref": "#/$defs/Target"
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "status",
            "peer",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "status": {
              "const": "unavailable"
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "status",
            "reason"
          ]
        }
      ]
    },
    "ProbeValue": {
      "type": "object",
      "properties": {
        "candidate": {
          "$ref": "#/$defs/Candidate"
        },
        "after": {
          "type": "number",
          "description": "The expected cost of the action that the policy chooses after the probe. It is not more than the cost of the action before the probe."
        },
        "price": {
          "type": "number",
          "description": "The cost of the probe itself: `candidate.cost` multiplied by the price."
        },
        "net": {
          "type": "number",
          "description": "The cost that the probe saves: the cost of the best action before it, minus `after`, minus `price`."
        }
      },
      "required": [
        "candidate",
        "after",
        "price",
        "net"
      ]
    },
    "Proportion": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The low end of the interval, from 0 to 1."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval, from 0 to 1."
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "RangeGrant": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "range",
          "description": "The kind of the grant: `range`."
        },
        "cidr": {
          "type": "string",
          "description": "The CIDR range."
        },
        "basis": {
          "$ref": "#/$defs/GrantBasis",
          "description": "The reason that the range is in the scope."
        },
        "note": {
          "type": "string",
          "description": "A note for a person."
        }
      },
      "required": [
        "kind",
        "cidr",
        "basis"
      ]
    },
    "RankOptions": {
      "type": "object",
      "properties": {
        "top": {
          "type": "number",
          "description": "The number of the most probable causes that the gain tells apart. The other causes count as one group. The default is all of the causes."
        }
      }
    },
    "RdapBootstrap": {
      "type": "object",
      "properties": {
        "family": {
          "$ref": "#/$defs/AddressFamily"
        },
        "publication": {
          "type": "string",
          "description": "The time of the publication of the file, for example `2026-11-03T22:00:01Z`."
        },
        "services": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RdapService"
          }
        }
      },
      "required": [
        "family",
        "services"
      ]
    },
    "RdapExchange": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string"
        },
        "status": {
          "type": "number",
          "description": "The status of the answer. An exchange with no answer has no status."
        },
        "location": {
          "type": "string",
          "description": "The header `location` of a redirect."
        },
        "body": {
          "type": "string",
          "description": "The body of an answer with the status 200."
        },
        "error": {
          "type": "string",
          "description": "The error of an exchange with no answer, or of a body that is too long."
        }
      },
      "required": [
        "url"
      ]
    },
    "RdapService": {
      "type": "object",
      "properties": {
        "ranges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cidr"
          }
        },
        "urls": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "ranges",
        "urls"
      ]
    },
    "Reach": {
      "enum": [
        "shared",
        "target",
        "upstream"
      ]
    },
    "ReachShare": {
      "type": "object",
      "properties": {
        "reach": {
          "$ref": "#/$defs/Reach",
          "description": "The reach."
        },
        "probability": {
          "type": "number",
          "description": "The probability of the reach."
        }
      },
      "required": [
        "reach",
        "probability"
      ]
    },
    "ReadOptions": {
      "type": "object",
      "properties": {
        "primary": {
          "type": "object",
          "description": "This function tells if a fact is about the target (`true`) or about a reference host (`false`). The default is `true`. One call of a pure procedure, as data, for the function (fact: Fact<unknown>) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: fact.",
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
              "fact"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/Fact_V"
              }
            ],
            "output": {
              "type": "boolean"
            }
          }
        },
        "gateway": {
          "type": "string",
          "description": "The IP address of the default gateway. The ICMP echo facts of this address give the feature `gateway.reply`. The ICMP echo facts of the other addresses give the feature `icmp.reply`."
        },
        "history": {
          "$ref": "#/$defs/HistoryHasher",
          "description": "The keyed hash of the history of the caller. A baseline fact gives a comparison only with a hasher of its key. With no hasher, or with a different key, the features of the history have no value. They do not have the value `changed`."
        }
      }
    },
    "Reading": {
      "type": "object",
      "properties": {
        "evidence": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Evidence"
          },
          "description": "The evidence for the model."
        },
        "skipped": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Skipped"
          },
          "description": "The facts that gave no evidence."
        }
      },
      "required": [
        "evidence",
        "skipped"
      ]
    },
    "RegisteredDomain": {
      "type": "object",
      "properties": {
        "domain": {
          "type": "string",
          "description": "The name of the domain, in lower case, with no final dot."
        },
        "registrar": {
          "type": "string"
        },
        "registrarId": {
          "type": "string",
          "description": "The IANA Registrar ID of the registrar."
        },
        "registered": {
          "type": "string"
        },
        "expires": {
          "type": "string"
        },
        "nameservers": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "status": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "domain",
        "nameservers",
        "status"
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
    "Result_Cidr_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_Cidr"
        }
      ]
    },
    "Result_CymruOrigin_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_CymruOrigin"
        }
      ]
    },
    "Result_DnsBootstrap_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_DnsBootstrap"
        }
      ]
    },
    "Result_Fact_unknown_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string"
        },
        {
          "$ref": "#/$defs/Ok_Fact_unknown"
        }
      ]
    },
    "Result_LabGate_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string"
        },
        {
          "$ref": "#/$defs/Ok_LabGate"
        }
      ]
    },
    "Result_LabRecord_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_LabRecord"
        }
      ]
    },
    "Result_LabScore_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string"
        },
        {
          "$ref": "#/$defs/Ok_LabScore"
        }
      ]
    },
    "Result_LoggedCertificates_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_LoggedCertificates"
        }
      ]
    },
    "Result_OwnerNetwork_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_OwnerNetwork"
        }
      ]
    },
    "Result_RdapBootstrap_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_RdapBootstrap"
        }
      ]
    },
    "Result_Readonly_Record_string_number_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string"
        },
        {
          "$ref": "#/$defs/Ok_Readonly_Record_string_number"
        }
      ]
    },
    "Result_RegisteredDomain_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_RegisteredDomain"
        }
      ]
    },
    "Result_Scope_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string"
        },
        {
          "$ref": "#/$defs/Ok_Scope"
        }
      ]
    },
    "Result_Target_string": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_string_2"
        },
        {
          "$ref": "#/$defs/Ok_Target"
        }
      ]
    },
    "RtoEstimate": {
      "type": "object",
      "properties": {
        "samples": {
          "type": "number",
          "description": "The number of samples."
        },
        "srttMs": {
          "type": "number",
          "description": "The smoothed RTT, `SRTT`."
        },
        "rttvarMs": {
          "type": "number",
          "description": "The variation of the RTT, `RTTVAR`."
        },
        "rtoMs": {
          "type": "number",
          "description": "The retransmission timeout: `SRTT + max(G, K * RTTVAR)`, in the bounds of the options."
        }
      },
      "required": [
        "samples",
        "srttMs",
        "rttvarMs",
        "rtoMs"
      ]
    },
    "RtoOptions": {
      "type": "object",
      "properties": {
        "granularityMs": {
          "type": "number",
          "description": "The granularity `G` of the clock. The default is 1."
        },
        "minMs": {
          "type": "number",
          "description": "The lower bound of the RTO. RFC 6298 tells 1 second, and the default is 1000. The kernel of Linux uses 200."
        },
        "maxMs": {
          "type": "number",
          "description": "The upper bound of the RTO. RFC 6298 lets it be 60 seconds or more, and the default is 60000."
        }
      }
    },
    "RuledVariant": {
      "type": "object",
      "properties": {
        "rule": {
          "$ref": "#/$defs/ActionRule",
          "description": "The rule of the variant."
        },
        "probability": {
          "type": "number",
          "description": "The probability of the variant, after the calibration map."
        }
      },
      "required": [
        "rule",
        "probability"
      ]
    },
    "Scope": {
      "type": "object",
      "properties": {
        "grants": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Grant"
          },
          "description": "The grants of the scope."
        },
        "maxPortsPerHost": {
          "type": "number",
          "description": "The largest number of ports for each host."
        }
      },
      "required": [
        "grants",
        "maxPortsPerHost"
      ]
    },
    "ScopeDecision": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "allowed": {
              "const": false
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "allowed",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "allowed": {
              "const": true
            },
            "grant": {
              "$ref": "#/$defs/Grant"
            }
          },
          "required": [
            "allowed",
            "grant"
          ]
        }
      ]
    },
    "Skipped": {
      "type": "object",
      "properties": {
        "fact": {
          "type": "string",
          "description": "The id of the fact."
        },
        "reason": {
          "type": "string",
          "description": "The reason, in plain words."
        }
      },
      "required": [
        "fact",
        "reason"
      ]
    },
    "SoaRecord": {
      "type": "object",
      "properties": {
        "primary": {
          "type": "string",
          "description": "The primary name server (MNAME)."
        },
        "hostmaster": {
          "type": "string",
          "description": "The mailbox of the operator (RNAME), in the form of a name."
        },
        "serial": {
          "type": "number"
        }
      },
      "required": [
        "primary",
        "hostmaster",
        "serial"
      ]
    },
    "Step": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "act"
            },
            "choice": {
              "$ref": "#/$defs/ActionChoice"
            },
            "probes": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ProbeValue"
              }
            }
          },
          "required": [
            "kind",
            "choice",
            "probes"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "probe"
            },
            "probe": {
              "$ref": "#/$defs/ProbeValue"
            },
            "choice": {
              "$ref": "#/$defs/ActionChoice"
            },
            "probes": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ProbeValue"
              }
            }
          },
          "required": [
            "kind",
            "probe",
            "choice",
            "probes"
          ]
        }
      ]
    },
    "StepOptions": {
      "type": "object",
      "properties": {
        "price": {
          "type": "number",
          "description": "The price of one unit of `Candidate.cost`, in the unit of `ActionCosts`. For example, a price of 0.02 with the costs in seconds makes 50 seconds of probes as bad as one useless action."
        },
        "policy": {
          "$ref": "#/$defs/ActionPolicy",
          "description": "The policy of the action. The default is `STANDARD_POLICY`."
        }
      },
      "required": [
        "price"
      ]
    },
    "Strength": {
      "enum": [
        "strong",
        "sure",
        "usual",
        "weak"
      ]
    },
    "Target": {
      "type": "object",
      "properties": {
        "host": {
          "type": "string",
          "description": "The host, in its canonical form."
        },
        "kind": {
          "$ref": "#/$defs/HostKind",
          "description": "The kind of the host."
        },
        "port": {
          "type": "number",
          "description": "The port."
        }
      },
      "required": [
        "host",
        "kind"
      ]
    },
    "VisitHost": {
      "type": "object",
      "properties": {
        "host": {
          "type": "string"
        },
        "port": {
          "type": "number",
          "description": "The port of the HTTP request. The default is the port of the scheme."
        },
        "history": {
          "$ref": "#/$defs/HostHistory",
          "description": "The facts of the last good check of the host. A first check has no history."
        }
      },
      "required": [
        "host"
      ]
    },
    "VisitInput": {
      "type": "object",
      "properties": {
        "target": {
          "$ref": "#/$defs/VisitHost"
        },
        "references": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VisitHost"
          }
        },
        "gateway": {
          "type": "string",
          "description": "The address of the default gateway, when the caller knows it. The visit sends it ICMP echo requests only."
        },
        "resolver": {
          "$ref": "#/$defs/VisitResolver",
          "description": "A name of the visit needs a resolver. Without it, the visit gives a problem for each name."
        },
        "grants": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Grant"
          },
          "description": "The grants of the scope. Each probe sends packets only to a peer in the scope."
        }
      },
      "required": [
        "target",
        "grants"
      ]
    },
    "VisitResolver": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "port": {
          "type": "number",
          "description": "The default is 53."
        }
      },
      "required": [
        "address"
      ]
    },
    "VisitStep": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "fact"
            },
            "role": {
              "enum": [
                "gateway",
                "local",
                "reference",
                "target"
              ]
            },
            "host": {
              "type": "string"
            },
            "fact": {
              "$ref": "#/$defs/Fact_V"
            }
          },
          "required": [
            "kind",
            "role",
            "host",
            "fact"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "problem"
            },
            "role": {
              "enum": [
                "gateway",
                "local",
                "reference",
                "target"
              ]
            },
            "host": {
              "type": "string"
            },
            "problem": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "role",
            "host",
            "problem"
          ]
        }
      ]
    },
    "WaitOn": {
      "enum": [
        "network",
        "resolver",
        "upstream"
      ]
    },
    "WhoisDecision": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "next": {
              "$ref": "#/$defs/WhoisRequest"
            }
          },
          "required": [
            "next"
          ]
        },
        {
          "type": "object",
          "properties": {
            "registration": {
              "$ref": "#/$defs/DomainRegistration"
            }
          },
          "required": [
            "registration"
          ]
        }
      ]
    },
    "WhoisExchange": {
      "type": "object",
      "properties": {
        "host": {
          "type": "string"
        },
        "query": {
          "type": "string"
        },
        "reply": {
          "type": "string",
          "description": "The text of the answer. An exchange with no answer has no text."
        },
        "error": {
          "type": "string",
          "description": "The error of an exchange with no answer, or of an answer that is too long."
        }
      },
      "required": [
        "host",
        "query"
      ]
    },
    "WhoisRead": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "absent"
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
              "const": "record"
            },
            "record": {
              "$ref": "#/$defs/WhoisRecord"
            }
          },
          "required": [
            "kind",
            "record"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "unknown"
            }
          },
          "required": [
            "kind"
          ]
        }
      ]
    },
    "WhoisRecord": {
      "type": "object",
      "properties": {
        "domain": {
          "type": "string",
          "description": "The domain of the record, in lower case."
        },
        "registrar": {
          "type": "string"
        },
        "registered": {
          "type": "string"
        },
        "expires": {
          "type": "string"
        },
        "nameservers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The name servers, in lower case, with no final dot, each one time, in order."
        }
      },
      "required": [
        "nameservers"
      ]
    },
    "WhoisRequest": {
      "type": "object",
      "properties": {
        "host": {
          "type": "string",
          "description": "The host of the WHOIS server. The port keeps one pace for each host."
        },
        "query": {
          "type": "string",
          "description": "The text of the query, with no line end."
        },
        "what": {
          "type": "string",
          "description": "What the query asks for, in plain words, for example `the registration of example.edu`."
        }
      },
      "required": [
        "host",
        "query",
        "what"
      ]
    },
    "WhoisState": {
      "type": "object",
      "properties": {
        "find": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (host: string, query: string) => WhoisExchange | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: host, query.",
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
              "host",
              "query"
            ],
            "inputs": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "output": {
              "$ref": "#/$defs/WhoisExchange"
            },
            "undefinedForNull": true
          }
        },
        "servers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set"
        }
      },
      "required": [
        "find",
        "servers"
      ]
    },
    "WifiChange": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "channel",
            "drop",
            "join",
            "network",
            "roam"
          ]
        },
        "at": {
          "type": "number",
          "description": "The start time of the fact that shows the change, in milliseconds of the clock of the runner."
        },
        "fact": {
          "type": "string",
          "description": "The id of the fact that shows the change."
        }
      },
      "required": [
        "kind",
        "at",
        "fact"
      ]
    },
    "WifiChanges": {
      "type": "object",
      "properties": {
        "interface": {
          "type": "string"
        },
        "samples": {
          "type": "number",
          "description": "The number of facts of the interface."
        },
        "changes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WifiChange"
          },
          "description": "The changes, in the order of time."
        },
        "counts": {
          "type": "object",
          "properties": {
            "roam": {
              "type": "number"
            },
            "network": {
              "type": "number"
            },
            "channel": {
              "type": "number"
            },
            "drop": {
              "type": "number"
            },
            "join": {
              "type": "number"
            }
          },
          "required": [
            "roam",
            "network",
            "channel",
            "drop",
            "join"
          ],
          "description": "The number of each kind of change."
        },
        "signal": {
          "$ref": "#/$defs/WifiSignalSummary",
          "description": "The summary of the signal. A series with no connected fact that has a signal does not have it."
        }
      },
      "required": [
        "interface",
        "samples",
        "changes",
        "counts"
      ]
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
    "WifiSignalSummary": {
      "type": "object",
      "properties": {
        "samples": {
          "type": "number"
        },
        "minDbm": {
          "type": "number"
        },
        "medianDbm": {
          "type": "number"
        },
        "maxDbm": {
          "type": "number"
        },
        "snrDb": {
          "type": "number",
          "description": "The median of the signal-to-noise ratio, in dB. It uses only the facts with a level of the noise. Windows gives no level of the noise."
        }
      },
      "required": [
        "samples",
        "minDbm",
        "medianDbm",
        "maxDbm"
      ]
    },
    "ZoneAnswer": {
      "type": "object",
      "properties": {
        "outcome": {
          "enum": [
            "error",
            "nodata",
            "nxdomain",
            "ok",
            "refused",
            "servfail",
            "timeout",
            "unreachable"
          ],
          "description": "The outcome of the query. A port gives `nodata` for an answer with no record of the type, also when the answer has only a CNAME record."
        },
        "soa": {
          "$ref": "#/$defs/SoaRecord",
          "description": "The SOA record of the outcome `ok` of a query of the type `SOA`."
        },
        "names": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the outcome `ok` of a query of the type `NS` or `CNAME`."
        },
        "code": {
          "type": "string",
          "description": "The error code of a query with no records, for example `ENOTFOUND`."
        }
      },
      "required": [
        "outcome"
      ]
    },
    "ZoneDecision": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "next": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string"
                },
                "type": {
                  "$ref": "#/$defs/ZoneRecordType"
                }
              },
              "required": [
                "name",
                "type"
              ]
            }
          },
          "required": [
            "next"
          ]
        },
        {
          "type": "object",
          "properties": {
            "zone": {
              "$ref": "#/$defs/NameZone"
            }
          },
          "required": [
            "zone"
          ]
        }
      ]
    },
    "ZoneRecordType": {
      "enum": [
        "CNAME",
        "NS",
        "SOA"
      ]
    },
    "ZoneStep": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "type": {
          "$ref": "#/$defs/ZoneRecordType"
        },
        "answer": {
          "$ref": "#/$defs/ZoneAnswer"
        },
        "error": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "type"
      ]
    }
  },
  "procedures": [
    {
      "name": "ackSamples",
      "path": [
        "netdiag",
        "ackSamples"
      ],
      "description": "This function gives the RTT samples of a capture for RFC 6298, in the order of the capture. Each sample is the time `ackRttMs` of an ACK from the remote host.",
      "params": [
        "capture"
      ],
      "input": {
        "type": "object",
        "properties": {
          "capture": {
            "$ref": "#/$defs/PathCapture"
          }
        },
        "required": [
          "capture"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "actionCost",
      "path": [
        "netdiag",
        "actionCost"
      ],
      "description": "This function gives the cost of the action kind `kind` for the variants of a rule, with the costs of a policy. A kind that is not harmful and not `none` costs `costs.needless` when the action of the rule is `none`, and `costs.useless` for other rules.",
      "params": [
        "catalog",
        "rule",
        "kind",
        "costs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "rule": {
            "$ref": "#/$defs/ActionRule"
          },
          "kind": {
            "$ref": "#/$defs/ActionKind"
          },
          "costs": {
            "$ref": "#/$defs/ActionCosts"
          }
        },
        "required": [
          "catalog",
          "rule",
          "kind",
          "costs"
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
      "name": "addressBytes",
      "path": [
        "netdiag",
        "addressBytes"
      ],
      "description": "This function gives the bytes of the canonical form of an IP address. It gives 4 bytes for IPv4, 16 for IPv6, or `undefined` for a text that is not an address. Thus a mapped IPv4 address gives 4 bytes. The zone of an IPv6 address does not change the bytes.",
      "params": [
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "address": {
            "type": "string"
          }
        },
        "required": [
          "address"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "number"
            }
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
      "name": "addressClass",
      "path": [
        "netdiag",
        "addressClass"
      ],
      "description": "This function gives the class of an IP address, or `undefined` for a text that is not an IP address.",
      "params": [
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "address": {
            "type": "string"
          }
        },
        "required": [
          "address"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "benchmarking",
          "documentation",
          "link-local",
          "loopback",
          "multicast",
          "private",
          "public",
          "reserved",
          "shared",
          "unique-local",
          "unspecified",
          null
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "addressFamily",
      "path": [
        "netdiag",
        "addressFamily"
      ],
      "description": "This function gives the family of an IP address, or `undefined` for a text that is not an IP address.",
      "params": [
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "address": {
            "type": "string"
          }
        },
        "required": [
          "address"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "ipv4",
          "ipv6",
          null
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "addressKind",
      "path": [
        "netdiag",
        "addressKind"
      ],
      "description": "This function tells if the internet routes to an address. A `private` address is unspecified, loopback, private, shared, link-local or unique-local. Each other address is `public`, also an address for documentation.",
      "params": [
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "address": {
            "type": "string"
          }
        },
        "required": [
          "address"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "private",
          "public",
          null
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "alikeBand",
      "path": [
        "netdiag",
        "alikeBand"
      ],
      "description": "This function gives the extremes of the distances around the truths of the records. A record with no margin does not count. Causes with the same facts have the distance 0, so a record with an alike set counts also at the distance 0.",
      "params": [
        "records"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LabRecord"
            }
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AlikeBand"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "alikeCauses",
      "path": [
        "netdiag",
        "alikeCauses"
      ],
      "description": "This function gives the causes of a diagnosis that the read probes cannot tell from `cause`, from the most probable. Each has a distance of `epsilon` or less from `cause` (refer to `alikeDistance`).",
      "params": [
        "catalog",
        "diagnosis",
        "cause",
        "epsilon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "cause": {
            "type": "string"
          },
          "epsilon": {
            "type": "number"
          }
        },
        "required": [
          "catalog",
          "diagnosis",
          "cause"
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
      "name": "alikeDistance",
      "path": [
        "netdiag",
        "alikeDistance"
      ],
      "description": "This function gives the distance of two causes for the probes that a diagnosis read. The likeliest variant of each cause gives a probability to each value of each read feature. The distance is the largest difference of the natural logarithms of these probabilities.",
      "params": [
        "catalog",
        "diagnosis",
        "first",
        "second"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "first": {
            "type": "string"
          },
          "second": {
            "type": "string"
          }
        },
        "required": [
          "catalog",
          "diagnosis",
          "first",
          "second"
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
      "name": "alikeMargin",
      "path": [
        "netdiag",
        "alikeMargin"
      ],
      "description": "This function gives the distances around `cause` (refer to `alikeDistance`): the largest distance of an alike cause, and the smallest distance of the other causes. It gives `undefined` for a cause that is not in the diagnosis, or that has the probability 0. A bound below 0 is a `RangeError`.",
      "params": [
        "catalog",
        "diagnosis",
        "cause",
        "epsilon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "cause": {
            "type": "string"
          },
          "epsilon": {
            "type": "number"
          }
        },
        "required": [
          "catalog",
          "diagnosis",
          "cause"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/AlikeMargin"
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
      "name": "bandProblems",
      "path": [
        "netdiag",
        "bandProblems"
      ],
      "description": "This function gives the problems of a band: an alike cause above `epsilon / margin`, or another cause below `epsilon * margin`. With such a cause, a small change of the catalog can change an alike set silently.",
      "params": [
        "band",
        "epsilon",
        "margin"
      ],
      "input": {
        "type": "object",
        "properties": {
          "band": {
            "$ref": "#/$defs/AlikeBand"
          },
          "epsilon": {
            "type": "number"
          },
          "margin": {
            "type": "number"
          }
        },
        "required": [
          "band"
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
      "name": "bandwidthOf",
      "path": [
        "netdiag",
        "bandwidthOf"
      ],
      "description": "This function gives the median of the estimates of the packet pairs of a capture. Cross traffic makes a gap larger, and the compression of ACKs makes a gap smaller. The median keeps the middle. A capture with no pair has no estimate.",
      "params": [
        "capture"
      ],
      "input": {
        "type": "object",
        "properties": {
          "capture": {
            "$ref": "#/$defs/PathCapture"
          }
        },
        "required": [
          "capture"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/BandwidthEstimate"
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
      "name": "binOf",
      "path": [
        "netdiag",
        "binOf"
      ],
      "description": "This function gives the value of the first bin that holds `x`.",
      "params": [
        "bins",
        "x"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bins": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Bin"
            }
          },
          "x": {
            "type": "number"
          }
        },
        "required": [
          "bins",
          "x"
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
      "name": "canonicalAddress",
      "path": [
        "netdiag",
        "canonicalAddress"
      ],
      "description": "This function gives the canonical form of an address: no spaces, no brackets, lower case, and IPv4 for a mapped IPv4 address.",
      "params": [
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "address": {
            "type": "string"
          }
        },
        "required": [
          "address"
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
      "name": "canonicalHost",
      "path": [
        "netdiag",
        "canonicalHost"
      ],
      "description": "This function gives the canonical form of a host: lower case, with no final dot and no brackets.",
      "params": [
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "host": {
            "type": "string"
          }
        },
        "required": [
          "host"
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
      "name": "causeVariants",
      "path": [
        "netdiag",
        "causeVariants"
      ],
      "description": "This function gives the variants of a cause: one for each reach and each degree of a fault, or the cause itself. The choice of the next probe and `predictive` use them.",
      "params": [
        "cause"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cause": {
            "$ref": "#/$defs/Cause"
          }
        },
        "required": [
          "cause"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CauseVariant"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "certProblem",
      "path": [
        "netdiag",
        "certProblem"
      ],
      "description": "This function maps the authorization error of a TLS socket to the problem of the certificate.",
      "params": [
        "code"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string"
          }
        },
        "required": [
          "code"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "expired",
          "name",
          "not-yet-valid",
          "other",
          "revoked",
          "untrusted"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkActions",
      "path": [
        "netdiag",
        "checkActions"
      ],
      "description": "This function gives the problems of a list of rules for a catalog. An empty list tells that the rules are correct.",
      "params": [
        "catalog",
        "rules"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ActionRule"
            }
          }
        },
        "required": [
          "catalog",
          "rules"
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
      "name": "checkPolicy",
      "path": [
        "netdiag",
        "checkPolicy"
      ],
      "description": "This function gives the problems of a policy. An empty list tells that the policy is correct.",
      "params": [
        "policy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/ActionPolicy"
          }
        },
        "required": [
          "policy"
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
      "name": "chooseAction",
      "path": [
        "netdiag",
        "chooseAction"
      ],
      "description": "This function chooses the action for a diagnosis: the kind with the least expected cost.",
      "params": [
        "catalog",
        "diagnosis",
        "rules",
        "policy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ActionRule"
            }
          },
          "policy": {
            "$ref": "#/$defs/ActionPolicy"
          }
        },
        "required": [
          "catalog",
          "diagnosis",
          "rules"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ActionChoice"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chooseByCost",
      "path": [
        "netdiag",
        "chooseByCost"
      ],
      "description": "This function chooses the kind with the least expected cost for variants with their rules, as `chooseAction` does.",
      "params": [
        "catalog",
        "variants",
        "costs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "variants": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RuledVariant"
            }
          },
          "costs": {
            "$ref": "#/$defs/ActionCosts"
          }
        },
        "required": [
          "catalog",
          "variants",
          "costs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ActionChoice"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chooseStep",
      "path": [
        "netdiag",
        "chooseStep"
      ],
      "description": "This function chooses between a probe and an action, by the least expected cost.",
      "params": [
        "catalog",
        "diagnosis",
        "rules",
        "candidates",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ActionRule"
            }
          },
          "candidates": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Candidate"
            }
          },
          "options": {
            "$ref": "#/$defs/StepOptions"
          }
        },
        "required": [
          "catalog",
          "diagnosis",
          "rules",
          "candidates",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Step"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cidrContains",
      "path": [
        "netdiag",
        "cidrContains"
      ],
      "description": "This function tells if an address is in a CIDR range.",
      "params": [
        "cidr",
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cidr": {
            "$ref": "#/$defs/Cidr"
          },
          "address": {
            "type": "string"
          }
        },
        "required": [
          "cidr",
          "address"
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
      "name": "connectOutcome",
      "path": [
        "netdiag",
        "connectOutcome"
      ],
      "description": "This function maps an error code of a TCP connect to its outcome.",
      "params": [
        "code"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string"
          }
        },
        "required": [
          "code"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "connected",
          "error",
          "refused",
          "reset",
          "timeout",
          "unreachable"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decideScope",
      "path": [
        "netdiag",
        "decideScope"
      ],
      "description": "This function decides if an active probe can send packets to a peer.",
      "params": [
        "scope",
        "peer",
        "ledger"
      ],
      "input": {
        "type": "object",
        "properties": {
          "scope": {
            "$ref": "#/$defs/Scope"
          },
          "peer": {
            "$ref": "#/$defs/Target"
          },
          "ledger": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "array",
                  "items": {
                    "type": "number"
                  },
                  "x-procedures-codec": "set"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "scope",
          "peer"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ScopeDecision"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decideWhois",
      "path": [
        "netdiag",
        "decideWhois"
      ],
      "description": "This function gives the next query of the walk of a name, or the fact of the walk. It is pure: the probe uses it before each query, and the parse of the raw output uses it again with all the exchanges.",
      "params": [
        "name",
        "state"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "state": {
            "$ref": "#/$defs/WhoisState"
          }
        },
        "required": [
          "name",
          "state"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WhoisDecision"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decideZone",
      "path": [
        "netdiag",
        "decideZone"
      ],
      "description": "This function gives the next query of the walk of a name, or the fact of the walk. It is pure: the probe uses it after each answer, and the parse of the raw output uses it again with all the steps.",
      "params": [
        "name",
        "steps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ZoneStep"
            }
          }
        },
        "required": [
          "name",
          "steps"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ZoneDecision"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "defineFactKind",
      "path": [
        "netdiag",
        "defineFactKind"
      ],
      "description": "This function makes a fact kind. The name has lower-case words with dots, for example `tls.handshake`.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/netdiag#FactKind. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/netdiag#FactKind"
              },
              {
                "$ref": "#/$defs/FactKind_V"
              }
            ]
          }
        },
        "required": [
          "spec"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/netdiag#FactKind. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/netdiag#FactKind"
      },
      "generics": [
        "V"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "delayMetrics",
      "path": [
        "netdiag",
        "delayMetrics"
      ],
      "description": "This function gives the summary of a list of delays. An empty list, or a list with a value that is not finite, has no summary.",
      "params": [
        "delaysMs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "delaysMs": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "delaysMs"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/DelayMetrics"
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
      "name": "describeOutcome",
      "path": [
        "netdiag",
        "describeOutcome"
      ],
      "description": "This function gives the outcome of a probe run in plain words.",
      "params": [
        "outcome"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outcome": {
            "$ref": "#/$defs/ProbeOutcome_unknown"
          }
        },
        "required": [
          "outcome"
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
      "name": "diagnose",
      "path": [
        "netdiag",
        "diagnose"
      ],
      "description": "This function gives the probability of each hypothesis from the evidence, with the rule of Bayes.",
      "params": [
        "catalog",
        "evidence"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "evidence": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Evidence"
            }
          }
        },
        "required": [
          "catalog",
          "evidence"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Diagnosis"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dnsBootstrapOf",
      "path": [
        "netdiag",
        "dnsBootstrapOf"
      ],
      "description": "This function gives the bootstrap from its exchange, or the reason that it is not usable.",
      "params": [
        "exchange"
      ],
      "input": {
        "type": "object",
        "properties": {
          "exchange": {
            "$ref": "#/$defs/RdapExchange"
          }
        },
        "required": [
          "exchange"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "$ref": "#/$defs/DnsBootstrap"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dnsOutcome",
      "path": [
        "netdiag",
        "dnsOutcome"
      ],
      "description": "This function maps an error code of a DNS query to its outcome.",
      "params": [
        "code"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string"
          }
        },
        "required": [
          "code"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "error",
          "nodata",
          "nxdomain",
          "ok",
          "refused",
          "servfail",
          "timeout",
          "unreachable"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dnsServiceFor",
      "path": [
        "netdiag",
        "dnsServiceFor"
      ],
      "description": "This function gives the service of the longest entry that holds the name. It gives `undefined` when no entry holds the name.",
      "params": [
        "bootstrap",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bootstrap": {
            "$ref": "#/$defs/DnsBootstrap"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "bootstrap",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/DnsServiceMatch"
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
      "name": "echoMetrics",
      "path": [
        "netdiag",
        "echoMetrics"
      ],
      "description": "This function gives the metrics of an `icmp.echo` fact: the loss of the round trip and the summary of the round-trip times.",
      "params": [
        "echo"
      ],
      "input": {
        "type": "object",
        "properties": {
          "echo": {
            "$ref": "#/$defs/IcmpEcho"
          }
        },
        "required": [
          "echo"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EchoMetrics"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "estimateAttributes",
      "path": [
        "netdiag",
        "estimateAttributes"
      ],
      "description": "This function gives the attributes of an estimate: the probe, the role of the host and the family of the address. No attribute names a host, because a target can be the name of a private host. Thus each metric also has few series.",
      "params": [
        "estimate",
        "role"
      ],
      "input": {
        "type": "object",
        "properties": {
          "estimate": {
            "$ref": "#/$defs/Estimate"
          },
          "role": {
            "enum": [
              "gateway",
              "local",
              "reference",
              "target"
            ]
          }
        },
        "required": [
          "estimate"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Attributes"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "estimatesOf",
      "path": [
        "netdiag",
        "estimatesOf"
      ],
      "description": "This function gives the estimates of a fact.",
      "params": [
        "fact"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fact": {
            "$ref": "#/$defs/Fact_V"
          }
        },
        "required": [
          "fact"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Estimate"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "expand",
      "path": [
        "netdiag",
        "expand"
      ],
      "description": "This function gives the full distribution of a prediction, or the problems of the prediction.",
      "params": [
        "feature",
        "prediction"
      ],
      "input": {
        "type": "object",
        "properties": {
          "feature": {
            "$ref": "#/$defs/Feature"
          },
          "prediction": {
            "$ref": "#/$defs/Prediction"
          }
        },
        "required": [
          "feature",
          "prediction"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Readonly_Record_string_number_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "explain",
      "path": [
        "netdiag",
        "explain"
      ],
      "description": "This function tells why the model prefers one hypothesis to a second hypothesis.",
      "params": [
        "catalog",
        "evidence",
        "hypothesis",
        "versus"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "evidence": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Evidence"
            }
          },
          "hypothesis": {
            "type": "string"
          },
          "versus": {
            "type": "string"
          }
        },
        "required": [
          "catalog",
          "evidence",
          "hypothesis"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Contribution"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "factsOf",
      "path": [
        "netdiag",
        "factsOf"
      ],
      "description": "This function gives the facts of one kind, in their order.",
      "params": [
        "kind",
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/netdiag#FactKind. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/netdiag#FactKind"
              },
              {
                "$ref": "#/$defs/FactKind_V"
              }
            ]
          },
          "facts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Fact_V"
            }
          }
        },
        "required": [
          "kind",
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Fact_V"
        }
      },
      "generics": [
        "V"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "featuresOf",
      "path": [
        "netdiag",
        "featuresOf"
      ],
      "description": "This function gives the features that the facts of some kinds can give together, in the order of `FEATURE_SOURCES`. The choice of the next probe uses it: a probe gives the facts of its kinds.",
      "params": [
        "kinds",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kinds": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "options": {
            "$ref": "#/$defs/FeaturesOptions"
          }
        },
        "required": [
          "kinds"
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
      "name": "formatCidr",
      "path": [
        "netdiag",
        "formatCidr"
      ],
      "description": "This function gives the text of a CIDR range.",
      "params": [
        "cidr"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cidr": {
            "$ref": "#/$defs/Cidr"
          }
        },
        "required": [
          "cidr"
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
      "name": "formatTarget",
      "path": [
        "netdiag",
        "formatTarget"
      ],
      "description": "This function gives the text of a target: `host`, `host:port`, or `[address]:port` for an IPv6 address.",
      "params": [
        "t"
      ],
      "input": {
        "type": "object",
        "properties": {
          "t": {
            "$ref": "#/$defs/Target"
          }
        },
        "required": [
          "t"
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
      "name": "grantProblems",
      "path": [
        "netdiag",
        "grantProblems"
      ],
      "description": "This function gives the problems of a grant, or an empty list for a correct grant.",
      "params": [
        "grant"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grant": {
            "$ref": "#/$defs/Grant"
          }
        },
        "required": [
          "grant"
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
      "name": "handshakeOutcome",
      "path": [
        "netdiag",
        "handshakeOutcome"
      ],
      "description": "This function maps an error of a TLS handshake to its outcome.",
      "params": [
        "thrown",
        "expired"
      ],
      "input": {
        "type": "object",
        "properties": {
          "thrown": {},
          "expired": {
            "type": "boolean"
          }
        },
        "required": [
          "thrown",
          "expired"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "alert",
          "cert-error",
          "closed",
          "error",
          "not-tls",
          "ok",
          "reset",
          "timeout"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "harmOf",
      "path": [
        "netdiag",
        "harmOf"
      ],
      "description": "This function gives the kinds of action that are harmful for the variants of a rule, when the rule names none.",
      "params": [
        "catalog",
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "rule": {
            "$ref": "#/$defs/ActionRule"
          }
        },
        "required": [
          "catalog",
          "rule"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ActionKind"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "harmfulOf",
      "path": [
        "netdiag",
        "harmfulOf"
      ],
      "description": "This function gives the kinds of action that are harmful for the variants of a rule: its own list, or `harmOf`.",
      "params": [
        "catalog",
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "rule": {
            "$ref": "#/$defs/ActionRule"
          }
        },
        "required": [
          "catalog",
          "rule"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ActionKind"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "historyOf",
      "path": [
        "netdiag",
        "historyOf"
      ],
      "description": "This function gives the history of each host of the steps of a visit, for the hosts of the roles `target` and `reference`. Give it only the steps of a good check: a check with the diagnosis `none`.",
      "params": [
        "steps",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/VisitStep"
            }
          },
          "options": {
            "$ref": "#/$defs/HistoryOptions"
          }
        },
        "required": [
          "steps",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/HostHistory"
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
      "name": "hostKind",
      "path": [
        "netdiag",
        "hostKind"
      ],
      "description": "This function gives the kind of a host in its canonical form.",
      "params": [
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "host": {
            "type": "string"
          }
        },
        "required": [
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HostKind"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "identitiesOf",
      "path": [
        "netdiag",
        "identitiesOf"
      ],
      "description": "This function gives the identities of the certificates that are valid for a name: the name, then the wildcard of its parent. The parent of a name with two labels is a top-level domain, so such a name has no wildcard.",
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
      "name": "interfaceOf",
      "path": [
        "netdiag",
        "interfaceOf"
      ],
      "description": "This function gives the interface that has the gateway in its network, or `undefined`. A gateway with a zone, for example `fe80::1%eth0`, is on the interface of its zone.",
      "params": [
        "interfaces",
        "gateway"
      ],
      "input": {
        "type": "object",
        "properties": {
          "interfaces": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LinkInterface"
            }
          },
          "gateway": {
            "type": "string"
          }
        },
        "required": [
          "interfaces",
          "gateway"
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
      "name": "ipVersion",
      "path": [
        "netdiag",
        "ipVersion"
      ],
      "description": "This function gives the version of an IP address: 4, 6, or 0 for a text that is not an IP address. It gives the value of `isIP` of `node:net` with no module of Node. It does not trim the text or remove brackets.",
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
        "enum": [
          0,
          4,
          6
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ipdv",
      "path": [
        "netdiag",
        "ipdv"
      ],
      "description": "This function gives the IP packet delay variation (IPDV) of RFC 3393 for each two packets in sequence. The IPDV of a pair is the delay of the second packet less the delay of the first.",
      "params": [
        "delaysMs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "delaysMs": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "delaysMs"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isFactOf",
      "path": [
        "netdiag",
        "isFactOf"
      ],
      "description": "This function tells if a fact is of a kind, and if its value passes the check of the kind.",
      "params": [
        "kind",
        "fact"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/netdiag#FactKind. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/netdiag#FactKind"
              },
              {
                "$ref": "#/$defs/FactKind_V"
              }
            ]
          },
          "fact": {
            "$ref": "#/$defs/Fact_V"
          }
        },
        "required": [
          "kind",
          "fact"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "V"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "isLayer",
      "path": [
        "netdiag",
        "isLayer"
      ],
      "description": "This function tells if a value is the name of a layer.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isLocalName",
      "path": [
        "netdiag",
        "isLocalName"
      ],
      "description": "This function tells if a name is a local name: a name with one label, or a name with a local suffix.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "kindProbabilities",
      "path": [
        "netdiag",
        "kindProbabilities"
      ],
      "description": "This function gives the probability of each kind of action of variants: the sum of the probabilities of the variants whose rule has that kind. A kind with no variant has no entry. Each probability stops at 1, because a sum can pass 1 by a rounding error of the last bit.",
      "params": [
        "variants"
      ],
      "input": {
        "type": "object",
        "properties": {
          "variants": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RuledVariant"
            }
          }
        },
        "required": [
          "variants"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "none": {
            "type": "number"
          },
          "retry": {
            "type": "number"
          },
          "back-off": {
            "type": "number"
          },
          "change-path": {
            "type": "number"
          },
          "change-copy": {
            "type": "number"
          },
          "wait-network": {
            "type": "number"
          },
          "stop": {
            "type": "number"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "labBars",
      "path": [
        "netdiag",
        "labBars"
      ],
      "description": "This function gives the bars of the gate from the scores of the runs of one lab.",
      "params": [
        "scores",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "scores": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LabRecalls"
            }
          },
          "options": {
            "$ref": "#/$defs/LabBarsOptions"
          }
        },
        "required": [
          "scores"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Readonly_Record_string_number_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "labGate",
      "path": [
        "netdiag",
        "labGate"
      ],
      "description": "This function holds the recall of each hypothesis with a bar. A hypothesis passes when the lower end of its recall interval is the bar or more. A bar for a hypothesis that is not in the score is an error.",
      "params": [
        "score",
        "bars"
      ],
      "input": {
        "type": "object",
        "properties": {
          "score": {
            "$ref": "#/$defs/LabRecalls"
          },
          "bars": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          }
        },
        "required": [
          "score",
          "bars"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_LabGate_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "labRecordOf",
      "path": [
        "netdiag",
        "labRecordOf"
      ],
      "description": "This function makes the record of one run of a lab case. The truth must be a hypothesis of the catalog, and the diagnosis must have a cause. The record gets the alike causes of the truth and the distances around the truth: the results of `alikeCauses` and `alikeMargin` with the bound `epsilon`.",
      "params": [
        "catalog",
        "caseId",
        "truth",
        "diagnosis",
        "epsilon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "caseId": {
            "type": "string"
          },
          "truth": {
            "type": "string"
          },
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "epsilon": {
            "type": "number"
          }
        },
        "required": [
          "catalog",
          "caseId",
          "truth",
          "diagnosis"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_LabRecord_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "largePacketsLost",
      "path": [
        "netdiag",
        "largePacketsLost"
      ],
      "description": "This function tells if the facts of an HTTP request show a path that drops large packets. The sign is a TCP connect that connected, then a TLS handshake or an HTTP response that timed out.",
      "params": [
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "facts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Fact_V"
            }
          }
        },
        "required": [
          "facts"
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
      "name": "layerRank",
      "path": [
        "netdiag",
        "layerRank"
      ],
      "description": "This function gives the position of a layer in `LAYERS`. The bottom layer `link` has the position 0.",
      "params": [
        "layer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layer": {
            "enum": [
              "dns",
              "http",
              "ip",
              "link",
              "path",
              "route",
              "tcp",
              "tls",
              "wifi"
            ]
          }
        },
        "required": [
          "layer"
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
      "name": "linkStateOf",
      "path": [
        "netdiag",
        "linkStateOf"
      ],
      "description": "This function gives the link state of the interfaces that are up, to a gateway or to any network.",
      "params": [
        "interfaces",
        "gateway"
      ],
      "input": {
        "type": "object",
        "properties": {
          "interfaces": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LinkInterface"
            }
          },
          "gateway": {
            "type": "string"
          }
        },
        "required": [
          "interfaces"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LinkState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lookupGrants",
      "path": [
        "netdiag",
        "lookupGrants"
      ],
      "description": "This function gives the grants by name of each host that the lookups reach. The hosts are the bootstrap host of IANA, each registry of `RDAP_REGISTRIES` and each zone of `CYMRU_ZONES`. The text `reason` ends the note of each grant.",
      "params": [
        "reason"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reason": {
            "type": "string"
          }
        },
        "required": [
          "reason"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HostGrant"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lossNetworks",
      "path": [
        "netdiag",
        "lossNetworks"
      ],
      "description": "This function puts the hops of a loss start in their networks, from the owners and the origins of the hops. Two next hops in one network go in one item.",
      "params": [
        "start",
        "owners",
        "origins"
      ],
      "input": {
        "type": "object",
        "properties": {
          "start": {
            "$ref": "#/$defs/LossStart"
          },
          "owners": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathOwner"
            }
          },
          "origins": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathOrigin"
            }
          }
        },
        "required": [
          "start",
          "owners"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/LossNetwork"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lossOf",
      "path": [
        "netdiag",
        "lossOf"
      ],
      "description": "This function gives the loss of a stream: the mean of the loss of each packet, as RFC 7680 tells. The counts are whole numbers. A stream with no packet, or with more packets received than sent, has no estimate.",
      "params": [
        "sent",
        "received"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sent": {
            "type": "number"
          },
          "received": {
            "type": "number"
          }
        },
        "required": [
          "sent",
          "received"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/LossEstimate"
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
      "name": "lossOrigins",
      "path": [
        "netdiag",
        "lossOrigins"
      ],
      "description": "This function gives the start of the loss of each fact `path.report` with a loss at the destination. The facts `path.owner` and `path.origin` give the networks of the hops. Without these facts, each hop is a network of its own.",
      "params": [
        "facts",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "facts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Fact_V"
            }
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/LossOrigin"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lossStart",
      "path": [
        "netdiag",
        "lossStart"
      ],
      "description": "This function gives the part of the path of a report of `mtr` where the loss to the destination starts. It gives `undefined` when the report did not reach the destination, or when the destination has no loss.",
      "params": [
        "report",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "report": {
            "$ref": "#/$defs/PathReport"
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "report"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/LossStart"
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
      "name": "mtuOf",
      "path": [
        "netdiag",
        "mtuOf"
      ],
      "description": "This function gives the value of a fact `path.mtu` from the tries of a search.",
      "params": [
        "address",
        "tries",
        "bounds"
      ],
      "input": {
        "type": "object",
        "properties": {
          "address": {
            "type": "string"
          },
          "tries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MtuTry"
            }
          },
          "bounds": {
            "$ref": "#/$defs/MtuBounds"
          }
        },
        "required": [
          "address",
          "tries",
          "bounds"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PathMtu"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nameRecords",
      "path": [
        "netdiag",
        "nameRecords"
      ],
      "description": "This function gives the parts of each name from the facts of a lookup. It is pure. It follows the alias of each zone fact, `MAX_ZONE_NAMES` steps or fewer, and stops at a name that it has seen.",
      "params": [
        "names",
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "names": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "facts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Fact_V"
            }
          }
        },
        "required": [
          "names",
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/NameRecord"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "namedGrant",
      "path": [
        "netdiag",
        "namedGrant"
      ],
      "description": "This function gives the grant for a target that the user names. A name gets a host grant. An IP address gets a range grant of one address.",
      "params": [
        "t",
        "note"
      ],
      "input": {
        "type": "object",
        "properties": {
          "t": {
            "$ref": "#/$defs/Target"
          },
          "note": {
            "type": "string"
          }
        },
        "required": [
          "t"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Grant"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nextMtuSize",
      "path": [
        "netdiag",
        "nextMtuSize"
      ],
      "description": "This function gives the next size of a search for the MTU, or `undefined` when the search ends.",
      "params": [
        "tries",
        "bounds"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MtuTry"
            }
          },
          "bounds": {
            "$ref": "#/$defs/MtuBounds"
          }
        },
        "required": [
          "tries",
          "bounds"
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
      "name": "originQuery",
      "path": [
        "netdiag",
        "originQuery"
      ],
      "description": "This function gives the name of the TXT query of the origin of an address.",
      "params": [
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "address": {
            "type": "string"
          }
        },
        "required": [
          "address"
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
      "name": "packetPairs",
      "path": [
        "netdiag",
        "packetPairs"
      ],
      "description": "This function gives one estimate of the capacity of the narrowest link for each packet pair of a capture. The estimates are in bits per second, in the order of the capture.",
      "params": [
        "capture"
      ],
      "input": {
        "type": "object",
        "properties": {
          "capture": {
            "$ref": "#/$defs/PathCapture"
          }
        },
        "required": [
          "capture"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseCidr",
      "path": [
        "netdiag",
        "parseCidr"
      ],
      "description": "This function gives the CIDR range of a text, for example `192.0.2.0/24` or `2001:db8::/32`. An address alone is a range of one address.",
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
        "$ref": "#/$defs/Result_Cidr_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseTarget",
      "path": [
        "netdiag",
        "parseTarget"
      ],
      "description": "This function reads a target from the text that a user gives.",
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
        "$ref": "#/$defs/Result_Target_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pdv",
      "path": [
        "netdiag",
        "pdv"
      ],
      "description": "This function gives the packet delay variation of RFC 5481 for each packet: its delay less the smallest delay of the list.",
      "params": [
        "delaysMs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "delaysMs": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "delaysMs"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "predictive",
      "path": [
        "netdiag",
        "predictive"
      ],
      "description": "This function gives the probability of each value of the next observation of a feature, from the probabilities of the causes. For a feature with a concentration, the earlier observations of the feature and role change it.",
      "params": [
        "catalog",
        "diagnosis",
        "feature",
        "primary"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "feature": {
            "type": "string"
          },
          "primary": {
            "type": "boolean"
          }
        },
        "required": [
          "catalog",
          "diagnosis",
          "feature",
          "primary"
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
      "name": "probeBytes",
      "path": [
        "netdiag",
        "probeBytes"
      ],
      "description": "This function gives the bytes that a probe can move, as a high estimate from its input. The adapter takes them from the budget before the probe starts.",
      "params": [
        "id",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "input": {}
        },
        "required": [
          "id",
          "input"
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
      "name": "rankProbes",
      "path": [
        "netdiag",
        "rankProbes"
      ],
      "description": "This function gives the candidates from the largest expected information gain over the causes of a diagnosis. The first candidate is the next probe.",
      "params": [
        "catalog",
        "diagnosis",
        "candidates",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "candidates": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Candidate"
            }
          },
          "options": {
            "$ref": "#/$defs/RankOptions"
          }
        },
        "required": [
          "catalog",
          "diagnosis",
          "candidates"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ProbeChoice"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readBootstrap",
      "path": [
        "netdiag",
        "readBootstrap"
      ],
      "description": "This function reads a bootstrap file of IANA for one family of addresses. Each service of the file is a pair: a list of CIDR ranges and a list of base URLs. The function refuses a file with a range of the other family.",
      "params": [
        "text",
        "family"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "family": {
            "$ref": "#/$defs/AddressFamily"
          }
        },
        "required": [
          "text",
          "family"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_RdapBootstrap_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readDnsBootstrap",
      "path": [
        "netdiag",
        "readDnsBootstrap"
      ],
      "description": "This function reads the bootstrap file of IANA for the domain names. Each service of the file is a pair: a list of entries and a list of base URLs.",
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
        "$ref": "#/$defs/Result_DnsBootstrap_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readDomain",
      "path": [
        "netdiag",
        "readDomain"
      ],
      "description": "This function reads the RDAP object of a domain (RFC 9083, section 5.3). The object has the class `domain` and an LDH name. The registrar is the entity with the role `registrar`. Each other field is optional.",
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
        "$ref": "#/$defs/Result_RegisteredDomain_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readEvidence",
      "path": [
        "netdiag",
        "readEvidence"
      ],
      "description": "This function changes facts into evidence for the model.",
      "params": [
        "facts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "facts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Fact_V"
            }
          },
          "options": {
            "$ref": "#/$defs/ReadOptions"
          }
        },
        "required": [
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Reading"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readFact",
      "path": [
        "netdiag",
        "readFact"
      ],
      "description": "This function reads a fact of a record, for example a fact of a JSON report, and checks it.",
      "params": [
        "value",
        "kinds"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "kinds": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FactKind_unknown"
            }
          }
        },
        "required": [
          "value",
          "kinds"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Fact_unknown_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readNetwork",
      "path": [
        "netdiag",
        "readNetwork"
      ],
      "description": "This function reads the RDAP object of an IP network (RFC 9083, section 5.4). The object has the class `ip network`, a handle, and a first and a last address. Each other field is optional. A text of the registry gets no control characters and `MAX_REGISTRY_TEXT` graphemes or fewer.",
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
        "$ref": "#/$defs/Result_OwnerNetwork_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readOrigin",
      "path": [
        "netdiag",
        "readOrigin"
      ],
      "description": "This function reads the TXT answer of Team Cymru for an address. Each TXT record is a list of strings, as `resolveTxt` of `node:dns` gives it. The strings of one record join with no space.",
      "params": [
        "records",
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "address": {
            "type": "string"
          }
        },
        "required": [
          "records",
          "address"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_CymruOrigin_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readTransparency",
      "path": [
        "netdiag",
        "readTransparency"
      ],
      "description": "This function reads an answer of the search service. It counts only the certificates that have the identity, because the service also finds the identity in other fields.",
      "params": [
        "body",
        "identity"
      ],
      "input": {
        "type": "object",
        "properties": {
          "body": {
            "type": "string"
          },
          "identity": {
            "type": "string"
          }
        },
        "required": [
          "body",
          "identity"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_LoggedCertificates_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readWhois",
      "path": [
        "netdiag",
        "readWhois"
      ],
      "description": "This function reads an answer of a WHOIS server. It is pure. `server` is the host of the server: a registry of `SOLE_REGISTRARS` gives the registrar of a record with no registrar.",
      "params": [
        "reply",
        "server"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reply": {
            "type": "string"
          },
          "server": {
            "type": "string"
          }
        },
        "required": [
          "reply",
          "server"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WhoisRead"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "recordEstimates",
      "path": [
        "netdiag",
        "recordEstimates"
      ],
      "description": "This function records each estimate of a fact in the gauge of its name, and gives the estimates. The meter comes from the global provider at each record, so a provider that the program registers later also gets the values.",
      "params": [
        "fact",
        "role"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fact": {
            "$ref": "#/$defs/Fact_V"
          },
          "role": {
            "enum": [
              "gateway",
              "local",
              "reference",
              "target"
            ]
          }
        },
        "required": [
          "fact"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Estimate"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "registrationGrants",
      "path": [
        "netdiag",
        "registrationGrants"
      ],
      "description": "This function gives the grants by name of each host that the probe of the registrations reaches. The hosts are the bootstrap host of IANA and each registry of `registries`. The probe sends names to these hosts, so a check grants them only on request.",
      "params": [
        "reason",
        "registries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reason": {
            "type": "string"
          },
          "registries": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "reason"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HostGrant"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resolvedGrant",
      "path": [
        "netdiag",
        "resolvedGrant"
      ],
      "description": "This function gives the grant of one address that a DNS answer for a granted name gave.",
      "params": [
        "name",
        "address",
        "factId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "address": {
            "type": "string"
          },
          "factId": {
            "type": "string"
          }
        },
        "required": [
          "name",
          "address"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RangeGrant"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rfc3550Jitter",
      "path": [
        "netdiag",
        "rfc3550Jitter"
      ],
      "description": "This function gives the interarrival jitter of RFC 3550 (section 6.4.1): `J += (abs(D) - J) / 16`. `D` is the change of the transit time between two packets in sequence. The jitter starts at 0. A list with fewer than 2 delays has no jitter.",
      "params": [
        "delaysMs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "delaysMs": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "delaysMs"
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
      "name": "rtoOf",
      "path": [
        "netdiag",
        "rtoOf"
      ],
      "description": "This function gives the RTO of RFC 6298 (section 2) after each sample in sequence. The first sample sets `SRTT` to `R` and `RTTVAR` to `R / 2`. Each later sample first changes `RTTVAR` with the old `SRTT`, then changes `SRTT`. A list with no sample, or with a sample that is negative or not finite, has no estimate.",
      "params": [
        "samplesMs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "samplesMs": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/RtoOptions"
          }
        },
        "required": [
          "samplesMs"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/RtoEstimate"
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
      "name": "ruleOf",
      "path": [
        "netdiag",
        "ruleOf"
      ],
      "description": "This function gives the one rule of a variant of a cause. It throws when the variant has no rule or two rules.",
      "params": [
        "rules",
        "cause",
        "reach",
        "degree"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ActionRule"
            }
          },
          "cause": {
            "type": "string"
          },
          "reach": {
            "enum": [
              "shared",
              "target",
              "upstream"
            ]
          },
          "degree": {
            "type": "string"
          }
        },
        "required": [
          "rules",
          "cause"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ActionRule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ruledVariants",
      "path": [
        "netdiag",
        "ruledVariants"
      ],
      "description": "This function gives the rule of each variant of each cause of a diagnosis, with its probability after a calibration map. The probabilities add up to 1, or the list is empty when each variant has a probability of 0.",
      "params": [
        "diagnosis",
        "rules",
        "calibration"
      ],
      "input": {
        "type": "object",
        "properties": {
          "diagnosis": {
            "$ref": "#/$defs/Diagnosis"
          },
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ActionRule"
            }
          },
          "calibration": {
            "$ref": "#/$defs/Calibration"
          }
        },
        "required": [
          "diagnosis",
          "rules"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/RuledVariant"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sameTarget",
      "path": [
        "netdiag",
        "sameTarget"
      ],
      "description": "This function tells if two targets have the same host and the same port.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Target"
          },
          "b": {
            "$ref": "#/$defs/Target"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "scopeOf",
      "path": [
        "netdiag",
        "scopeOf"
      ],
      "description": "This function makes a scope from grants. It refuses a grant with a problem, so a typing error cannot widen the scope.",
      "params": [
        "grants",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grants": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Grant"
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "maxPortsPerHost": {
                "type": "number"
              }
            }
          }
        },
        "required": [
          "grants"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Scope_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "scoreLab",
      "path": [
        "netdiag",
        "scoreLab"
      ],
      "description": "This function scores the lab records of one catalog. The recall of a hypothesis is the part of its runs where the diagnosis names it. For a record with alike causes, the diagnosis names the truth when the truth and the alike causes are its first causes (refer to `scoredCause`). A record of a different catalog version, or with a hypothesis that is not in the catalog, is an error.",
      "params": [
        "catalog",
        "records"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "type": "object",
            "properties": {
              "spec": {
                "$ref": "#/$defs/CatalogSpec"
              }
            },
            "required": [
              "spec"
            ],
            "additionalProperties": false,
            "description": "The input of compileCatalog: the procedure makes the Catalog with compileCatalog(spec) before the call.",
            "x-procedures-construct": {
              "function": "compileCatalog",
              "params": [
                "spec"
              ],
              "result": true
            }
          },
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LabRecord"
            }
          }
        },
        "required": [
          "catalog",
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_LabScore_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "scoredCause",
      "path": [
        "netdiag",
        "scoredCause"
      ],
      "description": "This function gives the cause that the score counts as the prediction of a record. Without alike causes, it is the predicted cause. With alike causes, the truth and the alike causes are a set of `k` causes. The score counts the truth when the first `k` causes of the diagnosis are this set. Else it counts the first of these `k` causes that is not in the set. When the set has each cause with a probability above 0, the probes told no cause apart. The score then counts the predicted cause.",
      "params": [
        "record"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/LabRecord"
          }
        },
        "required": [
          "record"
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
      "name": "serviceFor",
      "path": [
        "netdiag",
        "serviceFor"
      ],
      "description": "This function gives the service of the longest range that holds an address, or `undefined` when no range holds it.",
      "params": [
        "bootstrap",
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bootstrap": {
            "$ref": "#/$defs/RdapBootstrap"
          },
          "address": {
            "type": "string"
          }
        },
        "required": [
          "bootstrap",
          "address"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/RdapService"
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
      "name": "target",
      "path": [
        "netdiag",
        "target"
      ],
      "description": "This function makes a target from a host and an optional port.",
      "params": [
        "host",
        "port"
      ],
      "input": {
        "type": "object",
        "properties": {
          "host": {
            "type": "string"
          },
          "port": {
            "type": "number"
          }
        },
        "required": [
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Target"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "temper",
      "path": [
        "netdiag",
        "temper"
      ],
      "description": "This function applies a calibration map to the probabilities of variants. It keeps only the variants with a probability over 0.",
      "params": [
        "variants",
        "calibration"
      ],
      "input": {
        "type": "object",
        "properties": {
          "variants": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RuledVariant"
            }
          },
          "calibration": {
            "$ref": "#/$defs/Calibration"
          }
        },
        "required": [
          "variants",
          "calibration"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/RuledVariant"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "transparencyGrants",
      "path": [
        "netdiag",
        "transparencyGrants"
      ],
      "description": "This function gives the grant by name of the search service of the logs of Certificate Transparency. The probe sends the name of a target to this host, so a check grants it only on request.",
      "params": [
        "reason"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reason": {
            "type": "string"
          }
        },
        "required": [
          "reason"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HostGrant"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "triesOf",
      "path": [
        "netdiag",
        "triesOf"
      ],
      "description": "This function gives the count of tries of an input. It throws for a count that is not an integer from 1 to `MAX_DNS_TRIES`.",
      "params": [
        "tries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tries": {
            "type": "number"
          }
        },
        "required": [
          "tries"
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
      "name": "tryTimeoutOf",
      "path": [
        "netdiag",
        "tryTimeoutOf"
      ],
      "description": "This function gives the time limit of each try of a DNS query, in milliseconds. The tries share the time limit of the query, so the last try ends at the limit.",
      "params": [
        "limitMs",
        "tries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "limitMs": {
            "type": "number"
          },
          "tries": {
            "type": "number"
          }
        },
        "required": [
          "limitMs",
          "tries"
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
      "name": "upInterfaces",
      "path": [
        "netdiag",
        "upInterfaces"
      ],
      "description": "This function gives the interfaces of a table that are not loopback, each with the CIDR ranges of its addresses.",
      "params": [
        "table"
      ],
      "input": {
        "type": "object",
        "properties": {
          "table": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/InterfaceAddress"
              }
            }
          }
        },
        "required": [
          "table"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/LinkInterface"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "waitKey",
      "path": [
        "netdiag",
        "waitKey"
      ],
      "description": "This function gives the key of a wait: the part of the network that is down. The loops of all targets wait on one key for the network of the host and for its provider. A resolver has a key of its own for each address.",
      "params": [
        "on",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "on": {
            "$ref": "#/$defs/WaitOn"
          },
          "input": {
            "$ref": "#/$defs/VisitInput"
          }
        },
        "required": [
          "on",
          "input"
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
      "name": "whoisGrants",
      "path": [
        "netdiag",
        "whoisGrants"
      ],
      "description": "This function gives the grants by name of each host that the WHOIS probe reaches. The hosts are the WHOIS server of IANA and each server of `servers`. The probe sends names to these hosts, so a check grants them only on request.",
      "params": [
        "reason",
        "servers"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reason": {
            "type": "string"
          },
          "servers": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "reason"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HostGrant"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "whoisServerOf",
      "path": [
        "netdiag",
        "whoisServerOf"
      ],
      "description": "This function gives the WHOIS server of a top-level domain from the answer of IANA: the field `whois` or `refer`, or `undefined`.",
      "params": [
        "reply"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reply": {
            "type": "string"
          }
        },
        "required": [
          "reply"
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
      "name": "widen",
      "path": [
        "netdiag",
        "widen"
      ],
      "description": "This function gives a scope with more grants. The limit of ports does not change.",
      "params": [
        "scope",
        "grants"
      ],
      "input": {
        "type": "object",
        "properties": {
          "scope": {
            "$ref": "#/$defs/Scope"
          },
          "grants": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Grant"
            }
          }
        },
        "required": [
          "scope",
          "grants"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Scope_string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "wifiChanges",
      "path": [
        "netdiag",
        "wifiChanges"
      ],
      "description": "This function gives the changes of the Wi-Fi link of each interface, in the order of the first fact of each interface. It sorts the facts of an interface by their start time. Two facts at the same time keep their order in the list.",
      "params": [
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "facts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Fact_WifiLink"
            }
          }
        },
        "required": [
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/WifiChanges"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "wifiSignalOf",
      "path": [
        "netdiag",
        "wifiSignalOf"
      ],
      "description": "This function gives the signal level of a Wi-Fi link, in dBm. Windows gives a quality from 0 to 100 when it gives no level. The quality of the WLAN API of Windows is linear from -100 dBm (0) to -50 dBm (100), so the level is `quality / 2 - 100`. A link that is not connected has no signal.",
      "params": [
        "link"
      ],
      "input": {
        "type": "object",
        "properties": {
          "link": {
            "$ref": "#/$defs/WifiLink"
          }
        },
        "required": [
          "link"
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
      "name": "zoneName",
      "path": [
        "netdiag",
        "zoneName"
      ],
      "description": "This function gives a name in lower case with no final dot, or `undefined` for a text that is not a DNS name. A DNS name has 253 characters or fewer, and each label has 1 to 63 letters, digits, hyphens or underscores.",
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
    }
  ],
  "exempt": [
    {
      "name": "cidrSet",
      "reason": "output-not-json",
      "detail": "an object with the method has"
    },
    {
      "name": "compileCatalog",
      "reason": "output-not-json",
      "detail": "value: an object with the method likelihood"
    },
    {
      "name": "createRunner",
      "reason": "input-not-json",
      "detail": "options.clock: an object with the method now"
    },
    {
      "name": "decideRegistration",
      "reason": "output-not-json",
      "detail": "next: URL"
    },
    {
      "name": "decideTransparency",
      "reason": "output-not-json",
      "detail": "next: URL"
    },
    {
      "name": "defineProbe",
      "reason": "input-not-json",
      "detail": "probe: an object with the method peers"
    },
    {
      "name": "diagnosisPort",
      "reason": "input-not-json",
      "detail": "options.clock: an object with the method now"
    },
    {
      "name": "domainQuery",
      "reason": "output-not-json",
      "detail": "URL"
    },
    {
      "name": "historyKey",
      "reason": "output-not-json",
      "detail": "kind.check: a function"
    },
    {
      "name": "historyProbe",
      "reason": "output-not-json",
      "detail": "an object with the method peers"
    },
    {
      "name": "httpProbe",
      "reason": "output-not-json",
      "detail": "an object with the method peers"
    },
    {
      "name": "linkProbe",
      "reason": "output-not-json",
      "detail": "an object with the method peers"
    },
    {
      "name": "lookupNames",
      "reason": "input-not-json",
      "detail": "options.clock: an object with the method now"
    },
    {
      "name": "machineHasher",
      "reason": "output-not-json",
      "detail": "hash: a function"
    },
    {
      "name": "networkQuery",
      "reason": "output-not-json",
      "detail": "URL"
    },
    {
      "name": "nodeResolveTxt",
      "reason": "input-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "nodeResolveZone",
      "reason": "input-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "observe",
      "reason": "output-not-json",
      "detail": "kind.check: a function"
    },
    {
      "name": "originProbe",
      "reason": "function-parameter",
      "detail": "resolve: TxtResolve"
    },
    {
      "name": "ownerProbe",
      "reason": "function-parameter",
      "detail": "get: RdapGet"
    },
    {
      "name": "registrationProbe",
      "reason": "function-parameter",
      "detail": "get: RdapGet"
    },
    {
      "name": "secureBase",
      "reason": "output-not-json",
      "detail": "URL"
    },
    {
      "name": "tcpProbe",
      "reason": "output-not-json",
      "detail": "an object with the method peers"
    },
    {
      "name": "tlsProbe",
      "reason": "output-not-json",
      "detail": "an object with the method peers"
    },
    {
      "name": "transparencyProbe",
      "reason": "function-parameter",
      "detail": "get: RdapGet"
    },
    {
      "name": "transparencyQuery",
      "reason": "output-not-json",
      "detail": "URL"
    },
    {
      "name": "visitTarget",
      "reason": "input-not-json",
      "detail": "options.clock: an object with the method now"
    },
    {
      "name": "whoisExchange",
      "reason": "function-parameter",
      "detail": "query: WhoisQuery"
    },
    {
      "name": "whoisProbe",
      "reason": "function-parameter",
      "detail": "query: WhoisQuery"
    },
    {
      "name": "zoneProbe",
      "reason": "function-parameter",
      "detail": "resolve: ZoneResolve"
    }
  ],
  "others": {
    "classes": [],
    "values": 167,
    "types": 253
  }
};
