/**
 * gh.status.incidents procedure
 *
 * The recent incidents of GitHub from its status page
 */

import type { ProcedureContext } from "@procedures/client";
import { httpIncidentsSend, INCIDENT_RULE, incidentAt, readIncidents } from "../../../incidents.js";
import type { GhStatusIncidentsInput, GhStatusIncidentsOutput } from "../../../types.js";

/** This function reads the incidents. It throws when it cannot read them, because an empty list tells that GitHub has none. */
export async function ghStatusIncidents(input: GhStatusIncidentsInput, ctx: ProcedureContext): Promise<GhStatusIncidentsOutput> {
  const rule = input.services === undefined ? INCIDENT_RULE : { ...INCIDENT_RULE, services: input.services };
  const incidents = await readIncidents(httpIncidentsSend, { rule, signal: ctx.signal });
  if (incidents === undefined) throw new Error("the status page of GitHub gave no list of incidents");
  return { incidents: [...incidents], current: incidentAt(incidents, Date.now(), rule) ?? null };
}
