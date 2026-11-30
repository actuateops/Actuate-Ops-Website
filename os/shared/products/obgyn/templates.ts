// OB/GYN OS's messages: every one it sends, per language, with
// {placeholders}. The client edits the wording in Settings. Messages that
// start a conversation must also be approved by Meta as templates named
// os_<key>. The clinic core sends "booked", "cancelled", "reminder",
// "recall", "review" and "rx"; shared code sends "handover", "bill" and
// "me_link". {doctor} is the doctor's name, {clinic} the clinic's.

import { T, type Template } from "../kit.ts";

export const OBGYN_TEMPLATES: Template[] = [
  T("booked", "Booking confirmed", { en: "Done, {name}. You're booked with {doctor} on {day} at {time}. {clinic}, {address}. Reply MOVE if you need to change it." }, true),
  T("cancelled", "Appointment cancelled", { en: "Your appointment on {day} at {time} is cancelled, {name}. Message us whenever you'd like a new one." }, true),
  T("handover", "A person will reply", { en: "Thanks, {name}. Someone from {clinic} will reply shortly." }),
  T(
    "reminder",
    "Day-before reminder",
    { en: "Hi {name}, a reminder of your appointment with {doctor} tomorrow, {day}, at {time} at {clinic}. Reply YES to confirm or MOVE to change it." },
    true,
  ),
  T("recall", "Check-up recall", { en: "Hi {name}, it's time for your next check-up at {clinic}. Reply with a day that suits you and we'll find a time." }, true),
  T("review", "Review request", { en: "Thank you for visiting {clinic} today, {name}. If you were happy with your care, a short review helps others find us: {link}" }, true),
  T("bill", "Bill with payment link", { en: "Hi {name}, your bill from {clinic} for {amount} is here: {link}" }, true),
  T("rx", "Prescription link", { en: "Hi {name}, your prescription from {clinic}: {link}" }, true),
  T("me_link", "Link to their own page", { en: "Hi {name}, here's your page at {clinic}, with your visits, bills and prescriptions: {link} The link works for 30 days." }, true),
];
