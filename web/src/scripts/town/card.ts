// The Share this card button on /card/neelesh. Phones (and browsers with a
// share menu) get the system share sheet with the card's link; elsewhere the
// link is copied and a status line says so. The button stays hidden when
// neither works, and without JavaScript, so it never does nothing.
// The label never changes; the result shows in the status line beside it.
const box = document.querySelector<HTMLElement>("[data-card-share]");
if (box) {
  const button = box.querySelector<HTMLButtonElement>("[data-card-share-button]")!;
  const status = box.querySelector<HTMLElement>("[data-card-share-status]")!;
  const { url = "", title = "", text = "", copied = "", failed = "" } = box.dataset;
  const data: ShareData = { title, text, url };
  const canShare = typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(data));
  const canCopy = typeof navigator.clipboard?.writeText === "function";
  if (canShare || canCopy) {
    box.hidden = false;
    button.addEventListener("click", async () => {
      status.textContent = "";
      if (canShare) {
        try {
          await navigator.share(data);
          return;
        } catch (e) {
          // Closing the share sheet is not an error.
          if ((e as DOMException).name === "AbortError") return;
          if (!canCopy) {
            status.textContent = failed;
            return;
          }
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = copied;
      } catch {
        status.textContent = failed;
      }
    });
  }
}
