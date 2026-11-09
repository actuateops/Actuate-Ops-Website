---
kind: example
order: 1
title: A dental clinic that stops losing evenings to WhatsApp
summary: Booking, moving and cancelling appointments, without the front desk living on the phone.
sector: Healthcare
city: Jayanagar, Bengaluru
team: 3 dentists, 2 front-desk staff
workflow: Appointment requests over WhatsApp and phone
headline: { value: "−60%", label: "no-shows" }
steps:
  - { name: "Message arrives on WhatsApp Business", owner: software, why: "Captured with the number, the time and any earlier chats." }
  - { name: "Work out what the patient wants", owner: ai, why: "“Can I come Thursday instead, after 6?” in English, Kannada or a mix. AI reads it into a request: move, which appointment, which window." }
  - { name: "Find free slots", owner: software, why: "A lookup in the clinic's calendar, with each dentist's hours and chair time per treatment." }
  - { name: "Offer two slots", owner: ai, why: "A short, friendly reply in the patient's language, with two real options." }
  - { name: "Book the chosen slot", owner: software, why: "Written to the calendar the front desk already uses. Nothing new to learn." }
  - { name: "Anything clinical", owner: you, why: "Pain, swelling, bleeding or a question about treatment goes straight to the front desk and the dentist, flagged as urgent." }
  - { name: "Reminders the day before", owner: software, why: "A plain scheduled message with a one-tap confirm or move." }
evals:
  passed: 46
  total: 50
  causes:
    - { label: "Two appointments for one family, picked the wrong one", count: 3 }
    - { label: "Date written as “next Tue” on a Tuesday", count: 1 }
  costPerTask: "₹0.40 per conversation"
impact:
  revenue: "Fewer empty chairs: confirmations and easy rescheduling cut no-shows."
  cost: "About two hours a day back for the front desk."
  risk: "Clinical messages always reach a person, and fast."
---

Imagine a three-dentist clinic in Jayanagar. Most appointments are booked, moved and cancelled on WhatsApp, often late in the evening. The front desk answers what it can the next morning; some patients give up and don't come.

## The real process

Two days at the front desk show what “a patient books on WhatsApp” really means. Families book for three people in one message. Patients send voice notes. Half the requests are to move an appointment, not make one. And some messages aren't about booking at all: “my filling came out” needs a person today, not a slot next week.

## Where AI belongs

Only two steps need AI: reading what the patient means, and writing a natural reply. Finding a free slot and writing it to the calendar is ordinary software, and reminders are a scheduled message. Anything that sounds clinical goes to a person, every time, before anything else happens.

## Proving it

The system was run on 50 past WhatsApp conversations, with the right outcome marked by the front desk. It handled 46 correctly. Three failures came from families with several appointments, so it now asks which one when there's more than one. The fourth was a date puzzle, now caught by a check that repeats the date back in full.

## Switching it on

For two weeks it ran in shadow mode: it drafted replies, and the front desk sent their own and compared. Then the front desk started approving drafts with one tap. Routine moves and confirmations now go out on their own; everything else still waits for a person.
