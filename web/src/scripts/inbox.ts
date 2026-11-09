// The living inbox on the page. Messages start in the inbox; the visitor
// picks a lane for each, sees whether we'd agree and why, and can approve the
// ones a person handles. Moves animate (FLIP) unless motion is reduced.

import { approve, createState, place, score, scoreLine, sortRest, type Lane, type State } from "../lib/inbox.ts";

interface Data {
  items: { id: string; from: string; subject: string; detail: string; lane: Lane; why: string }[];
  lanes: Record<Lane, { short: string; label: string }>;
  /** Summary with {software}, {ai} and {you} placeholders. */
  done: string;
}

const root = document.querySelector<HTMLElement>("[data-inbox]");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

if (root) {
  const data = JSON.parse(root.querySelector("[data-inbox-data]")!.textContent!) as Data;
  const template = root.querySelector<HTMLTemplateElement>("[data-inbox-template]")!;
  const queue = root.querySelector<HTMLUListElement>("[data-inbox-queue]")!;
  const laneLists = Object.fromEntries(
    [...root.querySelectorAll<HTMLUListElement>("[data-lane]")].map((ul) => [ul.dataset.lane, ul]),
  ) as Record<Lane, HTMLUListElement>;
  const scoreEl = root.querySelector<HTMLElement>("[data-inbox-score]")!;
  const leftEl = root.querySelector<HTMLElement>("[data-inbox-left]")!;
  const sortBtn = root.querySelector<HTMLButtonElement>("[data-inbox-sort]")!;
  const resetBtn = root.querySelector<HTMLButtonElement>("[data-inbox-reset]")!;
  const chips = root.querySelector<HTMLElement>("[data-inbox-chips]")!;
  const donePanel = root.querySelector<HTMLElement>("[data-inbox-done]")!;
  const doneBody = root.querySelector<HTMLElement>("[data-inbox-done-body]")!;
  const count = (lane: Lane) => data.items.filter((i) => i.lane === lane).length;
  doneBody.textContent = data.done
    .replace("{software}", String(count("software")))
    .replace("{ai}", String(count("ai")))
    .replace("{you}", String(count("you")));
  const byId = new Map(data.items.map((i) => [i.id, i]));
  const els = new Map<string, HTMLLIElement>();
  let state: State = createState(data.items);

  // Swap the no-JavaScript sorted view for interactive cards.
  for (const ul of Object.values(laneLists)) ul.replaceChildren();
  root.classList.add("is-live");

  for (const item of data.items) {
    const li = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
    li.dataset.mail = item.id;
    li.querySelector(".mail-from")!.textContent = item.from;
    li.querySelector(".mail-subject")!.textContent = item.subject;
    li.querySelector(".mail-detail")!.textContent = item.detail;
    li.querySelector(".mail-why")!.textContent = item.why;
    const group = li.querySelector<HTMLElement>(".mail-actions")!;
    group.setAttribute("aria-label", `Who should handle “${item.subject}”?`);
    for (const b of li.querySelectorAll<HTMLButtonElement>("[data-pick]")) {
      const lane = b.dataset.pick as Lane;
      b.setAttribute("aria-label", `${data.lanes[lane].label}: “${item.subject}”`);
      b.addEventListener("click", () => commit(place(state, item.id, lane), item.id));
    }
    const approveBtn = li.querySelector<HTMLButtonElement>("[data-approve]")!;
    approveBtn.setAttribute("aria-label", `Approve “${item.subject}”`);
    approveBtn.addEventListener("click", () => {
      commit(approve(state, item.id, data.items));
      chip(approveBtn);
    });
    els.set(item.id, li);
    queue.appendChild(li);
  }

  /** Move cards with a FLIP animation: measure, move, then play back. */
  function flip(move: () => void) {
    if (reduced.matches) return move();
    const before = new Map([...els].map(([id, el]) => [id, el.getBoundingClientRect()]));
    move();
    for (const [id, el] of els) {
      const a = before.get(id)!;
      const b = el.getBoundingClientRect();
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (!dx && !dy) continue;
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
        { duration: 520, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
      );
    }
  }

  function render() {
    for (const card of state.cards) {
      const el = els.get(card.id)!;
      const item = byId.get(card.id)!;
      const target = card.placed ? laneLists[card.placed] : queue;
      if (el.parentElement !== target) target.appendChild(el);
      el.classList.toggle("is-placed", !!card.placed);
      const match = card.placed === item.lane;
      el.classList.toggle("is-match", !!card.placed && match);
      el.classList.toggle("is-miss", !!card.placed && !match);
      const verdict = el.querySelector<HTMLElement>(".mail-verdict")!;
      verdict.textContent = !card.placed
        ? ""
        : match
          ? card.byVisitor
            ? "We'd agree."
            : `Our call: ${data.lanes[item.lane].label.toLowerCase()}.`
          : `We'd give this to ${item.lane === "you" ? "a person" : item.lane === "ai" ? "AI" : "plain software"}.`;
      const approveBtn = el.querySelector<HTMLButtonElement>("[data-approve]")!;
      approveBtn.hidden = !card.placed || item.lane !== "you";
      approveBtn.disabled = card.approved;
      approveBtn.textContent = card.approved ? "Approved" : "Approve";
    }
    const s = score(state, data.items);
    scoreEl.textContent = `${scoreLine(s)}${s.approved ? ` ${s.approved} approved by you.` : ""}`;
    leftEl.textContent = s.remaining ? `${s.remaining} in the inbox` : "Inbox clear";
    sortBtn.hidden = s.remaining === 0;
    resetBtn.hidden = s.remaining === s.total;
    donePanel.hidden = s.remaining > 0;
  }

  function commit(next: State, focusId?: string) {
    flip(() => {
      state = next;
      render();
    });
    // Keep keyboard users in the stream: focus the next unsorted message.
    if (focusId) {
      const nextCard = state.cards.find((c) => !c.placed);
      const el = nextCard ? els.get(nextCard.id)?.querySelector<HTMLButtonElement>("[data-pick]") : els.get(focusId)?.querySelector<HTMLElement>(".mail-why");
      if (el instanceof HTMLButtonElement) el.focus({ preventScroll: true });
    }
  }

  function chip(from: HTMLElement) {
    if (reduced.matches) return;
    const box = root!.querySelector<HTMLElement>(".inbox-board")!.getBoundingClientRect();
    const r = from.getBoundingClientRect();
    const el = document.createElement("span");
    el.className = "day-chip day-chip-live";
    el.textContent = "+1 approved";
    el.style.left = `${r.left - box.left}px`;
    el.style.top = `${r.top - box.top - 10}px`;
    el.addEventListener("animationend", () => el.remove());
    chips.appendChild(el);
  }

  sortBtn.addEventListener("click", () => commit(sortRest(state, data.items)));
  resetBtn.addEventListener("click", () => {
    commit(createState(data.items));
    els.get(data.items[0]!.id)?.querySelector<HTMLButtonElement>("[data-pick]")?.focus();
  });

  render();
}
