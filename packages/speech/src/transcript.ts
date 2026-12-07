/**
 * A transcript as data: the segments of a recording, each with its speaker, its start, its end,
 * its text and a confidence from 0 to 1. The functions of this file are pure: they start no
 * process and read no file, so a browser can use them.
 */

/** One segment of a transcript. */
export interface TranscriptSegment {
  /** The label of the speaker, for example the name of a member of a call. */
  readonly speaker: string;
  /** The start of the segment, in seconds from the start of its recording. */
  readonly start: number;
  /** The end of the segment, in seconds from the start of its recording. */
  readonly end: number;
  /** The text of the segment, with no space at its start or end. */
  readonly text: string;
  /** The mean probability of the words of the segment, from 0 to 1. */
  readonly confidence: number;
}

/** A transcript: its segments in the order of their start. */
export interface Transcript {
  /** The language of the speech, for example `en`. A merge of tracks in different languages has no language. */
  readonly language?: string | undefined;
  readonly segments: readonly TranscriptSegment[];
}

/**
 * This function merges the transcripts of the tracks of one recording, one track for each speaker,
 * into one transcript. The order is the start, then the end, then the order of the tracks. Each
 * track must start at the same time. The merged transcript has a language only when all tracks
 * have the same language.
 */
export function mergeTracks(tracks: readonly Transcript[]): Transcript {
  const tagged = tracks.flatMap((track, index) => track.segments.map((segment, position) => ({ segment, index, position })));
  tagged.sort((a, b) => a.segment.start - b.segment.start || a.segment.end - b.segment.end || a.index - b.index || a.position - b.position);
  const languages = new Set(tracks.map((track) => track.language));
  const language = languages.size === 1 ? [...languages][0] : undefined;
  return { ...(language === undefined ? {} : { language }), segments: tagged.map((item) => item.segment) };
}

/**
 * This function gives the text of a transcript for a person: one line for each run of segments
 * of one speaker, as `speaker: text`.
 */
export function transcriptText(transcript: Transcript): string {
  const lines: { speaker: string; texts: string[] }[] = [];
  for (const segment of transcript.segments) {
    if (segment.text.length === 0) continue;
    const last = lines.at(-1);
    if (last !== undefined && last.speaker === segment.speaker) last.texts.push(segment.text);
    else lines.push({ speaker: segment.speaker, texts: [segment.text] });
  }
  return lines.map((line) => `${line.speaker}: ${line.texts.join(" ")}`).join("\n");
}
