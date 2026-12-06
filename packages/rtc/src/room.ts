/**
 * The view of a room that one peer keeps, as a reducer: each relay event gives the next view and the steps of the mesh.
 *
 * - A peer that joins gets the members of the room. It connects to each other member at once.
 * - A `joined` event connects to the new member. A `left` event disconnects from it.
 * - A signal from a member goes to the mesh. The view drops a signal from a peer that is not a member.
 *   The relay sends the `joined` event of a peer before each signal of that peer. Thus such a signal is late, from a peer that left.
 * - An event with a `seq` that the view has is a copy, and the view drops it. Thus a long poll that the network
 *   sends again changes nothing.
 * This module has no browser and no Node import.
 */

import type { PeerId, RoomEvent, RoomMember, SignalBody } from "./signal.js";

/** The view of a room from one peer. */
export interface RoomView {
  /** The id of this peer. */
  readonly me: PeerId;
  /** The other members of the room, by peer id. */
  readonly members: ReadonlyMap<PeerId, RoomMember>;
  /** The last `seq` that the view applied. */
  readonly seq: number;
}

/** A step of the mesh. */
export type RoomAction =
  | { readonly kind: "connect"; readonly member: RoomMember }
  | { readonly kind: "disconnect"; readonly peer: PeerId }
  | { readonly kind: "deliver"; readonly from: PeerId; readonly body: SignalBody };

/** The next view and the steps of the mesh. */
export interface RoomStep {
  readonly view: RoomView;
  readonly actions: readonly RoomAction[];
}

/** This function gives the first view after a join: a connect step for each other member. */
export function joinView(me: PeerId, members: readonly RoomMember[], seq = 0): RoomStep {
  const others = new Map<PeerId, RoomMember>();
  for (const member of members) if (member.peer !== me) others.set(member.peer, member);
  return { view: { me, members: others, seq }, actions: [...others.values()].map((member) => ({ kind: "connect", member })) };
}

/** This function applies one relay event to a view. */
export function applyEvent(view: RoomView, event: RoomEvent): RoomStep {
  if (event.seq <= view.seq) return { view, actions: [] };
  const next = (members: ReadonlyMap<PeerId, RoomMember>, actions: readonly RoomAction[]): RoomStep => ({ view: { ...view, members, seq: event.seq }, actions });
  switch (event.kind) {
    case "joined": {
      const { member } = event;
      if (member.peer === view.me || view.members.has(member.peer)) return next(view.members, []);
      return next(new Map(view.members).set(member.peer, member), [{ kind: "connect", member }]);
    }
    case "left": {
      if (!view.members.has(event.peer)) return next(view.members, []);
      const members = new Map(view.members);
      members.delete(event.peer);
      return next(members, [{ kind: "disconnect", peer: event.peer }]);
    }
    case "signal":
      return next(view.members, view.members.has(event.from) ? [{ kind: "deliver", from: event.from, body: event.body }] : []);
  }
}

/** This function applies a list of relay events in sequence, and gives the last view and all steps. */
export function applyEvents(view: RoomView, events: readonly RoomEvent[]): RoomStep {
  let current = view;
  const actions: RoomAction[] = [];
  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    const step = applyEvent(current, event);
    current = step.view;
    actions.push(...step.actions);
  }
  return { view: current, actions };
}
