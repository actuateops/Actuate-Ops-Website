import { ME_TOKEN, sitePages, type ShootProduct } from "./kit.ts";

// Dance OS: every page, with real records to open: a batch with a class
// today (and its roll call), a student with a make-up to use when one of
// today's classes has one, the annual show, a confirmed choreography
// booking and a chat. Run with --phone for the 390 px shots too; the roll
// call is meant for a phone.
export const dance: ShootProduct = {
  id: "dance",
  port: 5185,
  role: "owner",
  importEntity: "student",
  pages: [
    ["today", "/"],
    ["timetable", "/timetable"],
    ["timetable-next", "/timetable?from={nextWeek}"],
    ["batch", "/timetable/{batch}"],
    ["roll", "/roll/{batch}/{rollDate}"],
    ["attendance", "/attendance"],
    ["students", "/students"],
    ["student", "/students/{student}"],
    ["fees", "/fees"],
    ["overdue", "/fees?tab=overdue"],
    ["quote", "/fees?tab=quote"],
    ["plans", "/fees?tab=plans"],
    ["trials", "/trials"],
    ["instructors", "/instructors"],
    ["payouts", "/payouts"],
    ["shows", "/shows"],
    ["show", "/shows/{show}"],
    ["private", "/private"],
    ["choreo", "/private/choreo/{choreo}"],
    ["lessons", "/private?tab=lessons"],
    ["hire", "/private?tab=hire"],
    ["exams", "/exams"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["billing", "/billing"],
    ["settings", "/settings/studio"],
    ["import", "/import/student"],
    ...sitePages("find"),
    // The website's own screens, and the assistant answering (?ask=).
    ["site-timetable", "/site/timetable?clean"],
    ["site-fees", "/site/fees?clean"],
    ["site-sangeet", "/site/sangeet?clean"],
    ["site-ask-find", "/site/find?clean&ask=Bollywood%20for%20my%207-year-old%20on%20weekdays%20after%20school"],
    ["site-ask-trial", "/site?clean&ask=Book%20a%20free%20trial%20of%20Bollywood%20kids"],
    ["site-ask-fees", "/site?clean&ask=What%20does%20it%20cost%20for%20my%20two%20kids%2C%207%20and%2011%3F"],
    ["site-ask-sangeet", "/site?clean&ask=Sangeet%20for%208%20people%20in%203%20weeks"],
    ["site-ask-week", "/site/timetable?clean&ask=What%27s%20on%20this%20week%3F"],
  ],
  find: `(async () => {
    ${ME_TOKEN}
    const j = (p) => fetch('/api' + p).then((r) => (r.ok ? r.json() : null));
    const boot = await j('/boot');
    const today = boot.today;
    const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 7);
    const nextWeek = d.toISOString().slice(0, 10);
    const t = await j('/dance/today');
    const on = (t?.sessions ?? []).filter((s) => s.status === 'on' || s.status === 'changed');
    const pick = on.find((s) => s.state === 'done') ?? on[0];
    let batch = pick?.batch_id;
    let rollDate = pick?.date ?? today;
    if (!batch) {
      const tt = await j('/dance/timetable?days=7');
      const s = (tt?.sessions ?? []).find((x) => x.mine !== false && (x.status === 'on' || x.status === 'changed')) ?? tt?.sessions?.[0];
      batch = s?.batch_id;
      rollDate = s?.date ?? today;
    }
    const roll = batch ? await j('/dance/sessions/' + batch + '/' + rollDate) : null;
    // A student with a make-up still to use, from any of today's classes, so their page shows one (none may be left at the end of a month).
    let student = roll?.students?.find((s) => s.credits > 0)?.id;
    for (const s of on) {
      if (student) break;
      student = (await j('/dance/sessions/' + s.batch_id + '/' + s.date))?.students?.find((x) => x.credits > 0)?.id;
    }
    student = student ?? roll?.students?.[0]?.id ?? (await j('/dance/students'))?.items?.[0]?.id;
    const shows = await j('/dance/shows');
    const show = (shows?.items ?? []).find((s) => s.data.name === 'Rang')?.id ?? shows?.items?.[0]?.id;
    const choreo = await j('/dance/choreo');
    const booking = (choreo?.bookings ?? []).find((b) => b.data.status === 'confirmed')?.id ?? choreo?.bookings?.[0]?.id;
    const convs = await j('/conversations');
    const conversation = (convs?.items ?? []).find((c) => c.entity === 'student' && c.drafts > 0)?.id ?? convs?.items?.[0]?.id;
    return { batch, rollDate, student, show, choreo: booking, conversation, nextWeek, meToken: await meToken('+919000051001') };
  })()`,
};
