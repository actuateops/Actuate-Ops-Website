// OB/GYN OS's own kinds of record. Patients, doctors, rooms, services,
// appointments, prescriptions and consent forms come from the clinic core
// (shared/clinic/entities.ts), renamed in ./index.ts. Here: pregnancies,
// antenatal visits, scans and their Form F records (the PCPNDT register),
// lab tests, vaccines, consultation notes and maternity-home admissions.
//
// Nothing here records, or has a field for, the sex of a baby before birth:
// the PCPNDT Act forbids finding it out or telling anyone. The record hooks
// (worker/products/obgyn/records.ts) also refuse free text that states it.

import { opts, type EntityDef } from "../../schema.ts";

export const RISKS = opts(
  ["high_bp", "High blood pressure", "bad"],
  ["gdm", "Diabetes in pregnancy", "bad"],
  ["anaemia", "Anaemia", "warn"],
  ["thyroid", "Thyroid", "warn"],
  ["prev_caesarean", "Previous caesarean", "warn"],
  ["twins", "Twins or more", "warn"],
  ["rh_negative", "Rh negative", "warn"],
  ["age_35", "Age 35 or more", "info"],
  ["other", "Other", "neutral"],
);

export const PREGNANCY_STATUSES = opts(["ongoing", "Ongoing", "brand"], ["delivered", "Delivered", "good"], ["ended", "Ended early", "neutral"]);
export const DELIVERY_TYPES = opts(["normal", "Normal"], ["assisted", "Assisted"], ["caesarean", "Caesarean"]);
export const BLOOD_GROUPS = opts(["a", "A"], ["b", "B"], ["ab", "AB"], ["o", "O"]);
export const RH = opts(["positive", "Positive"], ["negative", "Negative"]);
export const PRESENTATIONS = opts(["cephalic", "Head down (cephalic)"], ["breech", "Breech"], ["transverse", "Transverse"], ["variable", "Not settled yet"]);
export const SWELLING = opts(["none", "None"], ["feet", "Feet and ankles"], ["hands_face", "Hands or face", "warn"]);
export const URINE = opts(["nil", "Nil"], ["trace", "Trace"], ["1", "1+"], ["2", "2+", "warn"], ["3", "3+", "bad"]);

export const SCAN_TYPES = opts(["dating", "Dating scan"], ["nt", "NT scan"], ["anomaly", "Anomaly scan"], ["growth", "Growth scan with Doppler"], ["pelvic", "Pelvic ultrasound"], ["follicle", "Follicle monitoring"], ["other", "Other scan"]);
export const SCAN_STATUSES = opts(["scanned", "Report to write", "warn"], ["reported", "Reported", "good"]);

/** Form F, section B: why an ultrasound was done on a pregnant woman (the Act's list, in plain words). */
export const INDICATIONS = opts(
  ["viability", "To find whether the pregnancy is in the womb (or ectopic) and confirm it is viable"],
  ["dating", "To estimate the gestational age (dating)"],
  ["number", "To find the number of foetuses and their chorionicity"],
  ["iucd", "Suspected pregnancy with an IUCD in place, or after sterilisation"],
  ["bleeding", "Vaginal bleeding or leaking"],
  ["abortion", "Follow-up after an abortion"],
  ["cervix", "To assess the cervical canal and the internal os"],
  ["size", "The womb's size doesn't match the weeks since the last period"],
  ["pathology", "Suspected adnexal or uterine pathology"],
  ["anomalies", "To detect chromosomal abnormalities, foetal structural defects and other abnormalities, and their follow-up"],
  ["presentation", "To check the foetal presentation and position"],
  ["liquor", "To assess the liquor amnii"],
  ["preterm", "Preterm labour or preterm premature rupture of membranes"],
  ["placenta", "To check the placenta's position, thickness, grading and abnormalities"],
  ["cord", "To check the umbilical cord: presentation, insertion, nuchal cord, number of vessels"],
  ["scar", "To check a previous caesarean scar"],
  ["growth", "To check the foetal growth, weight and well-being"],
  ["doppler", "Colour flow mapping and duplex Doppler studies"],
  ["guided", "An ultrasound-guided procedure"],
  ["echo", "Foetal echocardiography"],
  ["retained", "Retained placenta or retained products of conception"],
  ["labour", "To check the progress of labour or the foetal well-being in labour"],
  ["other", "Another indication (written below)"],
);

/** Form F: the non-invasive procedure done. */
export const PROCEDURES = opts(["usg_abdominal", "Ultrasound (abdominal)"], ["usg_tvs", "Ultrasound (transvaginal)"], ["doppler", "Ultrasound with colour Doppler"], ["echo", "Foetal echocardiography"]);
export const FORM_F_STATUSES = opts(["complete", "Complete", "good"], ["incomplete", "Incomplete", "warn"]);

export const LAB_TESTS = opts(
  ["anc_profile", "Pregnancy blood tests"],
  ["gtt", "Glucose tolerance test"],
  ["thyroid", "Thyroid (TSH)"],
  ["hb", "Haemoglobin"],
  ["urine", "Urine test"],
  ["pap", "Pap smear"],
  ["hpv", "HPV test"],
  ["hormones", "Hormone tests"],
  ["other", "Other test"],
);
export const LAB_STATUSES = opts(["ordered", "Ordered", "info"], ["sample", "Sample taken", "warn"], ["result", "Result in", "brand"], ["reviewed", "Seen by the doctor", "good"]);

export const VACCINES = opts(["tdap", "Tdap"], ["td", "Td (tetanus and diphtheria)"], ["hpv", "HPV"], ["flu", "Flu"], ["other", "Other vaccine"]);
export const VACCINE_STATUSES = opts(["due", "Due", "warn"], ["given", "Given", "good"], ["skipped", "Not given", "neutral"]);

export const ADMIT_REASONS = opts(["delivery", "Delivery"], ["caesarean", "Caesarean"], ["surgery", "Surgery"], ["observation", "Observation"]);
export const ADMISSION_STATUSES = opts(["admitted", "Admitted", "brand"], ["discharged", "Discharged", "good"], ["cancelled", "Cancelled", "neutral"]);

export const CONSULT_REASONS = opts("Period problems", "PCOS", "Fertility", "Contraception", "Menopause", "Screening", "Pregnancy", "After the birth", "Other");

const pregnancy: EntityDef = {
  name: "pregnancy",
  module: "pregnancy",
  label: "Pregnancy",
  plural: "Pregnancies",
  titleKey: "patient_name",
  sort: "day",
  promote: { parent: "patient_id", ref: "doctor_id", day: "edd" },
  number: { key: "anc_no", prefix: "ANC" },
  statuses: PREGNANCY_STATUSES,
  fields: [
    { key: "anc_no", label: "Antenatal no.", type: "text", readOnly: true, list: true, search: true },
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "lmp", label: "First day of the last period", type: "date", hint: "The due date is 280 days after it, unless the dating scan gives another." },
    { key: "edd_lmp", label: "Due date by the last period", type: "date", readOnly: true },
    { key: "edd_scan", label: "Due date by the dating scan", type: "date", hint: "When the dating scan gives a different date, it's used instead." },
    { key: "edd", label: "Due date", type: "date", readOnly: true, list: true },
    // Her history, blood group, risk flags, birth plan and notes on the outcome are clinical: the
    // generic records API leaves them out for a role without Antenatal visits (the front desk).
    { key: "gravida", label: "Gravida (pregnancies, this one included)", type: "number", min: 1, max: 20, module: "antenatal" },
    { key: "para", label: "Para (births after 28 weeks)", type: "number", min: 0, max: 20, module: "antenatal" },
    { key: "living", label: "Living children", type: "number", min: 0, max: 20, module: "antenatal" },
    { key: "abortions", label: "Miscarriages or abortions", type: "number", min: 0, max: 20, module: "antenatal" },
    { key: "blood_group", label: "Blood group", type: "select", options: BLOOD_GROUPS, module: "antenatal" },
    { key: "rh", label: "Rh", type: "select", options: RH, module: "antenatal" },
    { key: "risks", label: "Risk flags", type: "multiselect", options: RISKS, list: true, module: "antenatal" },
    { key: "risk_note", label: "About the risks", type: "text", max: 300, module: "antenatal" },
    { key: "doctor_id", label: "Doctor", type: "ref", ref: "provider" },
    { key: "birth_plan", label: "Birth plan", type: "textarea", wide: true, module: "antenatal" },
    { key: "weekly", label: "Week-by-week notes on WhatsApp", type: "boolean", hint: "Only when she has asked for them. Each message just says a note is waiting on her page." },
    { key: "status", label: "Status", type: "select", options: PREGNANCY_STATUSES, default: "ongoing", list: true },
    { key: "outcome_on", label: "Date of the birth, or when it ended", type: "date" },
    { key: "delivery", label: "Delivery", type: "select", options: DELIVERY_TYPES },
    { key: "babies", label: "Babies born", type: "number", min: 1, max: 4 },
    { key: "baby_weight", label: "Baby's weight (grams)", type: "number", min: 300, max: 6000 },
    { key: "outcome_note", label: "Notes on the outcome", type: "textarea", wide: true, module: "antenatal" },
    { key: "package_invoice_id", label: "Care package bill", type: "text", hidden: true },
    { key: "reminded", label: "Reminders sent", type: "json", hidden: true },
  ],
};

const ancVisit: EntityDef = {
  name: "anc_visit",
  module: "antenatal",
  label: "Antenatal visit",
  plural: "Antenatal visits",
  titleKey: "patient_name",
  sort: "-day",
  promote: { parent: "pregnancy_id", ref: "patient_id", day: "date" },
  fields: [
    { key: "pregnancy_id", label: "Pregnancy", type: "ref", ref: "pregnancy", required: true },
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", readOnly: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "week", label: "Weeks", type: "text", readOnly: true, list: true, max: 10 },
    { key: "provider_id", label: "Seen by", type: "ref", ref: "provider" },
    { key: "appointment_id", label: "Appointment", type: "ref", ref: "appointment", hidden: true },
    { key: "weight", label: "Weight (kg)", type: "number", min: 25, max: 200, list: true },
    { key: "bp_sys", label: "Blood pressure, upper number", type: "number", min: 50, max: 260, list: true },
    { key: "bp_dia", label: "Blood pressure, lower number", type: "number", min: 30, max: 180, list: true },
    { key: "fundal_height", label: "Fundal height (cm)", type: "number", min: 5, max: 50 },
    { key: "fhr", label: "Baby's heartbeat (beats a minute)", type: "number", min: 50, max: 220 },
    { key: "presentation", label: "Presentation", type: "select", options: PRESENTATIONS },
    { key: "swelling", label: "Swelling", type: "select", options: SWELLING, default: "none" },
    { key: "urine_protein", label: "Urine protein", type: "select", options: URINE },
    { key: "urine_sugar", label: "Urine sugar", type: "select", options: URINE },
    { key: "notes", label: "Notes", type: "textarea", wide: true },
    { key: "next_visit", label: "Next visit", type: "date" },
    { key: "bp_flag", label: "Blood pressure at or over the clinic's limit", type: "boolean", hidden: true },
  ],
};

const scan: EntityDef = {
  name: "scan",
  module: "scans",
  label: "Scan",
  plural: "Scans",
  titleKey: "patient_name",
  sort: "-day",
  promote: { parent: "patient_id", ref: "pregnancy_id", day: "date" },
  statuses: SCAN_STATUSES,
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "pregnancy_id", label: "Pregnancy", type: "ref", ref: "pregnancy" },
    { key: "type", label: "Scan", type: "select", options: SCAN_TYPES, required: true, list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "week", label: "Weeks", type: "text", readOnly: true, list: true, max: 10 },
    { key: "provider_id", label: "Done by", type: "ref", ref: "provider" },
    { key: "referred_by", label: "Referred by", type: "text", max: 200 },
    { key: "indication", label: "Why it was done", type: "text", max: 300 },
    { key: "findings", label: "Findings", type: "textarea", wide: true },
    { key: "report_file", label: "Report file", type: "text", hidden: true, max: 64 },
    { key: "appointment_id", label: "Appointment", type: "ref", ref: "appointment", hidden: true },
    { key: "status", label: "Status", type: "select", options: SCAN_STATUSES, default: "scanned", list: true },
  ],
};

const formF: EntityDef = {
  name: "form_f",
  module: "scans",
  label: "Form F",
  plural: "Form F register",
  titleKey: "patient_name",
  sort: "day",
  promote: { parent: "scan_id", ref: "patient_id", day: "procedure_date" },
  statuses: FORM_F_STATUSES,
  fields: [
    { key: "ref_no", label: "Form F no.", type: "text", readOnly: true, list: true, search: true },
    { key: "serial", label: "Serial no. in the month", type: "number", readOnly: true },
    { key: "month", label: "Register month", type: "text", readOnly: true, max: 7 },
    { key: "scan_id", label: "Scan", type: "ref", ref: "scan", required: true },
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient" },
    { key: "patient_name", label: "Her name", type: "text", required: true, list: true, search: true },
    { key: "age", label: "Her age", type: "number", min: 10, max: 60 },
    { key: "relative", label: "Husband's or father's name", type: "text", max: 120 },
    { key: "address", label: "Her address", type: "textarea", max: 400 },
    { key: "phone", label: "Her phone", type: "phone" },
    { key: "self_referred", label: "She came on her own (self-referral)", type: "boolean" },
    { key: "referred_by", label: "Referred by (doctor's name and address)", type: "text", max: 300 },
    { key: "lmp", label: "First day of the last period", type: "date" },
    { key: "weeks", label: "Weeks of pregnancy", type: "number", min: 0, max: 45 },
    { key: "living_children", label: "Living children", type: "number", min: 0, max: 20 },
    { key: "indication", label: "Indication", type: "select", options: INDICATIONS },
    { key: "indication_note", label: "About the indication", type: "text", max: 300 },
    { key: "procedure", label: "Procedure", type: "select", options: PROCEDURES },
    { key: "procedure_date", label: "Date of the procedure", type: "date", list: true },
    { key: "result", label: "Result, in brief", type: "text", max: 300 },
    { key: "doctor_id", label: "Doctor who did it", type: "ref", ref: "provider" },
    { key: "woman_declared", label: "Her declaration signed", type: "boolean" },
    { key: "woman_declared_on", label: "Her declaration signed on", type: "date" },
    { key: "woman_signed_name", label: "Signed by", type: "text", max: 120 },
    { key: "doctor_declared", label: "Doctor's declaration signed", type: "boolean" },
    { key: "doctor_declared_on", label: "Doctor's declaration signed on", type: "date" },
    { key: "missing", label: "Still missing", type: "json", hidden: true },
    { key: "status", label: "Status", type: "select", options: FORM_F_STATUSES, default: "incomplete", list: true },
  ],
};

const labTest: EntityDef = {
  name: "lab_test",
  module: "labs",
  label: "Lab test",
  plural: "Lab tests",
  titleKey: "patient_name",
  sort: "-day",
  promote: { parent: "patient_id", ref: "pregnancy_id", day: "date" },
  statuses: LAB_STATUSES,
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "pregnancy_id", label: "Pregnancy", type: "ref", ref: "pregnancy" },
    { key: "test", label: "Test", type: "select", options: LAB_TESTS, required: true, list: true },
    { key: "date", label: "Ordered on", type: "date", required: true, list: true },
    { key: "sample_on", label: "Sample taken on", type: "date" },
    { key: "result_on", label: "Result in on", type: "date" },
    { key: "result", label: "Result", type: "textarea", wide: true },
    { key: "value", label: "Value", type: "number" },
    { key: "unit", label: "Unit", type: "text", max: 20 },
    { key: "abnormal", label: "Abnormal, for the doctor", type: "boolean", list: true },
    { key: "reviewed_by", label: "Seen by", type: "text", max: 120 },
    { key: "reviewed_on", label: "Seen on", type: "date" },
    { key: "lab", label: "Lab", type: "text", max: 120, more: true },
    { key: "report_file", label: "Report file", type: "text", hidden: true, max: 64 },
    { key: "recall_on", label: "Screening recall sent", type: "text", hidden: true, max: 10 },
    { key: "status", label: "Status", type: "select", options: LAB_STATUSES, default: "ordered", list: true },
  ],
};

const vaccine: EntityDef = {
  name: "vaccine",
  module: "labs",
  label: "Vaccine",
  plural: "Vaccines",
  titleKey: "patient_name",
  sort: "day",
  promote: { parent: "patient_id", ref: "pregnancy_id", day: "due_on" },
  statuses: VACCINE_STATUSES,
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "pregnancy_id", label: "Pregnancy", type: "ref", ref: "pregnancy" },
    { key: "vaccine", label: "Vaccine", type: "select", options: VACCINES, required: true, list: true },
    { key: "dose", label: "Dose", type: "number", min: 1, max: 5, default: 1, list: true },
    { key: "due_on", label: "Due", type: "date", list: true },
    { key: "given_on", label: "Given on", type: "date", list: true },
    { key: "batch", label: "Batch no.", type: "text", max: 40 },
    { key: "given_by", label: "Given by", type: "text", max: 120 },
    { key: "notes", label: "Notes", type: "text", max: 300 },
    { key: "reminded_on", label: "Reminder sent", type: "text", hidden: true, max: 10 },
    { key: "status", label: "Status", type: "select", options: VACCINE_STATUSES, default: "due", list: true },
  ],
};

const consultNote: EntityDef = {
  name: "consult_note",
  module: "clinical",
  label: "Consultation note",
  plural: "Consultation notes",
  titleKey: "patient_name",
  sort: "-day",
  promote: { parent: "patient_id", ref: "provider_id", day: "date" },
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "provider_id", label: "Doctor", type: "ref", ref: "provider" },
    { key: "appointment_id", label: "Appointment", type: "ref", ref: "appointment", hidden: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "reason", label: "Seen for", type: "select", options: CONSULT_REASONS, list: true },
    { key: "complaint", label: "What she came with", type: "text", wide: true, max: 300 },
    { key: "history", label: "History", type: "textarea", wide: true },
    { key: "findings", label: "Findings", type: "textarea", wide: true },
    { key: "plan", label: "Plan and advice", type: "textarea", wide: true },
    { key: "next", label: "Next visit", type: "text", max: 120 },
  ],
};

const admission: EntityDef = {
  name: "admission",
  module: "maternity",
  label: "Admission",
  plural: "Admissions",
  titleKey: "patient_name",
  sort: "-start",
  promote: { parent: "patient_id", ref: "pregnancy_id", day: "admitted_at", start: "admitted_at", end: "discharged_at" },
  number: { key: "ip_no", prefix: "IP" },
  statuses: ADMISSION_STATUSES,
  fields: [
    { key: "ip_no", label: "IP no.", type: "text", readOnly: true, list: true, search: true },
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "pregnancy_id", label: "Pregnancy", type: "ref", ref: "pregnancy" },
    { key: "bed", label: "Bed", type: "text", required: true, list: true, max: 40 },
    { key: "reason", label: "Reason", type: "select", options: ADMIT_REASONS, required: true, list: true },
    { key: "admitted_at", label: "Admitted", type: "datetime", required: true, list: true },
    { key: "discharged_at", label: "Discharged", type: "datetime" },
    { key: "doctor_id", label: "Doctor", type: "ref", ref: "provider" },
    { key: "package_id", label: "Package", type: "ref", ref: "treatment" },
    { key: "deposit", label: "Deposit taken", type: "money" },
    // How she came in and the discharge summary are clinical: left out for a role without Consultations (the front desk), and only a doctor changes the summary.
    { key: "notes", label: "Notes", type: "textarea", wide: true, module: "clinical" },
    { key: "summary", label: "Discharge summary", type: "textarea", wide: true, max: 12000, module: "clinical" },
    { key: "invoice_id", label: "Package bill", type: "text", hidden: true },
    { key: "status", label: "Status", type: "select", options: ADMISSION_STATUSES, default: "admitted", list: true },
  ],
};

export const OBGYN_ENTITIES: EntityDef[] = [pregnancy, ancVisit, scan, formF, labTest, vaccine, consultNote, admission];

/** Fields only OB/GYN's own routes and hooks set: numbers, computed dates and flags, the register's serials, reminder marks. */
export const OBGYN_PROTECTED: Record<string, string[]> = {
  pregnancy: ["anc_no", "edd_lmp", "edd", "reminded", "package_invoice_id"],
  anc_visit: ["patient_id", "week", "bp_flag"],
  scan: ["week", "report_file"],
  form_f: ["ref_no", "serial", "month", "missing", "status"],
  lab_test: ["recall_on", "report_file"],
  vaccine: ["reminded_on"],
  admission: ["ip_no", "invoice_id"],
};
