// The frame around every page: close the phone menu after a link is chosen,
// and scroll the bottom bar so the current place is in view.
export function initFrame() {
  const menu = document.getElementById("town-menu");
  for (const link of document.querySelectorAll("[data-menu-link]")) {
    link.addEventListener("click", () => menu?.hidePopover?.());
  }
  const bar = document.querySelector<HTMLElement>("[data-bottombar]");
  const cur = bar?.querySelector<HTMLElement>("[aria-current], [data-active]");
  if (bar && cur && bar.scrollWidth > bar.clientWidth) {
    bar.scrollLeft = cur.offsetLeft - bar.clientWidth / 2 + cur.clientWidth / 2;
  }
}
