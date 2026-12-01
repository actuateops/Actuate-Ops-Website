// What each of OB/GYN OS's plain-words notes (SiteContent.obgyn_explain) can
// be about: its key, and its name in Settings → Website. The Worker checks
// saved notes against it (worker/products/obgyn/site.ts) and the editor
// offers it (src/pages/obgyn/site/editor.tsx).

export const EXPLAIN_KEYS: Record<string, string> = {
  visit: "Antenatal visits",
  dating: "Dating scan",
  nt: "NT scan",
  anomaly: "Anomaly scan",
  growth: "Growth scan with Doppler",
  pelvic: "Pelvic ultrasound",
  follicle: "Follicle monitoring",
  blood: "Pregnancy blood tests",
  gtt: "Glucose tolerance test",
  pap: "Pap smear",
  hpv: "HPV test",
  tdap: "Tdap vaccine",
  hpv_vaccine: "HPV vaccine",
  postnatal: "Postnatal check",
  package: "Pregnancy care package",
  delivery: "Delivery",
  caesarean: "Caesarean",
  laparoscopy: "Diagnostic laparoscopy",
};

/** The most notes a site keeps (one per key). */
export const EXPLAIN_MAX = 24;
