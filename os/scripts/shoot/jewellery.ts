import { BASIC_PAGES, type ShootProduct } from "./kit.ts";

// Jewellery OS: add its pages and a record finder as they're built.
export const jewellery: ShootProduct = {
  id: "jewellery",
  port: 5186,
  role: "owner",
  importEntity: "customer",
  pages: [...BASIC_PAGES],
};
