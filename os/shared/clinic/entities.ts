// The clinic core's kinds of record, shared by every product with the
// "clinic" capability (Dental OS, OB/GYN OS): who sees patients, where,
// what's booked and billed, the patients themselves, appointments,
// prescriptions and consent forms. They're written in Dental OS's words;
// another clinic product renames them with clinicLabels() in its pack
// (shared/clinic/words.ts).

import { opts, type EntityDef } from "../schema.ts";
import { LANGUAGES } from "../entities/common.ts";

const provider: EntityDef = {
  name: "provider",
  module: "team",
  label: "Dentist",
  plural: "Dentists",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "kind", label: "Works here", type: "select", options: opts(["in_house", "Full time"], ["visiting", "Visiting consultant"]), default: "in_house", list: true },
    { key: "specialty", label: "Specialty", type: "select", options: opts("General dentist", "Endodontist", "Orthodontist", "Periodontist", "Prosthodontist", "Oral surgeon", "Pedodontist", "Implantologist", "Cosmetic dentist"), list: true },
    { key: "phone", label: "Phone", type: "phone" },
    { key: "reg_no", label: "Dental council registration", type: "text", more: true, max: 40 },
    { key: "colour", label: "Colour on the calendar", type: "colour", default: "#2563eb" },
    { key: "payout", label: "Consultant's share of fees (%)", type: "percent", hint: "For visiting consultants: their share of the fees for their procedures.", more: true },
    { key: "hours", label: "Working hours", type: "json", hidden: true },
    { key: "active", label: "Taking appointments", type: "boolean", default: true },
  ],
};

const chair: EntityDef = {
  name: "chair",
  module: "settings",
  label: "Chair",
  plural: "Chairs",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true },
    { key: "active", label: "In use", type: "boolean", default: true, list: true },
  ],
};

const treatment: EntityDef = {
  name: "treatment",
  module: "settings",
  label: "Treatment",
  plural: "Treatments and prices",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Treatment", type: "text", required: true, list: true, search: true },
    { key: "category", label: "Category", type: "select", options: opts("Consultation", "Preventive", "Restorative", "Endodontics", "Prosthodontics", "Orthodontics", "Periodontics", "Surgery", "Cosmetic", "Implants", "Paediatric", "Imaging"), list: true },
    { key: "duration", label: "Chair time (minutes)", type: "number", required: true, min: 5, max: 480, default: 30, list: true },
    { key: "price", label: "Price", type: "money", required: true, list: true },
    { key: "tax", label: "GST %", type: "percent", default: 0, hint: "Treatment is usually exempt. Cosmetic procedures and products can be taxable.", more: true },
    { key: "recall_months", label: "Recall after (months)", type: "number", min: 0, max: 36, more: true, hint: "For check-ups and cleanings: when to remind the patient to come back." },
    { key: "active", label: "Offered", type: "boolean", default: true },
    // Optional: who gives it and where (a scan only with the radiologist, in the ultrasound room). Empty means anyone, in any room.
    { key: "providers", label: "Given by", type: "tags", hidden: true },
    { key: "rooms", label: "Rooms it needs", type: "tags", hidden: true },
  ],
};

const patient: EntityDef = {
  name: "patient",
  module: "patients",
  label: "Patient",
  plural: "Patients",
  titleKey: "name",
  sort: "title",
  number: { key: "code", prefix: "P" },
  statuses: opts(["active", "Active", "good"], ["inactive", "Not visiting", "neutral"]),
  fields: [
    { key: "code", label: "Patient no.", type: "text", readOnly: true, list: true, search: true },
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "whatsapp", label: "Uses WhatsApp on this number", type: "boolean", default: true },
    { key: "gender", label: "Gender", type: "select", options: opts("Female", "Male", "Other") },
    { key: "dob", label: "Date of birth", type: "date" },
    { key: "language", label: "Language for messages", type: "select", options: LANGUAGES, default: "en" },
    { key: "alert", label: "Medical alert", type: "text", hint: "Shown in red wherever this patient appears, e.g. 'Diabetic, on blood thinners'.", wide: true },
    { key: "allergies", label: "Allergies", type: "tags" },
    { key: "conditions", label: "Conditions", type: "tags" },
    { key: "medicines", label: "Current medicines", type: "tags" },
    { key: "email", label: "Email", type: "email", more: true },
    { key: "family", label: "Family (to group relatives)", type: "text", more: true, search: true },
    { key: "address", label: "Address", type: "textarea", more: true },
    { key: "referred_by", label: "Referred by", type: "text", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true, wide: true },
    { key: "last_visit", label: "Last visit", type: "date", readOnly: true, list: true },
    { key: "recall_due", label: "Recall due", type: "date", readOnly: true },
    { key: "recalled_on", label: "Recall sent", type: "text", hidden: true },
    { key: "review_on", label: "Review asked", type: "text", hidden: true },
    { key: "status", label: "Status", type: "select", options: [], default: "active" },
  ],
};
patient.fields.find((f) => f.key === "status")!.options = patient.statuses;

export const APPOINTMENT_STATUSES = opts(
  ["booked", "Booked", "info"],
  ["confirmed", "Confirmed", "brand"],
  ["arrived", "Waiting", "warn"],
  ["in_chair", "In the chair", "warn"],
  ["done", "Done", "good"],
  ["no_show", "No-show", "bad"],
  ["cancelled", "Cancelled", "neutral"],
);

const appointment: EntityDef = {
  name: "appointment",
  module: "calendar",
  label: "Appointment",
  plural: "Appointments",
  titleKey: "patient_name",
  sort: "start",
  promote: { parent: "patient_id", ref: "provider_id", day: "start", start: "start", end: "end" },
  statuses: APPOINTMENT_STATUSES,
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "provider_id", label: "Dentist", type: "ref", ref: "provider", required: true },
    { key: "chair_id", label: "Chair", type: "ref", ref: "chair" },
    { key: "treatment_id", label: "Treatment", type: "ref", ref: "treatment" },
    { key: "treatment_name", label: "For", type: "text", list: true, search: true },
    { key: "start", label: "Starts", type: "datetime", required: true, list: true },
    { key: "end", label: "Ends", type: "datetime", required: true },
    { key: "source", label: "Booked by", type: "select", options: opts(["staff", "Front desk"], ["phone", "Phone call"], ["whatsapp", "WhatsApp"], ["online", "Booking page"], ["walk_in", "Walk-in"]), default: "staff" },
    { key: "notes", label: "Notes", type: "textarea" },
    { key: "status", label: "Status", type: "select", options: APPOINTMENT_STATUSES, default: "booked", list: true },
    { key: "reminded_at", label: "Reminder sent", type: "text", hidden: true },
    { key: "review_asked", label: "Review asked", type: "boolean", hidden: true },
  ],
};

const prescription: EntityDef = {
  name: "prescription",
  module: "clinical",
  label: "Prescription",
  plural: "Prescriptions",
  titleKey: "date",
  sort: "-day",
  promote: { parent: "patient_id", ref: "provider_id", day: "date" },
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "provider_id", label: "Dentist", type: "ref", ref: "provider", required: true },
    { key: "date", label: "Date", type: "date", required: true },
    {
      key: "items",
      label: "Medicines",
      type: "items",
      columns: [
        { key: "drug", label: "Medicine", type: "text", required: true },
        { key: "dose", label: "Dose", type: "text", max: 40 },
        { key: "frequency", label: "How often", type: "text", max: 40 },
        { key: "days", label: "Days", type: "number", min: 0, max: 365 },
        { key: "notes", label: "Instructions", type: "text", max: 80 },
      ],
      wide: true,
    },
    { key: "advice", label: "Advice", type: "textarea", wide: true },
  ],
};

const consent: EntityDef = {
  name: "consent",
  module: "clinical",
  label: "Consent form",
  plural: "Consent forms",
  titleKey: "form",
  sort: "-updated",
  promote: { parent: "patient_id", day: "signed_on" },
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "form", label: "Form", type: "text", required: true },
    { key: "text", label: "Text", type: "textarea", required: true, max: 12000 },
    { key: "signed_name", label: "Signed by", type: "text" },
    { key: "signature", label: "Signature", type: "json", hidden: true },
    { key: "signed_on", label: "Signed on", type: "date" },
  ],
};

/** The clinic core's records, for products with the "clinic" capability. */
export const CLINIC_ENTITIES: EntityDef[] = [provider, chair, treatment, patient, appointment, prescription, consent];

/** The names a clinic product lists in its pack. */
export const CLINIC_NAMES = CLINIC_ENTITIES.map((e) => e.name);

/** Fields only the platform sets on them. */
export const CLINIC_PROTECTED: Record<string, string[]> = {
  patient: ["code", "last_visit", "recall_due"],
};
