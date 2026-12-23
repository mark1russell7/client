/**
 * The drafts of an answer: the model writes a request between `<draft>` and `</draft>`, and the page shows it with a button.
 *
 * - A draft goes nowhere by itself. Only the press of the button calls `copilot.handoff`.
 * - The tags do not go to the reader. The text of the answer comes at once, and only the start of a tag waits.
 */

/** The most characters of the title and of the text of a draft. */
export const COPILOT_TITLE_MAX = 200;
export const COPILOT_DRAFT_MAX = 20_000;

/** A request that the copilot wrote. It goes nowhere until the person sends it. */
export interface CopilotDraft {
  readonly title: string;
  readonly text: string;
}

/** An event of the splitter: a part of the text, or a full draft. */
export type DraftEvent = { readonly type: "text"; readonly text: string } | ({ readonly type: "draft" } & CopilotDraft);

const OPEN = "<draft>";
const CLOSE = "</draft>";

/** This function gives a line with no marks and no spaces at its ends. It goes from each end, so a long run in the line costs no more time. */
function bareTitle(line: string): string {
  let start = 0;
  let end = line.length;
  while (start < end && /[#*\s]/.test(line.charAt(start))) start += 1;
  while (end > start && /[*\s]/.test(line.charAt(end - 1))) end -= 1;
  return line.slice(start, end);
}

/** This function gives the title and the text of a draft block, or undefined for a block with no words. */
export function draftOf(block: string): CopilotDraft | undefined {
  const [first = "", ...rest] = block.trim().split("\n");
  const title = bareTitle(first).slice(0, COPILOT_TITLE_MAX);
  if (title === "") return undefined;
  const text = rest.join("\n").trim().slice(0, COPILOT_DRAFT_MAX);
  return { title, text: text === "" ? title : text };
}

/**
 * The split of an answer into its text and its drafts. The text comes in parts, so a tag can be in two parts. The splitter holds back
 * only the end of a part that can be the start of a tag. Thus no other text waits.
 */
export class DraftSplitter {
  private held = "";
  private inside = false;

  /** This function takes one part of the answer, and gives the events that are complete. */
  push(part: string): DraftEvent[] {
    this.held += part;
    const out: DraftEvent[] = [];
    for (;;) {
      const tag = this.inside ? CLOSE : OPEN;
      const at = this.held.indexOf(tag);
      if (at < 0) break;
      out.push(...this.part(this.held.slice(0, at)));
      this.held = this.held.slice(at + tag.length);
      this.inside = !this.inside;
    }
    if (this.inside) return out;
    let keep = Math.min(this.held.length, OPEN.length - 1);
    while (keep > 0 && !OPEN.startsWith(this.held.slice(-keep))) keep--;
    out.push(...this.part(this.held.slice(0, this.held.length - keep)));
    this.held = this.held.slice(this.held.length - keep);
    return out;
  }

  /** This function gives the rest at the end of the answer. A draft with no end tag is a draft too. */
  flush(): DraftEvent[] {
    const rest = this.held;
    this.held = "";
    const out = this.part(rest);
    this.inside = false;
    return out;
  }

  private part(text: string): DraftEvent[] {
    if (!this.inside) return text === "" ? [] : [{ type: "text", text }];
    const draft = draftOf(text);
    return draft === undefined ? [] : [{ type: "draft", ...draft }];
  }
}
