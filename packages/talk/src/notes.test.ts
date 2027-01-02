/** The helper of a meeting: silent until a person says its name, and it says only its notes. */

import { describe, expect, it } from "vitest";
import { MEETING } from "../demo/meeting.ts";
import { demoTalks } from "../demo/talks.ts";
import { hostOf } from "../test/host.js";
import { createNotesTalk, type TalkOutput } from "./index.js";

const host = hostOf(demoTalks(false));
const [PRICE, SETUP, DATA, SUPPORT] = MEETING.notes.map((note) => note.text);

describe("the helper of a meeting", () => {
  it("says a note after its name, and is silent in between", async () => {
    const meeting: readonly (readonly [text: string, say: readonly string[]])[] = [
      ["Thank you all for coming today.", []],
      ["The price is a question that we get a lot.", []],
      ["Ada, what does the team plan cost?", [PRICE!]],
      ["That is good to know.", []],
      ["How long does the setup take?", []],
      ["Can you tell us that, Ada? How long is the setup?", [SETUP!]],
      ["Ada?", ["Yes?"]],
      ["Where is our data stored?", [DATA!]],
      ["And the support hours?", []],
      ["Aida, when can we phone the support?", [SUPPORT!]],
      ["Ada, who won the football match?", ["I have no note about that."]],
      ["Our adapter is in Canada.", []],
      // A word of the text of a note is not its subject
      ["Ada, who is our best customer?", ["I have no note about that."]],
      ["Ada, who is the person at the door?", ["I have no note about that."]],
    ];
    let { state, say, missed } = await host.start<TalkOutput>("meeting");
    expect(say).toEqual([]);
    // A sound that the speech engine could not read is not a call of its name
    expect(missed).toBeUndefined();
    expect((await host.start<TalkOutput>("pizza")).missed).toEqual(["I did not hear that. Please say it again."]);
    for (const [text, expected] of meeting) {
      const answer = await host.turn<TalkOutput>("meeting", state, text);
      expect([text, answer.say]).toEqual([text, expected]);
      expect(answer.done).toBe(false);
      state = answer.state;
    }
  });

  it("refuses a state of another talk, and needs a name", async () => {
    const { state } = await host.start("pizza");
    await expect(host.turn("meeting", state, "Ada?")).rejects.toThrow("Start the talk again");
    expect(() => createNotesTalk({ name: " ", notes: [] })).toThrow(RangeError);
  });

  it("has no answer with no notes", () => {
    const talk = createNotesTalk({ name: "Ada", notes: [] });
    expect(talk.turn(talk.start().state, "Ada, what is the price?", undefined as never)).toMatchObject({ say: ["I have no note about that."] });
  });
});
