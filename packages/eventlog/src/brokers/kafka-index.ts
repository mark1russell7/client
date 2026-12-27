/**
 * The state of one Kafka topic, from its records. Kafka has no conditional publish and no removal of one record. This
 * module gives the two, because each process reads the same records in the same order, and thus comes to the same state.
 *
 * Three kinds of record are in a topic. The key of each one is a random name of 16 letters and then the key of the log.
 *
 * - A put has a body and the header `expected`. It counts only when the last put of its key is at `expected` at that place.
 *   Each other put is void: two processes wrote at one time, and the first one won.
 * - A mark has the header `removed`, with the position of a put that counted. From the mark, the put is gone.
 * - A tombstone has no value. The compaction of Kafka then removes the record of that name.
 *
 * The compaction can remove a put before a new process reads the topic. The state is still the same, by these rules:
 *
 * - The body of a gone put goes at once with a tombstone. Its mark stays, and it proves that the put counted.
 * - A mark goes only when no put that is there needs it, and a void put goes before the marks that make it void.
 * - The marks of a key go from the oldest put to the newest. Without that order, an older put seems to be there again.
 * - A mark stays for ten minutes or more. After that time, no process still writes a record from a state before the mark.
 * - The mark of the highest position stays, so a removal does not lower the head.
 *
 * This module does no I/O.
 */

import { type KafkaEntry, type KafkaRecord } from "./kafka-format.js";

/** The count of the letters of the random name of a record. */
export const NAME_LETTERS: number = 16;

/** The time from the moment that a process reads a mark to the moment that it can remove the mark. */
export const MARK_STAY_MS: number = 600_000;

/** A put that counts. */
export interface KafkaPut {
  readonly position: number;
  /** The key of the record in Kafka. */
  readonly record: string;
  readonly expected: number;
  /** The body. Only a topic that keeps the last record of a key has it in the memory. */
  readonly body: string | undefined;
}

/** A put with its mark. */
interface Link extends KafkaPut {
  /** The key of the record of the mark. A put with no mark is there. */
  mark: string | undefined;
  /** The time when this process read the mark. */
  markedAt: number;
}

/** The records of one key of the log. */
interface Chain {
  /** The puts that count, in the order of their positions. A key with many changes has the puts of the last minutes. */
  readonly links: Link[];
  /** The puts with no mark. A topic with `latest` removes an old put at the next one, so the count is small. */
  readonly there: Set<Link>;
  /** The records that have no use: a void put, or a second mark of one put. */
  readonly waste: Set<string>;
}

/** The state of one topic. */
export interface KafkaIndex {
  /** This function makes the state empty, for a read from the start of the topic. A watch stays. */
  clear(): void;
  /** This function takes the next records of the topic. The list goes to the end of the topic at one moment. */
  apply(records: readonly KafkaRecord[]): void;
  /** This function gives the last put of a key, when it is there. */
  last(key: string): KafkaPut | undefined;
  /** This function tells if a read gives the put at a position. */
  isLive(position: number): boolean;
  /** This function gives the highest position of a put that counted. */
  head(): number;
  /** This function gives the records that remove puts of a key. A put that is not there gives none. */
  removal(key: string, position: number, name: () => string): readonly KafkaEntry[];
  /** This function gives the records that remove what the key does not need. */
  tidy(key: string, name: () => string): readonly KafkaEntry[];
  /**
   * This function gives the keys whose marks became old, so that `tidy` can remove them. The oldest marks come first. A mark
   * that is still there after ten more minutes comes again.
   */
  due(limit: number): readonly string[];
  /** This function waits for the verdict of a put of this process. Call `verdict` one time after it. */
  watch(record: string): void;
  /** This function tells if the put of a `watch` counted, and ends the watch. */
  verdict(record: string): boolean;
}

/** This function gives the key of the log in the key of a record. */
export function logKey(record: string): string {
  return record.slice(NAME_LETTERS);
}

/** This function gives the tombstone of a record. */
function tombstone(record: string): KafkaEntry {
  return { key: record, headers: {}, value: undefined };
}

/** This function makes the state of an empty topic. With `latest`, a read gives only the last record of each key. */
export function createKafkaIndex({ latest, now }: { readonly latest: boolean; readonly now: () => number }): KafkaIndex {
  const chains = new Map<string, Chain>();
  const live = new Set<number>();
  /** The put of the name of a record. A put with a mark has the name of its mark, and each other put has its own name. */
  const names = new Map<string, Link>();
  /** Each put with a mark, and the time when `due` last looked at it. The oldest time is first. */
  const marked = new Map<Link, number>();
  const watched = new Map<string, boolean>();
  let head = 0;

  const chainOf = (key: string): Chain => {
    const found = chains.get(key);
    if (found !== undefined) return found;
    const made: Chain = { links: [], there: new Set(), waste: new Set() };
    chains.set(key, made);
    return made;
  };
  const last = (key: string): Link | undefined => {
    const link = chains.get(key)?.links.at(-1);
    return link?.mark === undefined ? link : undefined;
  };
  /** This function gives the index of the first link at a position or after it. */
  const indexAt = (links: readonly Link[], position: number): number => {
    let [low, high] = [0, links.length];
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (links[middle]!.position < position) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const linkAt = (key: string, position: number): Link | undefined => {
    const links = chains.get(key)?.links ?? [];
    const link = links[indexAt(links, position)];
    return link?.position === position ? link : undefined;
  };

  /** This function adds a put that counts. The put of a late mark can be older than the puts that the chain has. */
  const add = (key: string, link: Link): void => {
    const { links, there } = chainOf(key);
    const index = indexAt(links, link.position);
    // Only the last put of a key is live in such a topic.
    if (latest && index > 0) live.delete(links[index - 1]!.position);
    links.splice(index, 0, link);
    there.add(link);
    if (link.record !== "") names.set(link.record, link);
    head = Math.max(head, link.position);
  };

  const drop = (record: string): void => {
    const key = logKey(record);
    const chain = chains.get(key);
    if (chain === undefined) return;
    chain.waste.delete(record);
    // A tombstone of a put with no mark comes only after a long stop of this process, when the mark is gone too.
    const link = names.get(record);
    names.delete(record);
    if (link !== undefined) {
      chain.links.splice(indexAt(chain.links, link.position), 1);
      chain.there.delete(link);
      marked.delete(link);
      live.delete(link.position);
    }
    if (chain.links.length === 0 && chain.waste.size === 0) chains.delete(key);
  };

  return {
    clear() {
      chains.clear();
      live.clear();
      names.clear();
      marked.clear();
      head = 0;
    },
    apply(records) {
      const dropped = new Set(records.filter((record) => record.value === undefined).map((record) => record.key));
      const steps: { readonly position: number; run(): void }[] = [];
      const step = (position: number, run: () => void): void => void steps.push({ position, run });
      const found = new Set<number>();
      const marks: { readonly target: number; readonly position: number; readonly record: string }[] = [];
      for (const { offset, key: record, headers, value } of records) {
        const position = offset + 1;
        const { expected, removed } = headers;
        if (value === undefined) step(position, () => drop(record));
        else if (removed !== undefined) marks.push({ target: Number(removed), position, record });
        else if (expected !== undefined && !dropped.has(record)) {
          found.add(position);
          step(position, () => {
            const key = logKey(record);
            const counts = (last(key)?.position ?? 0) === Number(expected);
            if (watched.has(record)) watched.set(record, counts);
            if (!counts) return void chainOf(key).waste.add(record);
            add(key, { position, record, expected: Number(expected), body: latest ? value : undefined, mark: undefined, markedAt: 0 });
            live.add(position);
          });
        }
      }
      for (const { target, position, record } of marks) {
        const key = logKey(record);
        if (!found.has(target) && linkAt(key, target) === undefined && !dropped.has(record)) {
          // The put has a tombstone. The mark tells that it counted at its position.
          found.add(target);
          step(target, () => add(key, { position: target, record: "", expected: 0, body: undefined, mark: undefined, markedAt: 0 }));
        }
        step(position, () => {
          const link = linkAt(key, target);
          if (link === undefined) return;
          if (link.mark === undefined) {
            link.mark = record;
            link.markedAt = now();
            marked.set(link, link.markedAt);
            names.set(record, link);
            names.delete(link.record);
            chainOf(key).there.delete(link);
            live.delete(target);
          } else chainOf(key).waste.add(record);
        });
      }
      // The put of a mark can be at a position before the first record of this list.
      steps.sort((a, b) => a.position - b.position);
      for (const { run } of steps) run();
      for (const { offset, key: record } of records) if (watched.has(record) && dropped.has(record)) {
        // Another process removed the put before this process read it. Only a put that counted has a mark.
        watched.set(record, marks.some((mark) => mark.target === offset + 1) || watched.get(record)!);
      }
    },
    last,
    isLive: (position) => live.has(position),
    head: () => head,
    removal(key, position, name) {
      const link = linkAt(key, position);
      if (link === undefined || link.mark !== undefined) return [];
      return [{ key: `${name()}${key}`, headers: { removed: String(position) }, value: "" }, tombstone(link.record)];
    },
    tidy(key, name) {
      const chain = chains.get(key);
      if (chain === undefined) return [];
      const { links, waste } = chain;
      const there = [...chain.there].sort((a, b) => a.position - b.position);
      const needed = new Set([head, ...there.map((link) => link.expected)]);
      const kept = links.findIndex((link) => link.mark === undefined || needed.has(link.position) || now() - link.markedAt < MARK_STAY_MS);
      return [
        // The void puts go first, because a mark that stays can be the only proof that they are void.
        ...[...waste].map(tombstone),
        ...(latest ? there.slice(0, -1).flatMap((link) => this.removal(key, link.position, name)) : []),
        ...links.slice(0, kept < 0 ? links.length : kept).map((link) => tombstone(link.mark!)),
      ];
    },
    due(limit) {
      const keys = new Set<string>();
      for (const [link, at] of marked) {
        if (keys.size >= limit || now() - at < MARK_STAY_MS) break;
        keys.add(logKey(link.mark!));
        // The put goes to the end of the map, so a mark that must stay does not stop the next ones.
        marked.delete(link);
        marked.set(link, now());
      }
      return [...keys];
    },
    watch: (record) => void watched.set(record, false),
    verdict(record) {
      const counts = watched.get(record) === true;
      watched.delete(record);
      return counts;
    },
  };
}
