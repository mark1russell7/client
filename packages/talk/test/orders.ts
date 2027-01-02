/** Ten talks of a person with the sample shop. Each talk changes the order one time. A person wrote the totals from the menu. */

/** One scripted talk. */
export interface ScriptedTalk {
  readonly name: string;
  /** The texts of the person, in sequence. */
  readonly person: readonly string[];
  /** The lines of the complete order, with their prices. */
  readonly lines: readonly (readonly [text: string, total: string])[];
  readonly total: string;
}

const END = ["That's all.", "Yes, that's right."];

export const TEN_TALKS: readonly ScriptedTalk[] = [
  { name: "a larger size", person: ["Hi, can I get a medium margherita, please?", "Make it a large one.", ...END], lines: [["1 large Margherita pizza", "$16.00"]], total: "$16.00" },
  {
    name: "one more cola",
    person: ["Two small pepperoni pizzas and a cola.", "Make that two colas.", ...END],
    lines: [["2 small pepperoni pizzas", "$21.00"], ["2 colas", "$4.50"]],
    total: "$25.50",
  },
  { name: "one line less", person: ["I'd like a large veggie pizza and a garlic bread.", "Remove the garlic bread.", ...END], lines: [["1 large veggie pizza", "$17.50"]], total: "$17.50" },
  { name: "one topping more", person: ["One medium margherita.", "Add mushrooms to the margherita.", ...END], lines: [["1 medium Margherita pizza with mushrooms", "$13.75"]], total: "$13.75" },
  {
    name: "a part left out",
    person: ["A small veggie pizza and a water.", "No onions on the veggie pizza, please.", ...END],
    lines: [["1 small veggie pizza with no onions", "$10.00"], ["1 bottle of water", "$1.50"]],
    total: "$11.50",
  },
  {
    name: "a different item",
    person: ["A green salad and two colas.", "Change the salad to garlic bread.", ...END],
    lines: [["1 garlic bread", "$4.75"], ["2 colas", "$4.50"]],
    total: "$9.25",
  },
  { name: "one pizza in place of another", person: ["A large pepperoni pizza.", "Actually, a large veggie instead of the pepperoni.", ...END], lines: [["1 large veggie pizza", "$17.50"]], total: "$17.50" },
  { name: "a size after a question", person: ["I want a margherita.", "Medium.", "Sorry, make it small.", ...END], lines: [["1 small Margherita pizza", "$9.00"]], total: "$9.00" },
  {
    name: "a change after the read-back",
    person: ["Two medium margheritas with olives.", "That's all.", "No, take the olives off.", "Yes."],
    lines: [["2 medium Margherita pizzas", "$25.00"]],
    total: "$25.00",
  },
  {
    name: "one cola less",
    person: ["Four colas and a small pepperoni pizza with extra cheese.", "Remove one cola.", ...END],
    lines: [["3 colas", "$6.75"], ["1 small pepperoni pizza with extra cheese", "$12.50"]],
    total: "$19.25",
  },
];
