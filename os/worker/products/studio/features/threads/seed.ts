// Client messages for the demo: two or three topics for Saffron Table,
// Indigo Loom and Brightpath Learning (Greenleaf Organics is paused), with
// posts from both sides, team-only notes, a team-only topic, two topics
// with a client post the team hasn't read, and "Seen by" from the reads.
// No "Needs a person" items: a new demo starts with that list empty (the
// Today test counts on it); a client's post in the demo makes one as usual.
// Times are relative to today; ids stay the same across resets
// (thr_demo_<client>_<n>).
import { addDays } from "../../../../../shared/dates.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { Batch, stamp } from "../../../../seed/kit.ts";
import { DEMO_TEAM } from "../../seed.ts";
type Who = keyof typeof DEMO_TEAM | `con_demo_${string}`;
interface PostSpec {
  who: Who;
  day: number;
  at: string;
  text: string;
  note?: boolean;
}
interface ThreadSpec {
  client: "saffron" | "indigo" | "brightpath";
  project?: string;
  subject: string;
  teamOnly?: boolean;
  posts: PostSpec[];
  /** When people last read it: [who, day, hh:mm]. */
  reads: [Who, number, string][];
}
const NAMES: Record<string, string> = {
  owner: "Neelesh Jain",
  manager: "Riya Sharma",
  member: "Kabir Rao",
  con_demo_saffron_1: "Aditi Kulkarni",
  con_demo_saffron_2: "Rohan Deshpande",
  con_demo_indigo_1: "Kavya Rathore",
  con_demo_brightpath_1: "Suresh Iyer",
  con_demo_brightpath_2: "Lakshmi Narayan",
};
const CLIENT_NAMES = { saffron: "Saffron Table", indigo: "Indigo Loom", brightpath: "Brightpath Learning" };
const THREADS: ThreadSpec[] = [
  {
    client: "saffron",
    project: "web",
    subject: "Menu photos for the website",
    posts: [
      { who: "manager", day: -3, at: "11:05", text: "Hi Aditi, we're ready for the menu photos. Could you upload the dish photos from the shoot here? The large originals work best." },
      { who: "con_demo_saffron_1", day: -2, at: "18:40", text: "Here are the first twelve. The rest come back from the photographer on Friday." },
      { who: "manager", day: -2, at: "19:02", note: true, text: "Three of these are too dark for the menu banner. Kabir, can they be brightened before we ask for a reshoot?" },
      { who: "member", day: -1, at: "10:15", text: "Thanks Aditi, these look great. We've started placing them on the menu pages and will share a preview on Monday." },
    ],
    reads: [["con_demo_saffron_1", -1, "14:15"], ["manager", -1, "10:20"], ["member", -1, "10:15"]],
  },
  {
    client: "saffron",
    subject: "The Koregaon Park branch reopens next week",
    posts: [{ who: "con_demo_saffron_1", day: -1, at: "20:40", text: "Could the Koregaon Park menu go live first? The branch reopens next Thursday, and we'd like to share the link with regulars." }],
    reads: [["con_demo_saffron_1", -1, "20:40"]],
  },
  {
    client: "saffron",
    project: "seo",
    subject: "Google Business Profile access",
    posts: [
      { who: "owner", day: -6, at: "12:00", text: "Hi Rohan, to look after your Google Business Profile we need you to add us as a manager. The steps are on your Access page. Please never send us a password." },
      { who: "con_demo_saffron_2", day: -5, at: "16:30", text: "Done for the Baner branch. I can't see the Koregaon Park listing in my account, so I'll check with Aditi." },
      { who: "owner", day: -5, at: "17:10", text: "Thanks Rohan, the Baner one works. We'll wait for Koregaon Park." },
    ],
    reads: [["con_demo_saffron_2", -5, "17:45"], ["owner", -5, "17:10"]],
  },
  {
    client: "indigo",
    project: "brand",
    subject: "Logo directions",
    posts: [
      { who: "manager", day: -4, at: "15:00", text: "Hi Kavya, the three logo directions are ready. We'll send them for approval tomorrow. Would a call to walk through them help?" },
      { who: "con_demo_indigo_1", day: -4, at: "20:10", text: "A call would help. Thursday afternoon works for me." },
      { who: "manager", day: -3, at: "09:30", note: true, text: "Kavya prefers calls for design reviews. Book 30 minutes and keep the third direction as a backup." },
      { who: "manager", day: -3, at: "09:40", text: "Thursday at 3 pm it is. We'll send the invite." },
    ],
    reads: [["con_demo_indigo_1", -3, "12:05"], ["manager", -3, "09:40"]],
  },
  {
    client: "indigo",
    project: "store",
    subject: "Product photos for the online store",
    posts: [{ who: "con_demo_indigo_1", day: -1, at: "13:25", text: "We have new photos of the summer collection. Should we send them now, or wait until the store design is approved?" }],
    reads: [["con_demo_indigo_1", -1, "13:25"]],
  },
  {
    client: "brightpath",
    project: "crm",
    subject: "Enquiry form fields",
    posts: [
      { who: "owner", day: -2, at: "11:00", text: "Hi Lakshmi, here's the list of fields for the new enquiry form. Could you mark the ones your counsellors really use?" },
      { who: "con_demo_brightpath_2", day: -2, at: "16:45", text: "Course, batch timing and how they heard about us matter most. Nobody uses the fax field." },
      { who: "owner", day: -1, at: "10:05", text: "Thanks, we've removed the fax field and moved those three to the top." },
    ],
    reads: [["con_demo_brightpath_2", -1, "11:30"], ["owner", -1, "10:05"]],
  },
  {
    client: "brightpath",
    teamOnly: true,
    subject: "Before the monthly review call",
    posts: [
      { who: "owner", day: -1, at: "16:00", text: "Let's list what we finished this month before Thursday's call with Suresh." },
      { who: "member", day: -1, at: "17:20", text: "The pipeline stages and the import test are done. The reminders still need Lakshmi's answer." },
    ],
    reads: [["owner", -1, "17:30"], ["member", -1, "17:20"]],
  },
];
const isTeam = (w: Who): w is keyof typeof DEMO_TEAM => w in DEMO_TEAM;
const keyOf = (w: Who) => (isTeam(w) ? `u:${DEMO_TEAM[w]}` : `c:${w}`);
export async function seedThreads(env: Env): Promise<void> {
  const today = todayOf(env);
  const at = (day: number, hhmm: string) => stamp(addDays(today, day), hhmm);
  const b = new Batch();
  const counts: Record<string, number> = {};
  for (const t of THREADS) {
    const n = (counts[t.client] = (counts[t.client] ?? 0) + 1);
    const id = `thr_demo_${t.client}_${n}`;
    const shown = t.posts.filter((p) => !p.note);
    const last = (t.teamOnly ? t.posts : shown).at(-1)!;
    const lastTeamRead = Math.max(0, ...t.reads.filter(([w]) => isTeam(w)).map(([, d, h]) => Date.parse(at(d, h))));
    const fromClient = shown.filter((p) => !isTeam(p.who) && Date.parse(at(p.day, p.at)) > lastTeamRead);
    b.add(
      "thread",
      {
        client_id: `cli_demo_${t.client}`,
        client_name: CLIENT_NAMES[t.client],
        project_id: t.project ? `pro_demo_${t.client}_${t.project}` : "",
        subject: t.subject,
        kind: t.teamOnly ? "internal" : "client",
        channel: "portal",
        status: "open",
        last_at: at(last.day, last.at),
        last_text: last.text.slice(0, 280),
        team_unread: fromClient.length,
        reads: Object.fromEntries(t.reads.map(([w, d, h]) => [keyOf(w), at(d, h)])),
      },
      { id, at: at(t.posts[0]!.day, t.posts[0]!.at) },
    );
    for (const [i, p] of t.posts.entries())
      b.add(
        "post",
        { thread_id: id, body: p.text, author_kind: isTeam(p.who) ? "team" : "client", author_id: isTeam(p.who) ? DEMO_TEAM[p.who] : p.who, author_name: NAMES[p.who]!, internal: t.teamOnly === true || p.note === true, files: [], mentions: [] },
        { id: `pos_demo_${t.client}_${n}_${i + 1}`, at: at(p.day, p.at) },
      );
  }
  await b.save(env.DB);
}
