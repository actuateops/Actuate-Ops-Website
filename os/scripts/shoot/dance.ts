import { BASIC_PAGES, type ShootProduct } from "./kit.ts";

// Dance OS: add its pages and a record finder as they're built.
export const dance: ShootProduct = {
  id: "dance",
  port: 5185,
  role: "owner",
  importEntity: "student",
  pages: [...BASIC_PAGES],
};
