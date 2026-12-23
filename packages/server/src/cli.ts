#!/usr/bin/env node
/**
 * General Procedure Server CLI
 *
 * Starts a server that exposes the procedures of some packages via HTTP/WebSocket. The server
 * has a registry of its own, built from the module of each package (roadmap 3.1), and the host
 * policy of the core (roadmap 2.3). `mark serve` starts the same server.
 *
 * Usage:
 *   procedure-server --procedures @procedures/mongo --port 3000
 */

import { createPrinter } from "@mark1russell7/text/print";
import { runServer } from "./run.js";

runServer(process.argv.slice(2)).catch((error) => {
  createPrinter({ out: process.stdout, err: process.stderr }).error(error, "Server failed to start");
  process.exit(1);
});
