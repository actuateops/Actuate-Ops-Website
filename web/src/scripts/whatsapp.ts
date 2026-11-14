// The floating WhatsApp button (components/WhatsAppFloat.astro). It shows
// only while nothing that already offers WhatsApp is on screen: anything
// marked [data-wa-hide], such as the hero, "Talk to us", the closing band and
// the footer. So it appears once the visitor is into the page, and never
// doubles up with a WhatsApp link they can already see.

const button = document.querySelector<HTMLElement>("[data-wa-float]");

if (button) {
  const blockers = [...document.querySelectorAll<HTMLElement>("[data-wa-hide]")];
  const onScreen = new Set<Element>();
  const update = () => button.classList.toggle("is-shown", onScreen.size === 0);

  if ("IntersectionObserver" in window && blockers.length) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) onScreen.add(e.target);
        else onScreen.delete(e.target);
      }
      update();
    });
    for (const b of blockers) io.observe(b);
  } else {
    update();
  }
}
