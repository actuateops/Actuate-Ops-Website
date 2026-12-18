// WhatsApp messages of Jewellery OS's "branches" module, in the same form as
// ../templates.ts (keys unique across the product; mark the ones that start
// a conversation, which need Meta approval as os_<key>).
//
// These go to the studio's own team, not to customers: the receiving
// store's manager hears that pieces are on the way, so someone is ready to
// check them in. A manager may not have written to the studio's number in
// the last day, so the message starts a conversation.
// {name} is the manager's first name, {number} the transfer's number,
// {pieces} how many pieces ("3 pieces"), {net} their net weight, {from} and
// {to} the stores, {carried} who is carrying them ("Carried by Ravi." or
// nothing) and {studio} the studio's name.
import { T, type Template } from "../../kit.ts";
export const BRANCHES_TEMPLATES: Template[] = [
  T(
    "transfer_sent",
    "Pieces sent to your store",
    {
      en: "Hi {name}, {pieces} ({net} net) are on the way from {from} to {to} on transfer {number}. {carried}Check each tag as they arrive and receive them in {studio}'s app.",
      hi: "नमस्ते {name}, {pieces} ({net} नेट) ट्रांसफ़र {number} पर {from} से {to} आ रहे हैं। {carried}पहुँचने पर हर टैग जाँचें और {studio} के ऐप में उन्हें रिसीव करें।",
    },
    true,
  ),
];
