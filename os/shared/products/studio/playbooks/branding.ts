// The branding playbook: discovery, logo concepts, refining one direction,
// then the brand kit the client keeps.
import type { Playbook } from "./types.ts";

export const BRANDING: Playbook = {
  service: "branding",
  name: "Branding",
  about: "A brand identity: what the brand stands for, a logo, colours and typefaces, and a brand kit with guidelines and templates. About six weeks, depending on how quickly choices are made.",
  billing: "one_time",
  stages: [
    {
      name: "Discovery",
      colour: "blue",
      items: [
        { title: "Discovery workshop", start: 0, days: 1, show_client: true, priority: "high", description: "We talk through your business, your customers, what sets you apart, and brands you like and dislike." },
        { title: "Brand questionnaire", start: 0, days: 4, show_client: true, priority: "medium", description: "A short set of questions for you and anyone else who should have a say." },
        { title: "Look at competitors and the market", start: 1, days: 4, show_client: false, priority: "medium", description: "How others in the market present themselves, to find room to stand out." },
        { title: "Brand brief", start: 5, days: 2, show_client: true, priority: "high", description: "One page on who the brand is for, what it should say and how it should feel, for you to approve." },
      ],
    },
    {
      name: "Concepts",
      colour: "purple",
      items: [
        { title: "Mood boards", start: 7, days: 3, show_client: true, priority: "medium", description: "A few visual directions to react to before any logo work starts." },
        { title: "Logo concepts", start: 10, days: 5, show_client: true, priority: "high", description: "Logo ideas, first in black and white so the shape works before colour is added." },
        { title: "Concepts presentation", start: 15, days: 1, show_client: true, priority: "high", description: "We walk you through each concept and how it answers the brief." },
        { title: "Your choice of direction", start: 16, days: 2, show_client: true, priority: "high", description: "You pick one direction, with notes on what to change." },
      ],
    },
    {
      name: "Refine",
      colour: "orange",
      items: [
        { title: "Refine the chosen logo", start: 18, days: 5, show_client: true, priority: "high", description: "The chosen logo worked up from your notes." },
        { title: "Colours and typefaces", start: 19, days: 4, show_client: true, priority: "medium", description: "A colour palette and typefaces that work on screen and in print." },
        { title: "Try it in real use", start: 22, days: 3, show_client: true, priority: "medium", description: "The logo on a website header, a business card, a social media post and a sign, to check it works at every size." },
        { title: "Final logo approval", start: 26, days: 2, show_client: true, priority: "critical", description: "You approve the final logo, colours and typefaces." },
      ],
    },
    {
      name: "Brand kit",
      colour: "green",
      items: [
        { title: "Logo files in every format", start: 28, days: 3, show_client: true, priority: "high", description: "Colour, black and white versions, for print and screen." },
        { title: "Brand guidelines", start: 28, days: 6, show_client: true, priority: "high", description: "A short guide to using the logo, colours, typefaces and tone of voice." },
        { title: "Templates", start: 31, days: 5, show_client: true, priority: "medium", description: "A business card, a letterhead and social media templates in the new style." },
        { title: "Brand kit handover", start: 37, days: 2, show_client: true, priority: "high", description: "Everything in your files library, with a short walkthrough." },
      ],
    },
  ],
  deliverables: [
    { title: "Brand brief", kind: "document", stage: "Discovery", item: "Brand brief" },
    { title: "Logo concepts", kind: "design", stage: "Concepts", item: "Logo concepts" },
    { title: "Final logo, colours and typefaces", kind: "design", stage: "Refine", item: "Refine the chosen logo" },
    { title: "Brand guidelines", kind: "document", stage: "Brand kit", item: "Brand guidelines" },
    { title: "Brand templates", kind: "design", stage: "Brand kit", item: "Templates" },
  ],
  requests: [
    { title: "Who signs off the brand", details: "Everyone who must approve the brand, so we can include them from the concepts stage.", due: 2 },
    { title: "Your current logo and materials", details: "Any logo, signs, brochures or packaging you use today, even if you plan to replace them.", due: 3 },
    { title: "Answers to the brand questionnaire", details: "Your answers to the questions we send after the workshop.", due: 4 },
    { title: "Brands you like and dislike", details: "A few brands, in any industry, whose look you like or dislike, with a line on why.", due: 4 },
  ],
  access: [],
};
