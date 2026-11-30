import { BASIC_PAGES, type ShootProduct } from "./kit.ts";

// OB/GYN OS: add its pages and a record finder as they're built.
export const obgyn: ShootProduct = {
  id: "obgyn",
  port: 5184,
  role: "owner",
  importEntity: "patient",
  pages: [...BASIC_PAGES, ["calendar", "/calendar"], ["patients", "/patients"]],
};
