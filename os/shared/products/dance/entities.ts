// Dance OS's own kinds of record: students (a child's contact is their
// parent or guardian), batches that repeat weekly, one-off class changes,
// roll calls, fee plans and enrolments, free trials, instructors and their
// pay, shows with their dances and dancers, choreography bookings, private
// lessons, studio hire, grade exams and practice notes. Invoices and
// payments are shared (shared/entities/common.ts).
//
// Styles, levels and rooms are the studio's own (Settings), so batches keep
// them as ids that worker/products/dance/ checks against the settings.

import { opts, type EntityDef, type FieldDef, type Option } from "../../schema.ts";
import { PAY_MODES } from "../../entities/common.ts";

const statusField = (options: Option[], def: string): FieldDef => ({ key: "status", label: "Status", type: "select", options, default: def, list: true });

export const STUDENT_STATUSES = opts(["trial", "On trial", "info"], ["active", "Active", "good"], ["paused", "Paused", "warn"], ["left", "Left", "neutral"]);
export const RELATIONS = opts(["mother", "Mother"], ["father", "Father"], ["guardian", "Guardian"], ["grandparent", "Grandparent"], ["other", "Other"]);
export const COSTUME_SIZES = opts(["kids_xs", "Kids XS (4 to 5 years)"], ["kids_s", "Kids S (6 to 7 years)"], ["kids_m", "Kids M (8 to 9 years)"], ["kids_l", "Kids L (10 to 11 years)"], ["kids_xl", "Kids XL (12 to 13 years)"], ["xs", "XS"], ["s", "S"], ["m", "M"], ["l", "L"], ["xl", "XL"], ["xxl", "XXL"]);
export const STUDENT_SOURCES = opts("Walk-in", "WhatsApp", "Website", "Instagram", "Referral", "Free trial", "School", "Other");
export const DANCE_LANGUAGES = opts(["en", "English"], ["hi", "Hindi"]);
export const WEEKDAY_OPTIONS = opts(["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]);

const student: EntityDef = {
  name: "student",
  module: "students",
  label: "Student",
  plural: "Students",
  titleKey: "name",
  sort: "title",
  statuses: STUDENT_STATUSES,
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "dob", label: "Date of birth", type: "date" },
    { key: "age", label: "Age", type: "number", min: 2, max: 100, hint: "When the date of birth isn't known." },
    { key: "guardian_name", label: "Parent or guardian", type: "text", list: true, search: true, hint: "Needed for anyone under 18: the person we message about classes and fees." },
    { key: "guardian_relation", label: "Relation", type: "select", options: RELATIONS },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true, hint: "A parent's or guardian's for children. Every message goes to this number." },
    { key: "email", label: "Email", type: "email", more: true },
    { key: "language", label: "Messages in", type: "select", options: DANCE_LANGUAGES, default: "en", more: true },
    { key: "batches", label: "Batches", type: "json" },
    { key: "styles", label: "Styles", type: "tags", list: true, hint: "Filled in from their batches." },
    { key: "level", label: "Level", type: "text", max: 40 },
    { key: "start_date", label: "Joined on", type: "date", list: true },
    { key: "left_on", label: "Left on", type: "date", hidden: true },
    { key: "medical", label: "Medical notes", type: "textarea", hint: "Allergies, asthma, injuries: what an instructor should know." },
    { key: "emergency_name", label: "Emergency contact", type: "text" },
    { key: "emergency_phone", label: "Emergency contact's mobile", type: "phone" },
    { key: "costume_size", label: "Costume size", type: "select", options: COSTUME_SIZES },
    { key: "birthday_wishes", label: "Send birthday wishes on WhatsApp", type: "boolean" },
    { key: "source", label: "Came from", type: "select", options: STUDENT_SOURCES, default: "walk_in" },
    { key: "registration_billed", label: "Registration billed", type: "boolean", hidden: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    statusField(STUDENT_STATUSES, "active"),
  ],
};

export const BATCH_STATUSES = opts(["open", "Running", "good"], ["paused", "Paused", "warn"], ["closed", "Closed", "neutral"]);

const slotColumns: FieldDef[] = [
  { key: "day", label: "Day", type: "select", options: WEEKDAY_OPTIONS, required: true },
  { key: "start", label: "From", type: "time", required: true },
  { key: "end", label: "To", type: "time", required: true },
];

const batch: EntityDef = {
  name: "batch",
  module: "timetable",
  label: "Batch",
  plural: "Batches",
  titleKey: "name",
  sort: "title",
  promote: { ref: "instructor_id" },
  statuses: BATCH_STATUSES,
  fields: [
    { key: "name", label: "Batch", type: "text", required: true, list: true, search: true, placeholder: "Bollywood kids" },
    { key: "style", label: "Style", type: "text", required: true, max: 40, list: true, hint: "One of the styles in Settings." },
    { key: "level", label: "Level", type: "text", max: 40, list: true, hint: "One of the levels in Settings." },
    { key: "age_min", label: "From age", type: "number", min: 2, max: 100 },
    { key: "age_max", label: "Up to age", type: "number", min: 2, max: 120, hint: "Empty for no upper limit." },
    { key: "instructor_id", label: "Instructor", type: "ref", ref: "instructor", required: true },
    { key: "instructor_name", label: "Instructor", type: "text", readOnly: true, list: true },
    { key: "room", label: "Room", type: "text", required: true, max: 40, hint: "One of the rooms in Settings." },
    { key: "slots", label: "Days and times", type: "items", columns: slotColumns, wide: true },
    { key: "capacity", label: "Places", type: "number", required: true, min: 1, max: 500, default: 20, list: true },
    { key: "plan_id", label: "Fee plan", type: "ref", ref: "fee_plan" },
    { key: "plan_name", label: "Fee plan", type: "text", readOnly: true },
    { key: "about", label: "About, for the website", type: "textarea" },
    { key: "online_trials", label: "Free trials can be booked online", type: "boolean", default: true },
    { key: "starts_on", label: "Started on", type: "date", more: true },
    { key: "ends_on", label: "Ends on", type: "date", more: true },
    statusField(BATCH_STATUSES, "open"),
  ],
};

export const CHANGE_KINDS = opts(["cancelled", "Cancelled", "bad"], ["cover", "Another instructor", "warn"], ["moved", "New time or room", "info"]);

const classChange: EntityDef = {
  name: "class_change",
  module: "timetable",
  label: "Class change",
  plural: "Class changes",
  titleKey: "batch_name",
  sort: "day",
  promote: { parent: "batch_id", ref: "cover_id", day: "date" },
  fields: [
    { key: "batch_id", label: "Batch", type: "ref", ref: "batch", required: true },
    { key: "batch_name", label: "Batch", type: "text", readOnly: true, list: true, search: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "kind", label: "What changes", type: "select", options: CHANGE_KINDS, required: true, default: "cancelled", list: true },
    { key: "cover_id", label: "Taken by", type: "ref", ref: "instructor" },
    { key: "cover_name", label: "Taken by", type: "text", readOnly: true },
    { key: "start", label: "New start", type: "time" },
    { key: "end", label: "New end", type: "time" },
    { key: "room", label: "New room", type: "text", max: 40 },
    { key: "reason", label: "Reason", type: "text", list: true, hint: "Families see it in the message." },
    { key: "notified_at", label: "Families told", type: "text", hidden: true },
  ],
};

export const ATTENDANCE = opts(["present", "Present", "good"], ["absent", "Absent", "bad"], ["excused", "Excused", "warn"], ["makeup", "Make-up", "info"], ["booked", "Make-up booked", "brand"]);

const attendance: EntityDef = {
  name: "attendance",
  module: "attendance",
  label: "Attendance",
  plural: "Attendance",
  titleKey: "student_name",
  sort: "-day",
  promote: { parent: "student_id", ref: "batch_id", day: "date" },
  statuses: ATTENDANCE,
  fields: [
    { key: "batch_id", label: "Batch", type: "ref", ref: "batch", required: true },
    { key: "batch_name", label: "Batch", type: "text", readOnly: true, list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "student_id", label: "Student", type: "ref", ref: "student", required: true },
    { key: "student_name", label: "Student", type: "text", readOnly: true, list: true, search: true },
    { key: "makeup_for", label: "Makes up", type: "ref", ref: "attendance", hidden: true },
    { key: "credit_until", label: "Make up by", type: "date", hidden: true },
    { key: "used_by", label: "Made up in", type: "ref", ref: "attendance", hidden: true },
    { key: "note", label: "Note", type: "text" },
    { key: "marked_by", label: "Marked by", type: "user", hidden: true },
    { key: "marked_at", label: "Marked at", type: "text", hidden: true },
    { key: "status", label: "Status", type: "select", options: ATTENDANCE, required: true, list: true },
  ],
};

export const PLAN_KINDS = opts(["monthly", "Monthly"], ["quarterly", "Quarterly"], ["pack", "Class pack"], ["dropin", "Drop-in class"], ["trial", "Free trial"]);
export const PLAN_AUDIENCE = opts(["any", "Anyone"], ["kids", "Children"], ["adults", "Adults"]);
export const ACTIVE_ARCHIVED = opts(["active", "In use", "good"], ["archived", "Archived", "neutral"]);

const feePlan: EntityDef = {
  name: "fee_plan",
  module: "fees",
  label: "Fee plan",
  plural: "Fee plans",
  titleKey: "name",
  sort: "title",
  promote: { amount: "price" },
  statuses: ACTIVE_ARCHIVED,
  fields: [
    { key: "name", label: "Plan", type: "text", required: true, list: true, search: true, placeholder: "Two classes a week" },
    { key: "kind", label: "Kind", type: "select", options: PLAN_KINDS, required: true, default: "monthly", list: true },
    { key: "price", label: "Price", type: "money", required: true, list: true },
    { key: "classes_per_week", label: "Classes a week", type: "number", min: 1, max: 14 },
    { key: "months", label: "Months it covers", type: "number", min: 1, max: 12, hint: "For quarterly and longer plans." },
    { key: "classes", label: "Classes in the pack", type: "number", min: 1, max: 200 },
    { key: "valid_days", label: "Valid for (days)", type: "number", min: 1, max: 730 },
    { key: "styles", label: "For styles", type: "tags", hint: "Style ids from Settings. Empty: any style." },
    { key: "audience", label: "For", type: "select", options: PLAN_AUDIENCE, default: "any" },
    { key: "sibling", label: "A brother or sister gets the discount", type: "boolean", default: true },
    { key: "online", label: "Shown on the website", type: "boolean", default: true },
    { key: "about", label: "About", type: "text" },
    statusField(ACTIVE_ARCHIVED, "active"),
  ],
};

export const ENROLMENT_STATUSES = opts(["active", "Active", "good"], ["paused", "Paused", "warn"], ["ended", "Ended", "neutral"]);

const enrolment: EntityDef = {
  name: "enrolment",
  module: "fees",
  label: "Enrolment",
  plural: "Enrolments",
  titleKey: "student_name",
  sort: "-day",
  promote: { parent: "student_id", ref: "plan_id", day: "start", amount: "price" },
  statuses: ENROLMENT_STATUSES,
  fields: [
    { key: "student_id", label: "Student", type: "ref", ref: "student", required: true },
    { key: "student_name", label: "Student", type: "text", readOnly: true, list: true, search: true },
    { key: "plan_id", label: "Plan", type: "ref", ref: "fee_plan", required: true },
    { key: "plan_name", label: "Plan", type: "text", readOnly: true, list: true },
    { key: "batches", label: "Batches", type: "json" },
    { key: "start", label: "Starts", type: "date", required: true, list: true },
    { key: "renews_on", label: "Next bill", type: "date", list: true },
    { key: "price", label: "Price", type: "money", list: true },
    { key: "sibling", label: "Brother or sister discount", type: "boolean" },
    { key: "discount_pct", label: "Discount %", type: "percent" },
    { key: "classes_left", label: "Classes left", type: "number", min: 0, max: 500 },
    { key: "valid_until", label: "Pack valid until", type: "date" },
    { key: "billed_until", label: "Billed up to", type: "text", hidden: true },
    { key: "notes", label: "Notes", type: "text", more: true },
    statusField(ENROLMENT_STATUSES, "active"),
  ],
};

export const TRIAL_STATUSES = opts(["booked", "Booked", "info"], ["attended", "Came", "brand"], ["no_show", "Didn't come", "bad"], ["joined", "Joined", "good"], ["not_joined", "Didn't join", "neutral"]);
export const TRIAL_SOURCES = opts("WhatsApp", "Website", "Walk-in", "Phone", "Instagram", "Referral");

const trial: EntityDef = {
  name: "trial",
  module: "trials",
  label: "Free trial",
  plural: "Free trials",
  titleKey: "name",
  sort: "day",
  promote: { parent: "student_id", ref: "batch_id", day: "date" },
  statuses: TRIAL_STATUSES,
  fields: [
    { key: "name", label: "Booked by", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", required: true, list: true, search: true },
    { key: "child_name", label: "Child's name", type: "text", list: true, search: true, hint: "Empty when the class is for the person who booked." },
    { key: "age", label: "Age", type: "number", min: 2, max: 100, list: true },
    { key: "style", label: "Style", type: "text", max: 40 },
    { key: "batch_id", label: "Batch", type: "ref", ref: "batch", required: true },
    { key: "batch_name", label: "Batch", type: "text", readOnly: true, list: true },
    { key: "date", label: "Trial on", type: "date", required: true, list: true },
    { key: "time", label: "At", type: "time" },
    { key: "source", label: "Came from", type: "select", options: TRIAL_SOURCES, default: "whatsapp", list: true },
    { key: "follow_up", label: "Follow up on", type: "date" },
    { key: "student_id", label: "Student", type: "ref", ref: "student", hidden: true },
    { key: "reminded_at", label: "Reminded", type: "text", hidden: true },
    { key: "followed_at", label: "Followed up", type: "text", hidden: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    statusField(TRIAL_STATUSES, "booked"),
  ],
};

export const PAY_BASIS = opts(["default", "As in Settings"], ["per_class", "Per class"], ["share", "A share of fees"], ["none", "Not paid per class"]);

const instructor: EntityDef = {
  name: "instructor",
  module: "instructors",
  label: "Instructor",
  plural: "Instructors",
  titleKey: "name",
  sort: "title",
  promote: { ref: "user_id" },
  statuses: opts(["active", "Teaching", "good"], ["left", "Left", "neutral"]),
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "user_id", label: "Team member", type: "user", list: true, hint: "So they sign in to their own batches and roll calls." },
    { key: "phone", label: "Mobile", type: "phone" },
    { key: "styles", label: "Styles", type: "tags", list: true },
    { key: "bio", label: "About, for the website", type: "textarea" },
    { key: "pay_basis", label: "Paid", type: "select", options: PAY_BASIS, default: "default", module: "payouts" },
    { key: "per_class", label: "Pay per class", type: "money", hint: "Empty: the rate in Settings.", module: "payouts" },
    { key: "share_pct", label: "Share of fees %", type: "percent", hint: "Empty: the share in Settings.", module: "payouts" },
    { key: "on_site", label: "Shown on the website", type: "boolean", default: true },
    statusField(opts(["active", "Teaching", "good"], ["left", "Left", "neutral"]), "active"),
  ],
};

export const PAYOUT_STATUSES = opts(["due", "To pay", "warn"], ["paid", "Paid", "good"]);

const payout: EntityDef = {
  name: "payout",
  module: "payouts",
  label: "Instructor pay",
  plural: "Instructor pay",
  titleKey: "instructor_name",
  sort: "-updated",
  promote: { parent: "instructor_id", day: "paid_on", amount: "amount" },
  statuses: PAYOUT_STATUSES,
  fields: [
    { key: "instructor_id", label: "Instructor", type: "ref", ref: "instructor", required: true },
    { key: "instructor_name", label: "Instructor", type: "text", readOnly: true, list: true, search: true },
    { key: "month", label: "Month", type: "text", required: true, max: 7, list: true, placeholder: "2026-11" },
    { key: "classes", label: "Classes", type: "number", min: 0, max: 1000, list: true },
    { key: "basis", label: "Worked out", type: "text", max: 120 },
    { key: "amount", label: "Amount", type: "money", required: true, list: true },
    { key: "breakdown", label: "Breakdown", type: "json" },
    { key: "paid_on", label: "Paid on", type: "date", list: true },
    { key: "mode", label: "Paid by", type: "select", options: PAY_MODES, default: "bank" },
    { key: "reference", label: "Reference", type: "text", max: 60 },
    statusField(PAYOUT_STATUSES, "due"),
  ],
};

export const SHOW_KINDS = opts(["annual", "Annual show"], ["competition", "Competition"], ["performance", "Performance"], ["workshop", "Workshop"]);
export const SHOW_STATUSES = opts(["planning", "Planning", "info"], ["confirmed", "Confirmed", "brand"], ["done", "Done", "good"], ["cancelled", "Cancelled", "neutral"]);

const show: EntityDef = {
  name: "show",
  module: "shows",
  label: "Show",
  plural: "Shows",
  titleKey: "name",
  sort: "day",
  promote: { day: "date" },
  statuses: SHOW_STATUSES,
  fields: [
    { key: "name", label: "Show", type: "text", required: true, list: true, search: true },
    { key: "kind", label: "Kind", type: "select", options: SHOW_KINDS, default: "annual", list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "time", label: "Starts at", type: "time" },
    { key: "venue", label: "Venue", type: "text", list: true },
    { key: "address", label: "Venue address", type: "text" },
    { key: "costume_fee", label: "Costume fee for each dance", type: "money" },
    {
      key: "rehearsals",
      label: "Rehearsals",
      type: "items",
      wide: true,
      columns: [
        { key: "date", label: "Date", type: "date", required: true },
        { key: "start", label: "From", type: "time", required: true },
        { key: "end", label: "To", type: "time", required: true },
        { key: "place", label: "Where", type: "text" },
        { key: "items", label: "Which dances", type: "text", hint: "Empty: everyone." },
        { key: "note", label: "Note", type: "text" },
      ],
    },
    { key: "about", label: "About", type: "textarea" },
    { key: "on_site", label: "Countdown on the website", type: "boolean", default: true },
    statusField(SHOW_STATUSES, "planning"),
  ],
};

const showItem: EntityDef = {
  name: "show_item",
  module: "shows",
  label: "Dance",
  plural: "Dances",
  titleKey: "name",
  sort: "title",
  promote: { parent: "show_id", ref: "batch_id" },
  fields: [
    { key: "show_id", label: "Show", type: "ref", ref: "show", required: true },
    { key: "show_name", label: "Show", type: "text", readOnly: true },
    { key: "name", label: "Dance", type: "text", required: true, list: true, search: true },
    { key: "batch_id", label: "Batch", type: "ref", ref: "batch" },
    { key: "batch_name", label: "Batch", type: "text", readOnly: true, list: true },
    { key: "song", label: "Song or music", type: "text" },
    { key: "minutes", label: "Minutes", type: "number", min: 1, max: 60 },
    { key: "order", label: "Running order", type: "number", min: 1, max: 200, list: true },
    { key: "costume_fee", label: "Costume fee", type: "money", hint: "Empty: the show's fee." },
    { key: "notes", label: "Notes", type: "text" },
  ],
};

export const ENTRY_STATUSES = opts(["in", "Dancing", "good"], ["out", "Withdrawn", "neutral"]);

const showEntry: EntityDef = {
  name: "show_entry",
  module: "shows",
  label: "Dancer",
  plural: "Dancers",
  titleKey: "student_name",
  sort: "title",
  promote: { parent: "show_id", ref: "student_id", amount: "costume_fee" },
  statuses: ENTRY_STATUSES,
  fields: [
    { key: "show_id", label: "Show", type: "ref", ref: "show", required: true },
    { key: "item_id", label: "Dance", type: "ref", ref: "show_item", required: true },
    { key: "item_name", label: "Dance", type: "text", readOnly: true, list: true },
    { key: "student_id", label: "Student", type: "ref", ref: "student", required: true },
    { key: "student_name", label: "Student", type: "text", readOnly: true, list: true, search: true },
    { key: "costume_fee", label: "Costume fee", type: "money", list: true },
    { key: "invoice_id", label: "Invoice", type: "ref", ref: "invoice", hidden: true },
    statusField(ENTRY_STATUSES, "in"),
  ],
};

export const CHOREO_KINDS = opts(["sangeet", "Sangeet"], ["first_dance", "Couple's first dance"], ["wedding", "Wedding performance"], ["other", "Other"]);
export const CHOREO_STATUSES = opts(["enquiry", "Enquiry", "info"], ["quoted", "Quoted", "warn"], ["confirmed", "Confirmed", "brand"], ["done", "Done", "good"], ["lost", "Lost", "neutral"]);
export const CHOREO_PLACES = opts(["studio", "At the studio"], ["home", "At their home"], ["venue", "At the venue"]);

const choreo: EntityDef = {
  name: "choreo",
  module: "private",
  label: "Choreography booking",
  plural: "Choreography",
  titleKey: "customer",
  sort: "day",
  promote: { ref: "instructor_id", day: "event_date", amount: "price" },
  statuses: CHOREO_STATUSES,
  fields: [
    { key: "customer", label: "Customer", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "email", label: "Email", type: "email", more: true },
    { key: "kind", label: "For", type: "select", options: CHOREO_KINDS, default: "sangeet", list: true },
    { key: "event_date", label: "Event date", type: "date", list: true },
    { key: "venue", label: "Venue", type: "text", list: true },
    { key: "dancers", label: "Dancers", type: "number", min: 1, max: 500 },
    { key: "songs", label: "Songs", type: "number", min: 0, max: 50 },
    { key: "sessions", label: "Sessions", type: "number", min: 0, max: 100 },
    { key: "location", label: "Sessions at", type: "select", options: CHOREO_PLACES, default: "studio" },
    { key: "address", label: "Address for home sessions", type: "text" },
    { key: "package", label: "Package", type: "text", max: 40 },
    { key: "price", label: "Price", type: "money", list: true, hint: "Empty: worked out from the packages in Settings." },
    { key: "advance", label: "Advance", type: "money" },
    {
      key: "schedule",
      label: "Sessions",
      type: "items",
      wide: true,
      columns: [
        { key: "date", label: "Date", type: "date", required: true },
        { key: "start", label: "From", type: "time" },
        { key: "end", label: "To", type: "time" },
        { key: "place", label: "Where", type: "text" },
        { key: "note", label: "Note", type: "text" },
        { key: "done", label: "Done", type: "boolean" },
      ],
    },
    { key: "instructor_id", label: "Choreographer", type: "ref", ref: "instructor" },
    { key: "instructor_name", label: "Choreographer", type: "text", readOnly: true, list: true },
    { key: "source", label: "Came from", type: "select", options: TRIAL_SOURCES, default: "whatsapp" },
    { key: "message", label: "Their message", type: "textarea" },
    { key: "lost_reason", label: "Why we lost it", type: "text", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    statusField(CHOREO_STATUSES, "enquiry"),
  ],
};

export const LESSON_STATUSES = opts(["booked", "Booked", "info"], ["done", "Done", "good"], ["cancelled", "Cancelled", "neutral"]);

const privateLesson: EntityDef = {
  name: "private_lesson",
  module: "private",
  label: "Private lesson",
  plural: "Private lessons",
  titleKey: "name",
  sort: "day",
  promote: { parent: "student_id", ref: "instructor_id", day: "date", amount: "price" },
  statuses: LESSON_STATUSES,
  fields: [
    { key: "name", label: "For", type: "text", required: true, list: true, search: true },
    { key: "student_id", label: "Student", type: "ref", ref: "student", hidden: true },
    { key: "phone", label: "Mobile", type: "phone" },
    { key: "instructor_id", label: "Instructor", type: "ref", ref: "instructor", required: true },
    { key: "instructor_name", label: "Instructor", type: "text", readOnly: true, list: true },
    { key: "style", label: "Style", type: "text", max: 40 },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "start", label: "From", type: "time", required: true, list: true },
    { key: "end", label: "To", type: "time", required: true },
    { key: "room", label: "Room", type: "text", max: 40 },
    { key: "price", label: "Price", type: "money", list: true, hint: "Empty: the hourly rate in Settings." },
    { key: "invoice_id", label: "Invoice", type: "ref", ref: "invoice", hidden: true },
    { key: "notes", label: "Notes", type: "text" },
    statusField(LESSON_STATUSES, "booked"),
  ],
};

export const HIRE_STATUSES = opts(["enquiry", "Asked", "info"], ["booked", "Booked", "brand"], ["done", "Done", "good"], ["cancelled", "Cancelled", "neutral"]);

const hire: EntityDef = {
  name: "hire",
  module: "private",
  label: "Studio hire",
  plural: "Studio hire",
  titleKey: "name",
  sort: "day",
  promote: { day: "date", amount: "price" },
  statuses: HIRE_STATUSES,
  fields: [
    { key: "name", label: "Hired by", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true },
    { key: "room", label: "Room", type: "text", required: true, max: 40, list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "start", label: "From", type: "time", required: true, list: true },
    { key: "end", label: "To", type: "time", required: true },
    { key: "purpose", label: "For", type: "text", list: true },
    { key: "price", label: "Price", type: "money", list: true, hint: "Empty: the room's hourly rate." },
    { key: "invoice_id", label: "Invoice", type: "ref", ref: "invoice", hidden: true },
    { key: "notes", label: "Notes", type: "textarea" },
    statusField(HIRE_STATUSES, "booked"),
  ],
};

export const EXAM_RESULTS = opts(["entered", "Entered", "info"], ["passed", "Passed", "good"], ["first_class", "First class", "good"], ["distinction", "Distinction", "good"], ["not_passed", "Didn't pass", "bad"], ["withdrawn", "Withdrawn", "neutral"]);

const exam: EntityDef = {
  name: "exam",
  module: "exams",
  label: "Exam entry",
  plural: "Exam entries",
  titleKey: "student_name",
  sort: "day",
  promote: { parent: "student_id", day: "exam_date", amount: "fee" },
  statuses: EXAM_RESULTS,
  fields: [
    { key: "student_id", label: "Student", type: "ref", ref: "student", required: true },
    { key: "student_name", label: "Student", type: "text", readOnly: true, list: true, search: true },
    { key: "style", label: "Style", type: "text", max: 40, list: true },
    { key: "board", label: "Board", type: "text", list: true },
    { key: "grade", label: "Grade", type: "text", list: true },
    { key: "exam_date", label: "Exam date", type: "date", list: true },
    { key: "centre", label: "Centre", type: "text" },
    { key: "fee", label: "Exam fee", type: "money", list: true },
    { key: "invoice_id", label: "Invoice", type: "ref", ref: "invoice", hidden: true },
    { key: "marks", label: "Marks", type: "text", max: 40 },
    { key: "status", label: "Result", type: "select", options: EXAM_RESULTS, default: "entered", list: true },
  ],
};

const practiceNote: EntityDef = {
  name: "practice_note",
  module: "attendance",
  label: "Practice note",
  plural: "Practice notes",
  titleKey: "student_name",
  sort: "-day",
  promote: { parent: "student_id", ref: "batch_id", day: "date" },
  fields: [
    { key: "student_id", label: "Student", type: "ref", ref: "student", required: true },
    { key: "student_name", label: "Student", type: "text", readOnly: true, list: true, search: true },
    { key: "batch_id", label: "Batch", type: "ref", ref: "batch" },
    { key: "batch_name", label: "Batch", type: "text", readOnly: true, list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "text", label: "Note", type: "textarea", required: true, wide: true },
    { key: "shared", label: "Show on the family's page", type: "boolean", default: true },
    { key: "author", label: "By", type: "user", hidden: true },
  ],
};

export const DANCE_ENTITIES: EntityDef[] = [student, batch, classChange, attendance, feePlan, enrolment, trial, instructor, payout, show, showItem, showEntry, choreo, privateLesson, hire, exam, practiceNote];

/** Fields only the platform sets on Dance OS's records, never a generic form. */
export const DANCE_PROTECTED: Record<string, string[]> = {
  student: ["registration_billed", "left_on"],
  attendance: ["credit_until", "used_by", "makeup_for", "marked_by", "marked_at"],
  enrolment: ["billed_until"],
  trial: ["reminded_at", "followed_at", "student_id"],
  class_change: ["notified_at"],
  show_entry: ["invoice_id"],
  private_lesson: ["invoice_id"],
  hire: ["invoice_id"],
  exam: ["invoice_id"],
  practice_note: ["author"],
};
