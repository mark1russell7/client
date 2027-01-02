/** The prepared notes of a sales meeting about a product that does not exist. */

import type { NotesTalkOptions } from "@procedures/talk";

export const MEETING: NotesTalkOptions = {
  name: "Ada",
  names: ["Aida", "Ada's", "Eda"],
  notes: [
    { title: "Price of the plans", words: ["cost", "pay", "money"], text: "The team plan costs 20 dollars for each person in a month. The first month is free." },
    { title: "Setup time", words: ["install", "start", "long", "begin"], text: "The setup takes one day. A person of our team does it with you." },
    { title: "Data and privacy", words: ["store", "security", "private", "server"], text: "All data stays on the computers of the customer. We store no copy." },
    { title: "Support hours", words: ["help", "phone", "problem"], text: "The support answers from eight in the morning to six in the evening, on each work day." },
  ],
};
