/**
 * A context of OpenTelemetry that adds one value to another context without a copy of it.
 *
 * `setValue()` of the API copies a `Map` for each new value. A step of `client.chain` adds three values: the span of the
 * step, the span of the call and the scope of the call. The copies were a tenth of the bytes of a step.
 */
import type { Context } from "@opentelemetry/api";

/**
 * The most links before the next value drops the hidden values. A loop that starts its next round in its own context adds
 * links in each round. The drop keeps only the newest value of each key, so the loop does not keep the spans of its old rounds.
 */
export const MAX_LINKS = 32;

/** One value over a context. For a reader, a key with the value `undefined` is the same as a key without a value. */
class LinkedContext implements Context {
  private readonly below: Context;
  private readonly key: symbol;
  private readonly value: unknown;
  /** The count of the links from this one down to the first context of another class. */
  private readonly links: number;

  constructor(below: Context, key: symbol, value: unknown) {
    this.below = below;
    this.key = key;
    this.value = value;
    this.links = below instanceof LinkedContext ? below.links + 1 : 1;
  }

  getValue(key: symbol): unknown {
    let at: Context = this;
    while (at instanceof LinkedContext) {
      if (at.key === key) return at.value;
      at = at.below;
    }
    return at.getValue(key);
  }

  setValue(key: symbol, value: unknown): Context {
    return new LinkedContext(this.links < MAX_LINKS ? this : this.newest(), key, value);
  }

  deleteValue(key: symbol): Context {
    return this.setValue(key, undefined);
  }

  /** This function gives the same values in new links, with one link for each key. */
  private newest(): Context {
    const values = new Map<symbol, unknown>();
    let at: Context = this;
    for (; at instanceof LinkedContext; at = at.below) if (!values.has(at.key)) values.set(at.key, at.value);
    for (const [key, value] of values) at = new LinkedContext(at, key, value);
    return at;
  }
}

/** A context with the values of another context. A value that a caller adds to it is a link. */
class LinkBase implements Context {
  private readonly from: Context;

  constructor(from: Context) {
    this.from = from;
  }

  getValue(key: symbol): unknown {
    return this.from.getValue(key);
  }

  setValue(key: symbol, value: unknown): Context {
    return new LinkedContext(this.from, key, value);
  }

  deleteValue(key: symbol): Context {
    return this.setValue(key, undefined);
  }
}

/** This function gives a context with the values of `from`. `setValue()` of the result, and of each context after it, makes no copy. */
export function linked(from: Context): Context {
  return from instanceof LinkedContext ? from : new LinkBase(from);
}
