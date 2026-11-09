---
kind: example
order: 4
title: A skincare brand that answers customers in minutes
summary: Sorting support messages, answering the routine ones and keeping refunds with a person.
sector: Online retail
city: Jaipur
team: 18 people, 3 in customer support
workflow: Customer support across email, Instagram and WhatsApp
headline: { value: "70%", label: "of messages answered within 5 minutes" }
steps:
  - { name: "Message arrives", owner: software, why: "Email, Instagram and WhatsApp collected into the help desk the team already uses." }
  - { name: "Work out what it's about", owner: ai, why: "Order status, a return, a reaction, a product question or a complaint, often all in one message." }
  - { name: "Look up the order", owner: software, why: "From the shop and the courier: what was ordered, where it is." }
  - { name: "Answer routine questions", owner: ai, why: "Where's my order, how do I use this, what's in it: answered from the order and the product pages." }
  - { name: "Anything about skin reactions", owner: you, why: "Always to a trained person, immediately, with the order and product details attached." }
  - { name: "Refunds and replacements", owner: you, why: "The system prepares the case; a person decides." }
  - { name: "Spot patterns", owner: ai, why: "A weekly note on what customers ask most, for the product and website teams." }
evals:
  passed: 45
  total: 50
  causes:
    - { label: "Two questions in one message, answered one", count: 3 }
    - { label: "Courier status out of date", count: 2 }
  costPerTask: "₹0.90 per conversation"
impact:
  revenue: "Fast answers save orders that would otherwise be cancelled."
  cost: "The team spends its time on the conversations that need it."
  risk: "Reactions and refunds always reach a person."
---

Imagine an online skincare brand in Jaipur. Messages arrive on email, Instagram and WhatsApp. Most are “where is my order?”, but they're mixed in with questions about ingredients, return requests and, now and then, a customer with a skin reaction who needs a careful human reply.

## The real process

A week of reading the support inbox shows the mess: one message often asks three things, Instagram comments and DMs about the same order are handled by different people, and the courier's tracking page is sometimes a day behind.

## Where AI belongs

Collecting messages and looking up orders are ordinary software. AI sorts each message and answers the routine questions from the order and the product pages. Skin reactions, refunds and anything angry go to a person first.

## Proving it

On 50 past conversations, with the ideal reply marked by the support lead, it handled 45 well. Three messages asked two things and it answered only one, so it now lists every question it finds before replying. Two answers relied on stale courier data, so it now says when the tracking was last updated.

## Switching it on

The team approved every reply for the first two weeks. Now routine order-status answers go out on their own, and the team's queue holds only the conversations that need them.
