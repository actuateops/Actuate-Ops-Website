// Behaviour for every town page. Each module finds its elements through data
// attributes and does nothing when they aren't on the page. Everything works
// without JavaScript; these only add tips, zoom, parallax and the Pause motion
// memory. See docs/redesign/COMPONENTS.md (Scripts).
import { initMotion } from "./motion.ts";
import { initTips } from "./tip.ts";
import { initZoom } from "./zoom.ts";
import { initParallax } from "./parallax.ts";
import { initFrame } from "./frame.ts";

initMotion();
initFrame();
initTips();
initZoom();
initParallax();
