---
kind: example
order: 2
title: A distributor that quotes in minutes, not hours
summary: Reading messy quote requests, pricing them from the rate sheet, and keeping a person on every discount.
sector: Distribution and logistics
city: Pune
team: 30 people, 4 in sales
workflow: Quote requests by email
headline: { value: "12 min", label: "to send a quote, from 4 hours" }
steps:
  - { name: "Request arrives by email", owner: software, why: "Picked up from the shared inbox, with its attachments." }
  - { name: "Pull out the details", owner: ai, why: "Pallets, pickup, delivery and deadline, from forwarded threads, PDFs and photos of handwritten notes." }
  - { name: "Check the customer", owner: software, why: "A lookup in the CRM: credit terms, past orders, any notes from sales." }
  - { name: "Price it", owner: software, why: "The existing rate sheet does this. It was never a job for AI." }
  - { name: "Spot the odd request", owner: ai, why: "Fragile goods, a new route, an impossible date: flagged with a reason." }
  - { name: "Draft the reply", owner: ai, why: "In the sales team's own tone, with the price and the terms." }
  - { name: "Approve and send", owner: you, why: "Every quote over ₹25,000 and every discount request goes past a person, with the margin on screen." }
  - { name: "Log it", owner: software, why: "Written back to the CRM, so follow-ups don't slip." }
evals:
  passed: 41
  total: 50
  causes:
    - { label: "Missing data in the request", count: 5 }
    - { label: "Matched the wrong customer record", count: 4 }
  costPerTask: "₹1.80 per quote"
impact:
  revenue: "Faster quotes win more of the jobs that go to whoever answers first."
  cost: "Roughly 30 staff hours a week back for the sales team."
  risk: "Discounts and large quotes always go past a person."
---

Imagine a 30-person distributor in Pune. Customers email for quotes all day. Each one takes a salesperson about four hours to answer, mostly spent finding details in long threads and retyping them into the rate sheet. Slow quotes lose jobs.

## The real process

“A customer emails for a quote” turns out to be 40 regular senders, no two alike. Some forward three-week-old threads. Some send a photo of a handwritten note. One always writes “same as last time”, which only Sarah in sales understands. Twenty-three exceptions came out of two days of sitting with the team.

## Where AI belongs

Three of the ten steps need judgement: reading the request, spotting the unusual ones and drafting the reply. Pricing stays with the rate sheet the team already trusts. Every quote over ₹25,000, and every discount, goes to a person.

## Proving it

On 50 past quote requests, with the right answers marked by sales, the system got 41 right first time. Five failures came from requests missing a key detail, so it now asks the customer instead of guessing. Four matched the wrong customer record, fixed with a stricter lookup on the sender's address.

## Switching it on

It started in shadow mode for two weeks, then moved to drafts approved with one click. Routine quotes under ₹25,000 now go out on their own, and the team spends its time on the customers who need a conversation.
