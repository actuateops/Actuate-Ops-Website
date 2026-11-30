import { ME_TOKEN, sitePages, type ShootProduct } from "./kit.ts";

// OB/GYN OS: Janani Women's Clinic and Maternity Home. The finder opens the
// showcase pregnancy (Sneha Patil, about 20 weeks), a woman in the maternity
// home, an incomplete Form F (else any), a chat with a draft, and the next
// day the clinic is open. Each lookup tolerates a role that can't read it
// (the page then shows "Your role can't open this"); run with --role=nurse
// or --role=frontdesk to check what each role sees, and --phone for 390 px.
export const obgyn: ShootProduct = {
  id: "obgyn",
  port: 5184,
  role: "owner",
  importEntity: "patient",
  pages: [
    ["today", "/"],
    ["pregnancies", "/pregnancies"],
    ["pregnancy", "/pregnancies/{pregnancy}"],
    ["visits", "/pregnancies/{pregnancy}?tab=visits"],
    ["preg-scans", "/pregnancies/{pregnancy}?tab=scans"],
    ["preg-bills", "/pregnancies/{pregnancy}?tab=bills"],
    ["calendar", "/calendar?day={nextDay}"],
    ["patients", "/patients"],
    ["patient", "/patients/{patient}"],
    ["patient-pregnancy", "/patients/{patient}?tab=pregnancy"],
    ["patient-tests", "/patients/{abnormalPatient}?tab=tests"],
    ["patient-notes", "/patients/{notesPatient}?tab=notes"],
    ["patient-screening", "/patients/{screeningPatient}?tab=screening"],
    ["scans", "/scans"],
    ["register", "/scans/register"],
    ["form-f", "/scans/form-f/{formF}"],
    ["report", "/scans/report"],
    ["labs", "/labs"],
    ["labs-doctor", "/labs?tab=doctor"],
    ["vaccines", "/labs?tab=vaccines"],
    ["screening", "/labs?tab=screening"],
    ["maternity", "/maternity"],
    ["admission", "/maternity/{admission}"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["billing", "/billing"],
    ["settings", "/settings/clinic"],
    ["import", "/import/patient"],
    ["book", "/book"],
    ...sitePages("visit"),
  ],
  find: `(async () => {
    ${ME_TOKEN}
    const j = (p) => fetch('/api' + p).then(r => r.ok ? r.json() : null);
    const boot = await j('/boot');
    const d = new Date(boot.today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + (d.getUTCDay() === 6 ? 2 : 1));
    const pregs = (await j('/obgyn/pregnancies'))?.items ?? [];
    const show = pregs.find(p => p.patient_name === 'Sneha Patil') ?? pregs.find(p => p.week >= 18 && p.week <= 22) ?? pregs[0];
    const adm = (await j('/obgyn/admissions'))?.items ?? [];
    const admission = (adm.find(a => a.data.reason === 'delivery') ?? adm[0])?.id ?? 'none';
    const month = boot.today.slice(0, 7);
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
    const rows = [...((await j('/obgyn/form-f?month=' + month))?.rows ?? []), ...((await j('/obgyn/form-f?month=' + last))?.rows ?? [])];
    const formF = (rows.find(r => r.status !== 'complete') ?? rows[0])?.id ?? 'none';
    const abnormal = (await j('/obgyn/labs?abnormal=1'))?.items?.[0]?.data.patient_id;
    const notes = (await j('/r/consult_note?limit=1'))?.items?.[0]?.data.patient_id;
    const screen = (await j('/obgyn/screening'))?.due?.[0]?.patient_id;
    const convs = (await j('/conversations'))?.items ?? [];
    const conversation = convs.find(c => c.drafts > 0)?.id ?? convs[0]?.id ?? '';
    const patient = show?.patient_id ?? 'none';
    const phone = (await j('/r/patient?q=' + encodeURIComponent(show?.patient_name ?? 'Sneha Patil')))?.items?.[0]?.data.phone ?? '';
    return { meToken: phone ? await meToken(phone) : 'none', pregnancy: show?.id ?? 'none', patient, admission, formF, abnormalPatient: abnormal ?? patient, notesPatient: notes ?? patient, screeningPatient: screen ?? patient, conversation, nextDay: d.toISOString().slice(0, 10) };
  })()`,
};
