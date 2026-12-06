/**
 * The relay of the signals of a call: rooms of peers, a mailbox for each peer, and a long poll.
 *
 * - A person joins a room and gets a new peer id. The other members get a `joined` event.
 * - A peer sends a signal body to one member of its room. The relay adds the sender and puts it in the mailbox of the receiver.
 * - A peer reads its mailbox with `wait()`. The call gives the events at once, or waits until an event comes or `waitMs` ends.
 *   The `after` of the next call acknowledges the events, and the relay drops them.
 * - A peer with no open wait for `ttlMs` leaves the room, and the other members get a `left` event.
 * - The relay keeps all state in memory. A new start of the host loses each room, and each peer gets `NOT_FOUND` at its next
 *   call. Then the page joins again, and the mesh connects again.
 * - The relay does not know who can join a room. The host gives the person and the label, after its own room rule.
 */

import { realClock, type Cancel, type Clock } from "@mark1russell7/algebra/clock";
import { isPeerId, type PeerId, type RoomEvent, type RoomMember, type SignalBody } from "./signal.js";

/** The options of a relay. */
export interface RelayOptions {
  /** The clock of the waits and the time limits. The default is the real clock. */
  readonly clock?: Clock | undefined;
  /** The longest wait of one long poll, in milliseconds. @default 20000 */
  readonly waitMs?: number | undefined;
  /** The time with no open wait after which a peer leaves, in milliseconds. @default 45000 */
  readonly ttlMs?: number | undefined;
  /** The most events in the mailbox of one peer. A send to a full mailbox gets `RATE_LIMITED`. @default 512 */
  readonly maxQueue?: number | undefined;
  /** The most members of one room. @default 16 */
  readonly maxMembers?: number | undefined;
  /** The most rooms of the relay. @default 256 */
  readonly maxRooms?: number | undefined;
  /** The maker of peer ids. The default makes 22 random characters. */
  readonly newId?: (() => PeerId) | undefined;
}

/** The codes of a refusal of the relay. They are codes of the procedure wire. */
export type RelayRefusalCode = "NOT_FOUND" | "FORBIDDEN" | "RATE_LIMITED";

/** A refusal of the relay, with a code of the procedure wire. */
export class RelayRefusal extends Error {
  override readonly name = "RelayRefusal";
  readonly code: RelayRefusalCode;
  constructor(code: RelayRefusalCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** The answer of a join: the new peer id and the other members of the room. */
export interface JoinAnswer {
  readonly peer: PeerId;
  readonly room: string;
  readonly members: readonly RoomMember[];
}

/** The answer of a wait: the events after `after`, oldest first. An empty list tells that the wait ended with no event. */
export interface WaitAnswer {
  readonly events: readonly RoomEvent[];
}

interface Waiter {
  readonly resolve: (answer: WaitAnswer) => void;
  readonly cancel: Cancel;
}

interface PeerRecord {
  readonly member: RoomMember;
  readonly room: string;
  seq: number;
  queue: RoomEvent[];
  seen: number;
  waiter: Waiter | undefined;
}

const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** This function makes a peer id of 22 random characters (132 bits) from the Web Crypto of the platform. */
export function randomPeerId(): PeerId {
  const crypto = (globalThis as { crypto?: { getRandomValues(bytes: Uint8Array): Uint8Array } }).crypto;
  if (crypto === undefined) throw new Error("The platform has no Web Crypto: give newId to the relay.");
  const bytes = crypto.getRandomValues(new Uint8Array(22));
  return Array.from(bytes, (byte) => ID_CHARS[byte % 64]).join("");
}

/** The relay of the signals of a call. */
export class RtcRelay {
  readonly #clock: Clock;
  readonly #waitMs: number;
  readonly #ttlMs: number;
  readonly #maxQueue: number;
  readonly #maxMembers: number;
  readonly #maxRooms: number;
  readonly #newId: () => PeerId;
  readonly #peers = new Map<PeerId, PeerRecord>();
  readonly #rooms = new Map<string, Set<PeerId>>();

  constructor(options: RelayOptions = {}) {
    this.#clock = options.clock ?? realClock;
    this.#waitMs = options.waitMs ?? 20_000;
    this.#ttlMs = options.ttlMs ?? 45_000;
    this.#maxQueue = options.maxQueue ?? 512;
    this.#maxMembers = options.maxMembers ?? 16;
    this.#maxRooms = options.maxRooms ?? 256;
    this.#newId = options.newId ?? randomPeerId;
  }

  /** This method gives the members of a room, in the sequence of their joins. */
  members(room: string): RoomMember[] {
    this.#sweep(room);
    return [...(this.#rooms.get(room) ?? [])].map((peer) => this.#peers.get(peer)!.member);
  }

  /** This method gives the room of a peer of a person. A peer of another person gives `undefined`, as an unknown peer does. */
  roomOf(peer: PeerId, person: string): string | undefined {
    const record = this.#peers.get(peer);
    return record !== undefined && record.member.person === person ? record.room : undefined;
  }

  /** This method puts a person into a room as a new peer. The other members get a `joined` event. */
  join(room: string, person: string, label: string): JoinAnswer {
    this.#sweep(room);
    const members = this.#rooms.get(room);
    if (members === undefined && this.#rooms.size >= this.#maxRooms) throw new RelayRefusal("RATE_LIMITED", `The relay holds ${this.#maxRooms} rooms, its most.`);
    if (members !== undefined && members.size >= this.#maxMembers) throw new RelayRefusal("RATE_LIMITED", `The room holds ${this.#maxMembers} members, its most.`);
    let peer = this.#newId();
    while (this.#peers.has(peer) || !isPeerId(peer)) peer = this.#newId();
    const member: RoomMember = { peer, person, label };
    const others = [...(members ?? [])].map((id) => this.#peers.get(id)!);
    this.#peers.set(peer, { member, room, seq: 0, queue: [], seen: this.#clock.now(), waiter: undefined });
    this.#rooms.set(room, (members ?? new Set()).add(peer));
    for (const other of others) this.#push(other, { kind: "joined", member });
    return { peer, room, members: others.map((other) => other.member) };
  }

  /**
   * This method sends a signal body from a peer to a member of the same room.
   * An unknown peer, a peer of another person and a receiver outside the room get `NOT_FOUND`.
   */
  send(from: PeerId, person: string, to: PeerId, body: SignalBody): void {
    const sender = this.#own(from, person);
    this.#sweep(sender.room);
    const receiver = this.#peers.get(to);
    if (receiver === undefined || receiver.room !== sender.room || to === from) throw new RelayRefusal("NOT_FOUND", "The receiver is not a member of the room.");
    if (receiver.queue.length >= this.#maxQueue) throw new RelayRefusal("RATE_LIMITED", "The mailbox of the receiver is full.");
    sender.seen = this.#clock.now();
    this.#push(receiver, { kind: "signal", from, body });
  }

  /**
   * This method gives the events of a peer after `after`. With no event, it waits until an event comes or `waitMs` ends.
   * A second wait of the same peer ends the first wait at once, with the same events. The room view drops each copy by its `seq`.
   */
  wait(peer: PeerId, person: string, after: number): Promise<WaitAnswer> {
    const record = this.#own(peer, person);
    record.queue = record.queue.filter((event) => event.seq > after);
    record.seen = this.#clock.now();
    this.#sweep(record.room);
    this.#endWait(record);
    if (record.queue.length > 0) return Promise.resolve({ events: [...record.queue] });
    return new Promise<WaitAnswer>((resolve) => {
      const cancel = this.#clock.after(this.#waitMs, () => this.#endWait(record));
      record.waiter = { resolve, cancel };
    });
  }

  /** This method takes a peer out of its room. The other members get a `left` event. */
  leave(peer: PeerId, person: string): void {
    this.#remove(this.#own(peer, person));
  }

  /** This method ends each open wait with no event and removes each room. A host calls it at its stop. */
  close(): void {
    for (const record of [...this.#peers.values()]) {
      this.#endWait(record);
    }
    this.#peers.clear();
    this.#rooms.clear();
  }

  #own(peer: PeerId, person: string): PeerRecord {
    const record = this.#peers.get(peer);
    if (record === undefined || record.member.person !== person) throw new RelayRefusal("NOT_FOUND", "The peer is not in a room: join again.");
    return record;
  }

  #push(record: PeerRecord, event: Omit<Extract<RoomEvent, { kind: "signal" }>, "seq"> | Omit<Extract<RoomEvent, { kind: "joined" }>, "seq"> | Omit<Extract<RoomEvent, { kind: "left" }>, "seq">): void {
    record.seq += 1;
    record.queue.push({ ...event, seq: record.seq } as RoomEvent);
    this.#endWait(record);
  }

  #endWait(record: PeerRecord): void {
    const waiter = record.waiter;
    if (waiter === undefined) return;
    record.waiter = undefined;
    record.seen = this.#clock.now();
    waiter.cancel();
    waiter.resolve({ events: [...record.queue] });
  }

  #remove(record: PeerRecord): void {
    const { peer } = record.member;
    this.#endWait(record);
    this.#peers.delete(peer);
    const members = this.#rooms.get(record.room);
    members?.delete(peer);
    if (members === undefined || members.size === 0) {
      this.#rooms.delete(record.room);
      return;
    }
    for (const id of members) this.#push(this.#peers.get(id)!, { kind: "left", peer });
  }

  /** This method removes each member of a room with no open wait for `ttlMs`. */
  #sweep(room: string): void {
    const now = this.#clock.now();
    for (const id of [...(this.#rooms.get(room) ?? [])]) {
      const record = this.#peers.get(id)!;
      if (record.waiter === undefined && now - record.seen > this.#ttlMs) this.#remove(record);
    }
  }
}
