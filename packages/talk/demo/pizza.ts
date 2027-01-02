/** The menu of a pizza shop that does not exist. All the names and prices are made up. */

import { readMenu, type Menu } from "@procedures/talk";

const sizes = (small: number, medium: number, large: number) => [
  { id: "small", name: "small", words: ["little"], price: small },
  { id: "medium", name: "medium", words: ["regular"], price: medium },
  { id: "large", name: "large", words: ["big"], price: large },
];
const toppings = ["mushrooms", "olives", "pepperoni", "onions", "peppers", "extra-cheese"];

export const PIZZA_MENU: Menu = readMenu({
  format: "talk-menu/1",
  name: "Sample Pizza",
  money: { unit: "USD", digits: 2, whole: ["dollar", "dollars"], part: ["cent", "cents"] },
  items: [
    { id: "margherita", name: "Margherita pizza", words: ["margherita", "margarita", "margarita pizza", "cheese pizza"], about: "It has tomato, mozzarella and basil.", sizes: sizes(900, 1250, 1600), options: toppings, has: ["basil"] },
    { id: "pepperoni-pizza", name: "pepperoni pizza", words: ["pepperoni"], about: "It has tomato, mozzarella and pepperoni.", sizes: sizes(1050, 1425, 1825), options: toppings.filter((id) => id !== "pepperoni") },
    { id: "veggie", name: "veggie pizza", words: ["veggie", "vegetable pizza", "vegetarian pizza"], about: "It has mushrooms, peppers and onions, and no meat.", sizes: sizes(1000, 1375, 1750), options: ["olives", "extra-cheese"], has: ["mushrooms", "peppers", "onions"] },
    { id: "salad", name: "green salad", words: ["salad"], price: 650, options: ["olives", "onions"] },
    { id: "garlic-bread", name: "garlic bread", price: 475 },
    { id: "cola", name: "cola", words: ["coke"], price: 225 },
    { id: "water", name: "bottle of water", many: "bottles of water", words: ["water"], price: 150 },
  ],
  options: [
    { id: "mushrooms", name: "mushrooms", words: ["mushroom"], price: 125 },
    { id: "olives", name: "olives", words: ["olive"], price: 110 },
    { id: "pepperoni", name: "pepperoni slices", words: ["pepperoni"], price: 190 },
    { id: "onions", name: "onions", words: ["onion"], price: 80 },
    { id: "peppers", name: "peppers", words: ["pepper", "bell peppers"], price: 95 },
    { id: "extra-cheese", name: "extra cheese", words: ["cheese", "mozzarella"], price: 200 },
    { id: "basil", name: "basil", price: 0 },
  ],
});
