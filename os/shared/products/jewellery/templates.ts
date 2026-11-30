// Jewellery OS's messages: every one it sends, per language, with
// {placeholders}. The client edits the wording in Settings. Messages that
// start a conversation must also be approved by Meta as templates named
// os_<key>. Shared code sends "handover", "bill" and "me_link".
// {studio} is the studio's name.

import { T, type Template } from "../kit.ts";

export const JEWELLERY_TEMPLATES: Template[] = [
  T("handover", "A person will reply", { en: "Thank you, {name}. Someone from {studio} will reply shortly." }),
  T("bill", "Invoice with payment link", { en: "Hi {name}, invoice {number} from {studio} for {amount} is here: {link}" }, true),
];
