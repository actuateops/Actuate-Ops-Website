// The online shop on the studio's website (module "shop"). Stub: replaced
// by the shop website build. Screens, menu entries and home widgets it adds.
import type { ComponentType } from "react";
import type { NavItem, Screen, ScreenProps } from "../../../../site/registry.ts";

export const SHOP_SCREENS: Screen[] = [];
export const SHOP_NAV: NavItem[] = [];
/** Home widgets it adds (the home screen shows at most 7 in all). */
export const SHOP_WIDGETS: ComponentType<ScreenProps>[] = [];
export const SHOP_PHONE_WIDGETS: ComponentType<ScreenProps>[] = [];
