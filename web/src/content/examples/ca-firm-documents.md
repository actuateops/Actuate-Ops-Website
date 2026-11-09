---
kind: example
order: 3
title: A CA practice that stops chasing clients for documents
summary: Collecting, checking and filing GST documents from a hundred small clients, with partners reviewing what matters.
sector: Accounting
city: Ahmedabad
team: 12 people, 2 partners
workflow: Monthly GST document collection
headline: { value: "3 days", label: "earlier to file each month" }
steps:
  - { name: "Send the monthly request", owner: software, why: "A personalised checklist to each client on WhatsApp and email, on a schedule." }
  - { name: "Receive whatever arrives", owner: software, why: "Photos, PDFs, Excel exports and zip files, all collected into one folder per client." }
  - { name: "Work out what each file is", owner: ai, why: "Sales invoice, purchase bill, bank statement or something else, even from a blurry phone photo." }
  - { name: "Check what's missing", owner: software, why: "Compare against the checklist and last month's pattern." }
  - { name: "Chase politely", owner: ai, why: "A reminder that names exactly what's missing, in the client's language." }
  - { name: "Read the numbers", owner: ai, why: "Invoice totals and GST numbers pulled out for the working file." }
  - { name: "Review and file", owner: you, why: "Mismatches, unusual entries and the return itself stay with the partners." }
evals:
  passed: 88
  total: 100
  causes:
    - { label: "Unreadable photo", count: 7 }
    - { label: "Credit note read as an invoice", count: 5 }
  costPerTask: "₹6 per client per month"
impact:
  revenue: "Capacity for more clients without hiring for the busy week."
  cost: "Most of the chasing is gone from the team's month."
  risk: "Partners review every mismatch; nothing is filed without them."
---

Imagine a twelve-person chartered accountancy practice in Ahmedabad with a hundred small business clients. Every month the same scramble: asking each client for their invoices and statements, chasing the ones who forget, and sorting what arrives as photos, PDFs and spreadsheets.

## The real process

The checklist on the wall says “collect documents by the 5th”. In practice half the clients send things in pieces, a few send everything as one zip file, and some send photos taken at an angle on a shop counter. Two juniors spend most of the first week of each month chasing and sorting.

## Where AI belongs

Sending the checklist, collecting files and comparing them with last month are ordinary software. AI does the reading: what each file is, what's missing, and the numbers on each invoice. Anything that doesn't add up goes to a partner, who also files every return.

## Proving it

On 100 past client folders, with files labelled by the team, it classified and read 88 correctly. Seven failures were photos too blurry to read, so it now asks for a clearer one straight away. Five credit notes were read as invoices, fixed with a specific check for the words that mark a credit note.

## Switching it on

The juniors reviewed every result for the first month. From the second month, only flagged files reach them, and the partners see a short list of mismatches instead of a pile of folders.
