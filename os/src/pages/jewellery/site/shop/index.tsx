// The online shop on the studio's website (module "shop"), from the
// contract in shared/products/jewellery/shop.ts: the shop with filters and
// a plain-words search (`shop`), a piece's page with "Try it on"
// (`shop?piece=<id>`), the bag (`cart`) and checkout with the payment step
// (`checkout`). Every price comes from the Worker at today's rate; the bag
// keeps only ids. With the module off (GET …/shop answers { on: false })
// these screens say so and point to the catalogue, the home screen keeps
// its catalogue, and nothing else on the website changes.
import type { ComponentType } from "react";
import type { NavItem, Screen, ScreenProps } from "../../../../site/registry.ts";
import { cartScreen } from "./cart.tsx";
import { checkoutScreen } from "./checkout.tsx";
import { shopScreen } from "./screens.tsx";
import { PhoneShopPieces, ShopHomeWidget } from "./widgets.tsx";

export const SHOP_SCREENS: Screen[] = [shopScreen, cartScreen, checkoutScreen];
export const SHOP_NAV: NavItem[] = [{ id: "shop", label: "Shop online", icon: "tag", to: "shop" }];
/** The home's catalogue widget, as the shop while it takes orders (the home screen shows at most 7 in all). */
export const SHOP_WIDGETS: ComponentType<ScreenProps>[] = [ShopHomeWidget];
/** On phones, the row of three pieces, from the shop while it takes orders. */
export const SHOP_PHONE_WIDGETS: ComponentType<ScreenProps>[] = [PhoneShopPieces];
