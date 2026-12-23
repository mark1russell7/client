/** A fake of an event log: the events of a test in their order. The integration test uses the log of `@procedures/eventlog`. */

import { ok } from "@mark1russell7/optional";
import type { EventLogSource, LogEvent, LogReader } from "../src/events/index.js";

/** A fake log, with its events and its requests. */
export interface FakeLog extends EventLogSource {
  readonly events: LogEvent[];
  readonly readers: LogReader[];
  readonly requests: Parameters<EventLogSource["read"]>[0][];
}

/** This function makes an empty fake log. */
export function fakeLog(): FakeLog {
  const events: LogEvent[] = [];
  const readers: LogReader[] = [];
  const requests: FakeLog["requests"] = [];
  return {
    events,
    readers,
    requests,
    get: (id) => events.find((event) => event.id === id),
    positions: () => readers,
    read: (request) => {
      requests.push(request);
      const { topic, cursor = "0", limit, readable } = request;
      const isWanted = ({ type, workspace, subject = "" }: LogEvent): boolean =>
        topic.types.some((one) => one === "*" || one === type) && (readable === "all" || readable.includes(workspace)) && (topic.workspaces?.includes(workspace) ?? true) && subject.startsWith(topic.subjectPrefix ?? "");
      const found = events.map((event, index) => ({ event, index })).filter(({ event, index }) => index >= Number(cursor) && isWanted(event)).slice(0, limit);
      return ok({ events: found.map(({ event }) => event), next: String(found.length < limit ? events.length : found.at(-1)!.index + 1) });
    },
  };
}
