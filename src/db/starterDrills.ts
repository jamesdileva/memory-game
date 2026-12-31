import type { Drill } from "../types/game";

export interface StarterDrill {
  drill: Drill;
  prompt: string;
  answer: string;
}

export const STARTER_REVIEW_ITEMS: StarterDrill[] = [
  {
    drill: "errands",
    prompt: "Thursday shopping list",
    answer: "milk, eggs, bread, coffee, batteries",
  },
  {
    drill: "errands",
    prompt: "Weekend to-do list",
    answer:
      "return the parcel, book the dentist, water the plants, pay the bill",
  },
  {
    drill: "instructions",
    prompt: "Steps to reset the router",
    answer: "unplug it, wait ten seconds, plug it in, wait for the lights",
  },
  {
    drill: "instructions",
    prompt: "Steps to pack for a weekend trip",
    answer: "passport, charger, toothbrush, two t-shirts",
  },
  {
    drill: "numbers",
    prompt: "Studio door code",
    answer: "4829",
  },
  {
    drill: "numbers",
    prompt: "Wi-Fi password",
    answer: "bramble7kite",
  },
  {
    drill: "names",
    prompt: "Barista with glasses and a beard",
    answer: "Priya",
  },
  {
    drill: "names",
    prompt: "Neighbour who fixes bicycles",
    answer: "Tomas",
  },
];