/**
 * The procedures of `@mark1russell7/service` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/service";
import * as admissionEntry from "@mark1russell7/service/admission";
import * as authorityEntry from "@mark1russell7/service/authority";
import * as browserEntry from "@mark1russell7/service/browser";
import * as canaryEntry from "@mark1russell7/service/canary";
import * as diagnosisEntry from "@mark1russell7/service/diagnosis";
import * as graphLiveEntry from "@mark1russell7/service/graph-live";
import * as graphRunnerEntry from "@mark1russell7/service/graph-runner";
import * as grpcEntry from "@mark1russell7/service/grpc";
import * as handoverEntry from "@mark1russell7/service/handover";
import * as hostEntry from "@mark1russell7/service/host";
import * as httpEntry from "@mark1russell7/service/http";
import * as httpClientEntry from "@mark1russell7/service/http-client";
import * as httpFolderEntry from "@mark1russell7/service/http-folder";
import * as livenessEntry from "@mark1russell7/service/liveness";
import * as loopEntry from "@mark1russell7/service/loop";
import * as mongodbEntry from "@mark1russell7/service/mongodb";
import * as pgEntry from "@mark1russell7/service/pg";
import * as rabbitmqEntry from "@mark1russell7/service/rabbitmq";
import * as redisEntry from "@mark1russell7/service/redis";
import * as rolloutEntry from "@mark1russell7/service/rollout";
import * as scheduleEntry from "@mark1russell7/service/schedule";
import * as scopeEntry from "@mark1russell7/service/scope";
import * as websocketEntry from "@mark1russell7/service/websocket";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type AnyProcedure, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as serviceAdmissionManifest } from "./manifests/admission.js";
import { manifest as serviceAuthorityManifest } from "./manifests/authority.js";
import { manifest as serviceBrowserManifest } from "./manifests/browser.js";
import { manifest as serviceCanaryManifest } from "./manifests/canary.js";
import { manifest as serviceDiagnosisManifest } from "./manifests/diagnosis.js";
import { manifest as serviceGraphLiveManifest } from "./manifests/graph-live.js";
import { manifest as serviceGraphRunnerManifest } from "./manifests/graph-runner.js";
import { manifest as serviceGrpcManifest } from "./manifests/grpc.js";
import { manifest as serviceHandoverManifest } from "./manifests/handover.js";
import { manifest as serviceHostManifest } from "./manifests/host.js";
import { manifest as serviceHttpManifest } from "./manifests/http.js";
import { manifest as serviceHttpClientManifest } from "./manifests/http-client.js";
import { manifest as serviceHttpFolderManifest } from "./manifests/http-folder.js";
import { manifest as serviceLivenessManifest } from "./manifests/liveness.js";
import { manifest as serviceLoopManifest } from "./manifests/loop.js";
import { manifest as serviceMongodbManifest } from "./manifests/mongodb.js";
import { manifest as servicePgManifest } from "./manifests/pg.js";
import { manifest as serviceRabbitmqManifest } from "./manifests/rabbitmq.js";
import { manifest as serviceRedisManifest } from "./manifests/redis.js";
import { manifest as serviceRolloutManifest } from "./manifests/rollout.js";
import { manifest as serviceScheduleManifest } from "./manifests/schedule.js";
import { manifest as serviceScopeManifest } from "./manifests/scope.js";
import { manifest as serviceWebsocketManifest } from "./manifests/websocket.js";

const NAME = "@procedures/service";

/** The manifest of the root entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as serviceManifest };

/** The manifest of each other entry of the home that has procedures, by the name of the entry. */
export const serviceEntryManifests: Readonly<Record<string, ExportsManifest>> = {
  "admission": serviceAdmissionManifest,
  "authority": serviceAuthorityManifest,
  "browser": serviceBrowserManifest,
  "canary": serviceCanaryManifest,
  "diagnosis": serviceDiagnosisManifest,
  "graph-live": serviceGraphLiveManifest,
  "graph-runner": serviceGraphRunnerManifest,
  "grpc": serviceGrpcManifest,
  "handover": serviceHandoverManifest,
  "host": serviceHostManifest,
  "http": serviceHttpManifest,
  "http-client": serviceHttpClientManifest,
  "http-folder": serviceHttpFolderManifest,
  "liveness": serviceLivenessManifest,
  "loop": serviceLoopManifest,
  "mongodb": serviceMongodbManifest,
  "pg": servicePgManifest,
  "rabbitmq": serviceRabbitmqManifest,
  "redis": serviceRedisManifest,
  "rollout": serviceRolloutManifest,
  "schedule": serviceScheduleManifest,
  "scope": serviceScopeManifest,
  "websocket": serviceWebsocketManifest,
};

/** The procedures of each entry: one for each function with JSON inputs and a JSON output. */
const procedures: readonly AnyProcedure[] = [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(serviceAdmissionManifest, admissionEntry, { name: NAME }).procedures,
  ...exportsModule(serviceAuthorityManifest, authorityEntry, { name: NAME }).procedures,
  ...exportsModule(serviceBrowserManifest, browserEntry, { name: NAME }).procedures,
  ...exportsModule(serviceCanaryManifest, canaryEntry, { name: NAME }).procedures,
  ...exportsModule(serviceDiagnosisManifest, diagnosisEntry, { name: NAME }).procedures,
  ...exportsModule(serviceGraphLiveManifest, graphLiveEntry, { name: NAME }).procedures,
  ...exportsModule(serviceGraphRunnerManifest, graphRunnerEntry, { name: NAME }).procedures,
  ...exportsModule(serviceGrpcManifest, grpcEntry, { name: NAME }).procedures,
  ...exportsModule(serviceHandoverManifest, handoverEntry, { name: NAME }).procedures,
  ...exportsModule(serviceHostManifest, hostEntry, { name: NAME }).procedures,
  ...exportsModule(serviceHttpManifest, httpEntry, { name: NAME }).procedures,
  ...exportsModule(serviceHttpClientManifest, httpClientEntry, { name: NAME }).procedures,
  ...exportsModule(serviceHttpFolderManifest, httpFolderEntry, { name: NAME }).procedures,
  ...exportsModule(serviceLivenessManifest, livenessEntry, { name: NAME }).procedures,
  ...exportsModule(serviceLoopManifest, loopEntry, { name: NAME }).procedures,
  ...exportsModule(serviceMongodbManifest, mongodbEntry, { name: NAME }).procedures,
  ...exportsModule(servicePgManifest, pgEntry, { name: NAME }).procedures,
  ...exportsModule(serviceRabbitmqManifest, rabbitmqEntry, { name: NAME }).procedures,
  ...exportsModule(serviceRedisManifest, redisEntry, { name: NAME }).procedures,
  ...exportsModule(serviceRolloutManifest, rolloutEntry, { name: NAME }).procedures,
  ...exportsModule(serviceScheduleManifest, scheduleEntry, { name: NAME }).procedures,
  ...exportsModule(serviceScopeManifest, scopeEntry, { name: NAME }).procedures,
  ...exportsModule(serviceWebsocketManifest, websocketEntry, { name: NAME }).procedures,
];

/** The procedures `service.*`: the root entry gives `service.<name>`, and each other entry gives `service.<entry>.<name>`. */
export const serviceModule: ProcedureModule = defineModule(NAME, procedures);

export default serviceModule;

/**
 * This function registers the procedures of `@procedures/service` in a registry. The default is
 * the global registry.
 */
export function registerServiceProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [serviceModule]);
}
