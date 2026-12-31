// Inside a BoardTable cell the cell itself is the tab stop (a roving
// tabindex), so the controls in it leave the Tab order and open with Enter.
// Cell components read this to know where they are.
import { createContext, useContext } from "react";
export const InGrid = createContext(false);
export const useInGrid = (): boolean => useContext(InGrid);
/** Marks the control Enter opens in a board cell. */
export const EDIT_ATTR = "data-cell-edit";
