/**
 * The sentences of a text for a voice. This file starts no process and reads no file, so a browser can use it.
 */

import { splitPassages } from "@mark1russell7/text/passage";

/** The most words of one sound. A longer sentence makes a person wait too long for its sound. */
const MAX_WORDS = 50;

/** The most characters of one sound. Chinese and Japanese have no space between words, so the count of words does not limit them. */
const MAX_CHARACTERS = 400;

/** This function cuts a long line between two words, also in a language with no spaces. One word that is too long gets cuts inside it. */
function cutLong(line: string): string[] {
  if (line.length <= MAX_CHARACTERS) return [line];
  const parts = [""];
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: "word" }).segment(line)) {
    const pieces = segment.length <= MAX_CHARACTERS ? [segment] : [...new Intl.Segmenter().segment(segment)].map((each) => each.segment);
    for (const piece of pieces) {
      if (parts.at(-1)!.length + piece.length > MAX_CHARACTERS) parts.push("");
      parts[parts.length - 1] += piece;
    }
  }
  return parts.map((part) => part.trim());
}

/** A short number or one letter with a point. It can be the start of a list item or of a name, so it ends no sentence. */
const NO_END = /(?:^|\s)(?:\p{N}{1,2}|\p{L})\.\s+$/u;

const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });

/** This function cuts a text after each sentence. A number of a list and an initial stay with the text after them. */
function segmentsOf(text: string): string[] {
  const parts: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    if (parts.length > 0 && NO_END.test(parts.at(-1)!)) parts[parts.length - 1] += segment;
    else parts.push(segment);
  }
  return parts;
}

/**
 * This function gives the sentences of a text, each on one line. A part with no letter and no digit goes away, because the
 * engine makes no sound of it. A text in the format `[[x]]` is a list of phonemes for the engine, so a space goes between
 * the brackets.
 */
export function sentencesOf(text: string): string[] {
  const paragraphs = text.split(/\n\s*\n/);
  const sentences = paragraphs.flatMap((paragraph) => segmentsOf(paragraph.replace(/[\p{Cc}\s]+/gu, " ")));
  return sentences
    .flatMap((sentence) => splitPassages(sentence, { maxWords: MAX_WORDS }))
    .flatMap((part) => cutLong(part.text))
    .map((part) => part.replace(/\[(?=\[)/g, "[ "))
    .filter((line) => /[\p{L}\p{N}]/u.test(line));
}

/** The most characters that wait for the end of a sentence. A list or a table can have no such end. */
const MAX_WAITING = 2_000;

/** The end of a sentence with a space after it, or the end of a paragraph. */
const AT_END = /[.!?…。！？]["'”’)\]]*\s+$|\n\s*\n\s*$/u;

/** The cut of a text that arrives in parts. */
export interface SpokenCutter {
  /** This function adds a part, and gives the sentences that are complete. */
  push(part: string): string[];
  /** This function gives the sentences of the rest. */
  end(): string[];
}

/**
 * This function makes the cut of a text that arrives in parts, for example the answer of a language model. A sentence is
 * complete at a space after its end. So the parts "3." and "14" stay one number, and a sentence does not wait for the next
 * one while the model works.
 */
export function createSpokenCutter(): SpokenCutter {
  let waiting = "";
  const take = (length: number): string[] => {
    const text = waiting.slice(0, length);
    waiting = waiting.slice(length);
    return sentencesOf(text);
  };
  return {
    push(part) {
      waiting += part;
      if (AT_END.test(waiting) && !NO_END.test(waiting)) return take(waiting.length);
      const last = waiting.length - (segmentsOf(waiting).at(-1)?.length ?? 0);
      if (waiting.length - last <= MAX_WAITING) return last === 0 ? [] : take(last);
      // The cut goes after a space. A text with no space stays whole up to this place
      const space = waiting.search(/\s\S*$/);
      return take(space > last ? space + 1 : waiting.length);
    },
    end: () => take(waiting.length),
  };
}
