// The graphics and video playbook: one round of everyday visuals (social
// templates, banners, print items and short videos) in the client's brand,
// each approved before use, delivered in the sizes every place needs.
import type { Playbook } from "./types.ts";

export const GRAPHICS: Playbook = {
  service: "graphics",
  name: "Graphics and video",
  about: "The everyday visuals a business needs, in your brand style: social post and story templates, banners for your website, ads and marketplaces, print items, and short product or explainer videos. You approve each piece, and get every file in the sizes each place needs.",
  billing: "one_time",
  stages: [
    {
      name: "Brief",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree what you need, where each piece will be used, and who approves it." },
        { title: "List of pieces and sizes", start: 1, days: 3, show_client: true, priority: "high", description: "Every piece with where it goes and its size, for you to confirm." },
        { title: "Collect brand files, photos and footage", start: 1, days: 5, show_client: true, priority: "high", description: "Everything you send goes into your files library in the portal." },
      ],
    },
    {
      name: "Templates",
      colour: "purple",
      items: [
        { title: "Social post and story templates", start: 4, days: 6, show_client: true, priority: "high", description: "Templates for posts and stories your team can reuse, for your approval." },
        { title: "Changes from your feedback", start: 10, days: 3, show_client: true, priority: "medium", description: "We make the changes you asked for and send the templates again." },
      ],
    },
    {
      name: "Banners and print",
      colour: "orange",
      items: [
        { title: "Banners for your website, ads and marketplaces", start: 8, days: 6, show_client: true, priority: "high", description: "Banners in the sizes each place needs, for your approval." },
        { title: "Print items", start: 10, days: 6, show_client: true, priority: "medium", description: "Flyers, brochures or catalogue pages, ready for your printer." },
        { title: "Print checks", start: 16, days: 2, show_client: false, priority: "medium", description: "Colours, margins and resolution checked against your printer's requirements before anything is printed." },
      ],
    },
    {
      name: "Video",
      colour: "pink",
      items: [
        { title: "Video scripts", start: 8, days: 4, show_client: true, priority: "high", description: "A short script and shot list for each video, for your approval." },
        { title: "Filming or footage", start: 12, days: 5, show_client: true, priority: "medium", description: "We film at your premises on a day we agree, or work from the footage you send." },
        { title: "Edit, captions and music", start: 17, days: 6, show_client: true, priority: "high", description: "Each video edited, with captions and licensed music." },
        { title: "Video review", start: 23, days: 3, show_client: true, priority: "high", description: "You watch each video and tell us what to change." },
      ],
    },
    {
      name: "Final files",
      colour: "green",
      items: [
        { title: "Final approval", start: 26, days: 2, show_client: true, priority: "high", description: "You approve every finished piece." },
        { title: "Files sized for every place", start: 27, days: 3, show_client: true, priority: "medium", description: "Every piece exported in the sizes and formats each place needs, in your files library." },
      ],
    },
  ],
  deliverables: [
    { title: "Social media templates", kind: "design", stage: "Templates", item: "Social post and story templates" },
    { title: "Banners", kind: "design", stage: "Banners and print", item: "Banners for your website, ads and marketplaces" },
    { title: "Print items", kind: "design", stage: "Banners and print", item: "Print items" },
    { title: "Video scripts", kind: "copy", stage: "Video", item: "Video scripts" },
    { title: "Videos", kind: "video", stage: "Video", item: "Edit, captions and music" },
    { title: "Final files", kind: "other", stage: "Final files", item: "Files sized for every place" },
  ],
  requests: [
    { title: "Who approves the work", details: "One person who approves each piece, and how they'd like us to reach them.", due: 2 },
    { title: "Logo and brand guide", details: "Your logo in the best format you have, and your brand colours, fonts and guide.", due: 2 },
    { title: "Products and messages to feature", details: "The products, offers and messages each piece should show.", due: 3 },
    { title: "Photos and footage", details: "Your best photos and any video clips, and whether anyone shown must give permission.", due: 5 },
    { title: "Your printer's requirements", details: "If anything will be printed: your printer's name, and the sizes and file format they need.", due: 10 },
  ],
  access: [],
};
