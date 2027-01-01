// An item's audit trail in plain words for the side panel's Activity tab:
// "changed the status and the owner", "added this item", "posted an
// update, mentioning Kabir Rao". The audit keeps "<title>: <what>", with
// the fields' labels for changes.
const FIELD_WORDS: Record<string, string> = {
  title: "the title",
  status: "the status",
  priority: "the priority",
  owner: "the owner",
  start: "the start date",
  due: "the due date",
  "show to client": "whether the client sees it",
  description: "the description",
  "internal note": "the team's note",
  stage: "the stage",
  order: "its place in the stage",
  "done at": "when it was done",
  project: "the project",
};
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** What happened, in words that follow a person's name. */
export function activityText(action: string, summary: string): string {
  const what = summary.includes(": ") ? summary.slice(summary.indexOf(": ") + 2) : summary;
  if (action === "create") return "added this item";
  if (action === "delete") return "deleted this item";
  if (action === "post") return what || "posted an update";
  if (action === "update") {
    const fields = what.split(",").map((s) => s.trim()).filter(Boolean);
    if (!fields.length || what === "saved") return "saved this item";
    return `changed ${list(fields.map((f) => FIELD_WORDS[f.toLowerCase()] ?? f.toLowerCase()))}`;
  }
  return what || action;
}
